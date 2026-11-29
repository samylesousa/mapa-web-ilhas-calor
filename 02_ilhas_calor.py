import json
import math
import os
from pathlib import Path

import ee
import geemap
import geopandas as gpd
import numpy as np
import pandas as pd
import shapely
from dotenv import load_dotenv
from shapely.geometry import mapping

load_dotenv()

PROJETO_GEE = os.getenv("MEU_PROJETO")
PASTA = Path("dados")
SAIDA = Path("mapa") / "dados"
SAIDA.mkdir(parents=True, exist_ok=True)

PERIODO = ("2015-01-01", "2025-12-31")  #cobre todos os meses do ano
TOP = 0.90                              #para determinar quais são os pontos mais quente
TAM_PEDACO = 400

ee.Initialize(project=PROJETO_GEE)


#--------funções--------------

def landsat_limpeza(img):
    qa = img.select("QA_PIXEL")
    limpo = (
        qa.bitwiseAnd(1 << 1).eq(0)
        .And(qa.bitwiseAnd(1 << 3).eq(0))
        .And(qa.bitwiseAnd(1 << 4).eq(0))
    )
    lst = img.select("ST_B10").multiply(0.00341802).add(149.0).subtract(273.15).rename("LST")
    return lst.updateMask(limpo).copyProperties(img, ["system:time_start"])


def salvar_geojson(gdf, nome):
    gdf = gdf.copy()
    gdf["geometry"] = gdf.geometry.apply(lambda g: shapely.set_precision(g, 1e-5))
    gdf = gdf[~gdf.geometry.is_empty]     #elimina as linhas com geometria vazias
    gdf.to_file(SAIDA / nome, driver="GeoJSON")

def lim(x):
    return None if pd.isna(x) else round(float(x), 2)


def ler_camadas(nomes):
    partes = []
    for n in nomes:
        partes.append(gpd.read_file(PASTA / "osm.gpkg", layer=n).to_crs(4326))

    return gpd.GeoDataFrame(pd.concat(partes, ignore_index=True), crs=4326)

def coluna(gdf, *candidatas):
    for c in candidatas:
        if c in gdf.columns:
            return gdf[c].fillna("").astype(str).values
    return np.array([""] * len(gdf))

def preparar_local(gdf, pontos, tabela_geral):
    gdf = gdf[gdf.geometry.notna() & ~gdf.geometry.is_empty].reset_index(drop=True)
    nome = coluna(gdf, "name")
    out = gpd.GeoDataFrame(
        {
            "nome": [n if n else "(sem nome)" for n in nome],
            "tipo": coluna(gdf, "amenity", "healthcare", "leisure"),
        },
        geometry = gdf.geometry.representative_point() if pontos else gdf.geometry,
        crs = 4326
    )

    pontos_out = out.copy()
    pontos_out["geometry"] = out.geometry.representative_point()
    juncao = gpd.sjoin(pontos_out, tabela_geral[["cell_id", "geometry"]], how="left", predicate="within")
    juncao = juncao[~juncao.index.duplicated()]
    out["cell_id"] = juncao["cell_id"].reindex(out.index).values

    nomeado = out["nome"] != "(sem nome)"
    repetido = nomeado & out.duplicated(["nome", "cell_id"])
    out = out[~repetido]
    # o mapa cobre só a área urbana
    dentro = out["cell_id"].notna()
    return out[dentro]


CAMADAS_OSM = {
    "escolas": ["escolas"],
    "saude": ["saude"],
    "parques": ["parques"]
}

grade = gpd.read_file(PASTA / "grade.gpkg").to_crs(4326)
grade = grade[["cell_id", "bairro", "geometry"]].copy()
grade["bairro"] = grade["bairro"].fillna("")
print(len(grade), "quadradinhos")

cidade = (
    grade.geometry.union_all()
    if hasattr(grade.geometry, "union_all")
    else grade.geometry.unary_union
)

regiao = ee.Geometry(mapping(cidade))


base = (
    ee.ImageCollection("LANDSAT/LC08/C02/T1_L2")
    .merge(ee.ImageCollection("LANDSAT/LC09/C02/T1_L2"))
    .filterBounds(regiao)
    .filterDate(*PERIODO)
    .filter(ee.Filter.lt("CLOUD_COVER", 70))
)

base_lst = base.map(landsat_limpeza)

