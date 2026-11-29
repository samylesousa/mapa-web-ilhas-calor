# Mapas de calor dos bairros de Sobral durante o ano

Autora: Samyle de Sousa Araújo

> Projeto final do Space Tech Bootcamp 2026 (Future Tech Leaders Brasil)

### Descrição geral

O seguinte projeto é um mapa web interativo das ilhas de calor da cidade de Sobral, no qual são apresentadas as temperaturas da superficíe dos bairros ao longo do ano, mês a mês. Ademais, o mapa também apresenta escolas, hospitais, postos de saúdes e parques, para que a comunidade seja capaz de inteirar-se sobre as áreas mais quentes e quais serviços estão alocados nessas áreas.

Todo o projeto foi realizado com os dados abertos do satélite **Landsat** e do **OpenStreetMap**.

Mapa publicado: [Mapa](https://samylesousa.github.io/mapa-web-ilhas-calor/mapa/)

Captura do mapa - Apresentando as temperaturas durante os 12 meses do ano

<img src="mapa/src/mapa.gif" width="600">

### Funcionalidades do mapa

O mapa se divide em três seções principais, a primeira apresenta as temperaturas da superfície, a segunda as ilhas de calor da cidade e a última o calor fixo. Essas e as demais funcionalidades estão detalhadas na tabela abaixo.

| Funcionalidade | Descrição |
|---|---|
| **Temperatura** | Apresenta a temperatura da superfície em °C, em quadradinhos de 200 m, para cada mês (janeiro a dezembro) ou para a média do ano. |
| **Ilha de calor** | Exibe o quanto cada quadradinho está acima ou abaixo da média da cidade no mês escolhido. Sendo as manchas vermelhas as ilhas de calor. |
| **Calor fixo** | Menciona em que porcentagem dos meses a área ficou entre as 10% mais quentes da cidade, além de mostrar também onde o calor se concentra o ano todo. |
| **Escolas, saúde e parques** | Apresenta as principais instituições da cidade e suas principais estatísticas durante o ano. |
| **Lista dos mais expostos** | Uma lista com as escolas e unidades de saúde que estão em áreas mais quentes. |
| **Fundo de satélite** | Uma camada alternativa ao fundo do mapa. |
  
---


### Metodologia utilizada
Foi utilizada apenas a área urbana da cidade, ou seja as áreas rurais e de distritos foram excluídas da análise. No entando elas poderão ser adicionadas para expansão do mapa em outras versões.

Em relação a aquisição dos dados ela foi feita através do **Landsat** e do **Google Earth Engine** e o período utilizado foi de 2015 a 2025. Após a coleta de dados a área do munícipio foi dividida em quadrados de 200m, usando o sistema de coordenadas **SIRGAS 2000/UTM 24S**, para realizar os cálculos da mediana de cada região mês a mês durante os anos 2015-2025. Ademais, também foram calculadas métricas como diferença da temperatura em relação a mediana total da cidade, quais são os pontos mais quentes etc.

Para as instituições apresentadas no mapa, os dados foram adquiridos do OpenStreetMap. E por fim, uma escala de cores foi fixada para demonstrar a variação de temperatura entre as regiões.

As tecnologias utilizadas foram:
* **HTML/CSS**
* **JavaScript/Leaflet**
* **Python**
* **Landsat**
* **Open Street Map**
* **Google Earth Engine**


### Relevância para os ODS
* **ODS 11 - cidades e comunidades sustentávies** : o mapa mostra onde o calor urbano se concentra, o que pode auxiliar no planejamento da cidade.

* **ODS 13 - ação contra a mudança global do clima** : o mapa acompanha o calor ao longo ano e com isso pode servir de base para monitorar mudanças.

* **ODS 3 - saúde e bem-estar** : o mapa destaca escolas e unidades de saúde em áreas de calor recorrente, mostrando onde estudantes, pacientes e profissionais ficam mais expostos.


### Estrutura do repositório

```
.
├── 01_config_inicial.py         # configurações iniciais do projeto
├── 02_ilhas_calor.py            # geração dos arquivos lidos pelo mapa
├── mapa/                        # o site (HTML + dados prontos)
│   ├── index.html
│   ├── index.css
│   ├── mapa.js
│   └── dados/                   # gerado pelo 02
│       ├── grade.geojson
│       ├── bairros.geojson
│       ├── escolas.geojson
│       ├── saude.geojson
│       ├── parques.geojson
│       └── meta.json
├── dados/                       # dados intermediários 
├── .python-version
├── pyproject.toml
├── .gitignore
└── README.md
```

### Instalação

O que você precisa
- **Python 3.10 ou mais novo**
- Uma conta no **Google Earth Engine** com um projeto Google Cloud

Tutorial de como criar uma conta e um projeto no Google Earth Engine: [https://developers.google.com/earth-engine/guides/access]

Passo a passo

1. Baixe o respositório
```git clone https://github.com/samylesousa/mapa-web-ilhas-calor.git```

2. Crie o ambiente virtual e instale as dependências
```uv sync```

3. Execute os primeiros scripts
```python 01_config_inicial.py```
```python 02_ilhas_calor.py```

4. Rode o mapa localmente 
```uv run python -m http.server -d mapa 8000```


### Possíveis atualizações futuras
* Ampliação do mapa para englobar as áreas rurais e os distritos.
* Adicionar um filtro por bairro e busca por nome de escola ou unidade
* Replicar o mapa para outras cidades do Ceará



### Créditos dos dados
 
- Landsat 8/9: USGS e NASA.
- Sentinel-2: Copernicus, ESA.
- Mapa e locais: © contribuidores do [OpenStreetMap](https://www.openstreetmap.org/copyright), sob a licença ODbL.
- Imagens de satélite de fundo: Esri.
- Biblioteca de mapas: [Leaflet](https://leafletjs.com/).

