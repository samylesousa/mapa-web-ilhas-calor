from pathlib import Path

import ee
import geemap
import geopandas as gpd
import pandas as pd
from shapely.geometry import mapping, box
import geobr

import matplotlib.pyplot as plt
import numpy as np

import osmnx as ox
import time

import os
from dotenv import load_dotenv

load_dotenv()

PROJETO_GEE = os.getenv("MEU_PROJETO")
COD_MUNICIPIO = 2312908
PERIODO = ("2015-01-01", "2025-12-31")
TAMANHO_CELULA = 200
TAMANHO_BLOCO = 2000
CRS_METROS = 31984

PASTA = Path("dados")
PASTA.mkdir(exist_ok=True)



#conexão com o Google Earth Engine
try:
    ee.Initialize(project=PROJETO_GEE)
except Exception:
    ee.Authenticate()
    ee.Initialize(project=PROJETO_GEE)

print("Earth Engine conectado!")

#---------------------------------------------------------------------------------------------------------------------------------------------------#
#definindo os limites da cidade e dos bairros dela usando o geobr
municipio_sobral = geobr.read_municipality(code_muni=COD_MUNICIPIO, year=2022).to_crs(4326)
municipio_sobral.to_file(PASTA / "municipio.gpkg", driver="GPKG")
municipio_geometria = municipio_sobral.geometry.iloc[0]

bairros = geobr.read_neighborhood(code_muni=COD_MUNICIPIO, year=2022).to_crs(4326)
coluna_nome = "name_neighborhood"
bairros = bairros[[coluna_nome, "geometry"]].rename(columns={coluna_nome: "bairro"}).reset_index(drop=True)
bairros["id"] = bairros.index
bairros.to_file(PASTA / "bairros.gpkg", driver="GPKG")

area_sobral_ee = ee.Geometry(mapping(municipio_geometria))
bairros_ee = geemap.gdf_to_ee(bairros[["id", "bairro", "geometry"]])


#---------------------------------------------------------------------------------------------------------------------------------------------------#
#utilizando o openstreetmap para mapear parques, escolas e instituições de saúde
servidores = [
    "https://overpass-api.de/api",
    "https://overpass.kumi.systems/api",
]

etiquetas = {
    "parques": {"leisure": "park"},
    "escolas": {"amenity": "school"},
    "saude": {"amenity": ["clinic", "hospital"]},
}

for nome, tags in etiquetas.items():
    try:
        time.sleep(3)
        gdf = ox.features_from_polygon(municipio_geometria, tags)
        colunas = [c for c in ["name", "geometry"] if c in gdf.columns]

        gdf[colunas].reset_index(drop=True).to_file(PASTA / "osm.gpkg", layer=nome, driver="GPKG")
        print(nome, "-", len(gdf), "elementos")
    except Exception as erro:
        print(nome, "- não encontrou ou deu erro:", erro)


#---------------------------------------------------------------------------------------------------------------------------------------------------#
#dividindo a cidade em quadradinhos
bairros_divisoes = gpd.read_file(PASTA / "bairros.gpkg").to_crs(CRS_METROS)
cidade = (
    bairros_divisoes.geometry.union_all()
    if hasattr(bairros_divisoes.geometry, "union_all")
    else bairros_divisoes.geometry.unary_union
)

cidade = cidade.buffer(150).buffer(-150)

xmin, ymin, xmax, ymax = cidade.bounds
celulas = [
    box(x, y, x + TAMANHO_CELULA, y + TAMANHO_CELULA)
    for x in np.arange(xmin, xmax, TAMANHO_CELULA)
    for y in np.arange(ymin, ymax, TAMANHO_CELULA)
]

grade = gpd.GeoDataFrame(geometry=celulas, crs=CRS_METROS)

grade = grade[grade.centroid.within(cidade)].reset_index(drop=True)
grade["cell_id"] = grade.index


#verificando em qual bairro cada quadradinho está
#geodataframe com apenas os centroides dos quadradinhos em que a cidade foi dividida
centros = gpd.GeoDataFrame({"cell_id": grade["cell_id"]}, geometry=grade.centroid, crs=CRS_METROS)     
com_bairro = gpd.sjoin(
    centros, bairros_divisoes[["id", "bairro", "geometry"]], how="left", predicate="within" 
).drop_duplicates("cell_id")     #junta os dataframes de centroides e dos bairros
grade = grade.merge(
    com_bairro[["cell_id", "id", "bairro"]].rename(columns={"id": "bairro_id"}), on="cell_id"
)


grade.to_crs(4326).to_file(PASTA / "grade.gpkg", driver="GPKG")