medianas_mensais = []
for m in range(1, 13):
    mes = base_lst.filter(ee.Filter.calendarRange(m, m, "month")).median()
    medianas_mensais.append(mes.rename(f"LST_{m:02d}"))

media_ano_todo = ee.ImageCollection([img.rename("LST") for img in medianas_mensais]).mean().rename("LST_ano")
imagem = ee.Image.cat(medianas_mensais + [media_ano_todo])

COLS_MES = [f"LST_{m:02d}" for m in range(1, 13)]
BANDAS = COLS_MES + ["LST_ano"]


partes = []
grade_ee = grade[["cell_id", "geometry"]]
for ini in range(0, len(grade_ee), TAM_PEDACO):
    parte = grade_ee.iloc[ini: ini + TAM_PEDACO]   #peguei apenas uma parte dos quadradinhos
    fc = imagem.reduceRegions(
        collection=geemap.gdf_to_ee(parte), reducer=ee.Reducer.mean(), scale=30
    )
    linhas = []

    #explorando as médias retornadas pelo google earth engine
    for f in fc.getInfo().get("features", []):
        props = f["properties"]
        #criando um dataset com os LST médios de cada quadradinho
        linha = {"cell_id": props.get("cell_id")}
        for b in BANDAS:
            linha[b] = props.get(b)
        linhas.append(linha)
    partes.append(pd.DataFrame(linhas).reindex(columns=["cell_id", *BANDAS]))

satelite = pd.concat(partes, ignore_index=True)
tabela_geral = grade.merge(satelite, on="cell_id", how="left")
tabela_geral[BANDAS] = tabela_geral[BANDAS].astype(float)

n_imagens_total = [base.size().getInfo()]
n_imagens_por_mes = [base.filter(ee.Filter.calendarRange(m, m, "month")).size().getInfo() for m in range(1, 13)]

print("Imagens por mês: ", n_imagens_por_mes)


#calculando a diferença entre as medianas dos locais e da cidade toda
mediana_cidade = tabela_geral[COLS_MES].median()
dif = tabela_geral[COLS_MES] - mediana_cidade
limiar = dif.quantile(TOP)
quente = dif.gt(limiar)   #pega todos os dados que estão acima do limiar que foi calculado antes


tabela_geral["rec"] = quente.sum(axis=1).astype(int)
tabela_geral["n_meses"] = tabela_geral[COLS_MES].notna().sum(axis=1).astype(int)
tabela_geral = tabela_geral[tabela_geral["n_meses"] > 0].copy()


grades_finais = tabela_geral.copy()
grades_finais[BANDAS] = grades_finais[BANDAS].round(1)
grades_finais.columns = [c.lower() for c in grades_finais.columns]
salvar_geojson(grades_finais, "grade.geojson")

bairros = gpd.read_file(PASTA / "bairros.gpkg").to_crs(4326)
medias = tabela_geral.groupby("bairro")[BANDAS].mean().round(1)
medias.columns = [c.lower() for c in medias.columns]

bairros = bairros.merge(medias, left_on="bairro", right_index=True, how="left")
bairros["geometry"] = bairros.geometry.simplify(0.0001, preserve_topology=True)
salvar_geojson(bairros[["bairro", "geometry", *medias.columns]], "bairros.geojson")

#separando em arrays os valores do lst e das diferenças
valores = tabela_geral[COLS_MES].to_numpy().ravel()
valores = valores[~np.isnan(valores)]
difs = np.abs(dif.to_numpy().ravel())
difs = difs[~np.isnan(difs)]


#informações gerais
meta = {
    "periodo": f"{PERIODO[0][:4]} a {PERIODO[1][:4]}",
    "n_imagens": [n_imagens_total] + [n_imagens_por_mes],
    "mediana": [lim(tabela_geral["LST_ano"].median())] + [lim(mediana_cidade[c]) for c in COLS_MES],
    "escala_temp": [math.floor(np.percentile(valores, 2)), math.ceil(np.percentile(valores, 98))],
    "escala_dif": math.ceil(np.percentile(difs, 98) * 2) / 2,
}

with open(SAIDA / "meta.json", "w", encoding="utf-8") as f:
    json.dump(meta, f, ensure_ascii=False, indent=1)

for categoria, nomes in CAMADAS_OSM.items():
    bruto = ler_camadas(nomes)
    salvar_geojson(preparar_local(bruto, pontos=(categoria != "parques"), tabela_geral=tabela_geral), f"{categoria}.geojson")