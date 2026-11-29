(async function () {
  const $ = seletor => document.querySelector(seletor);
  const $$ = seletor => document.querySelectorAll(seletor);

  const MESES_LONGOS = [
    "janeiro", "fevereiro", "março", "abril", "maio", "junho",
    "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"
  ];

  const MESES_CURTOS = [
    "jan", "fev", "mar", "abr", "mai", "jun",
    "jul", "ago", "set", "out", "nov", "dez"
  ];

  const PALETAS = {
    temp: ["#fff0a8", "#fecc5c", "#fd8d3c", "#f03b20", "#bd0026", "#67000d"],
    dif: ["#2166ac", "#67a9cf", "#f2f0ec", "#ef8a62", "#b2182b"],
    rec: ["#f3f1ed", "#fcbba1", "#fb6a4a", "#cb181d", "#67000d"]
  };

  const NOTAS = {
    temp: "Quanto mais escuro, mais quente está a superfície. Use a barra de baixo para ver cada mês.",
    dif: "Mostra quanto cada área está mais quente (vermelho) ou mais fresca (azul) que a média da cidade no mês. As manchas vermelhas são as ilhas de calor.",
    rec: "Em quantos meses do ano a área ficou entre as 10% mais quentes da cidade. As mais escuras são quentes o ano todo."
  };

  const COR_SEM_DADO = "#8d8780";
  const POUCAS_IMAGENS = 10;
  const MOBILE = "(max-width:640px)";

  const estado = { mes: 0, modo: "temp" };



  const pad = n => String(n).padStart(2, "0");
  const chaveDoMes = mes => (mes === 0 ? "lst_ano" : "lst_" + pad(mes));
  const numeroOuNulo = v => (v === null || v === undefined || Number.isNaN(v) ? null : v);
  const valorDoMes = (props, mes) => numeroOuNulo(props[chaveDoMes(mes)]);
  const exposicao = p => (p && p.n_meses ? p.rec / p.n_meses : 0);

  const graus = v => v.toFixed(1).replace(".", ",") + " °C";

  const sinal = d => {
    const simbolo = d >= 0 ? "+" : "−";
    return simbolo + Math.abs(d).toFixed(1).replace(".", ",") + " °C";
  };

  const nomeDoMes = mes => {
    if (mes === 0) return "Média do ano todo";
    const nome = MESES_LONGOS[mes - 1];
    return nome[0].toUpperCase() + nome.slice(1);
  };

  const difDaMediana = (v, mes) => sinal(v - meta.mediana[mes]);

  const hexParaRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

  function corDaPaleta(paleta, t) {
    t = Math.max(0, Math.min(1, t));

    const posicao = t * (paleta.length - 1);
    const i = Math.min(Math.floor(posicao), paleta.length - 2);
    const fracao = posicao - i;

    const a = hexParaRgb(paleta[i]);
    const b = hexParaRgb(paleta[i + 1]);
    const mistura = a.map((v, k) => Math.round(v + (b[k] - v) * fracao));

    return "rgb(" + mistura.join(",") + ")";
  }

  const gradiente = paleta => "linear-gradient(to right," + paleta.join(",") + ")";



  const carregar = arquivo =>
    fetch("dados/" + arquivo).then(resposta => {
      if (!resposta.ok) throw new Error(arquivo);
      return resposta.json();
    });

  const carregarOpcional = arquivo => carregar(arquivo).catch(() => null);

  let grade;
  let meta;

  try {
    [grade, meta] = await Promise.all([
      carregar("grade.geojson"),
      carregar("meta.json")
    ]);
  } catch (e) {
    document.body.insertAdjacentHTML(
      "beforeend",
      '<div class="erro"><b>Não consegui carregar os dados</b> (' + e.message + ").<br>" +
      "Abra o mapa por um servidor, não clicando no arquivo: " +
      "<code>uv run python -m http.server -d mapa 8000</code> e acesse http://localhost:8000.</div>"
    );
    $("#intro").classList.add("oculta");
    return;
  }

  const imagensPorMes = [meta.n_imagens[0][0], ...meta.n_imagens[1]];

  const [bairros, escolas, saude, parques] = await Promise.all(
    ["bairros", "escolas", "saude", "parques"].map(nome => carregarOpcional(nome + ".geojson"))
  );


  const celulaPorId = {};
  grade.features.forEach(f => {
    celulaPorId[f.properties.cell_id] = f.properties;
  });

  $("#periodo").textContent = meta.periodo;


  const map = L.map("map", { preferCanvas: true }).setView([-3.69, -40.35], 12);

  const mapaClaro = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "© OpenStreetMap | Landsat 8/9 USGS/NASA"
  }).addTo(map);

  const mapaSatelite = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    {
      maxZoom: 19,
      attribution: "Imagens © Esri | Landsat 8/9 USGS/NASA"
    }
  );


  function corDaCelula(p) {
    if (estado.modo === "rec") {
      return corDaPaleta(PALETAS.rec, exposicao(p));
    }

    const v = valorDoMes(p, estado.mes);

    if (estado.modo === "temp") {
      const [min, max] = meta.escala_temp;
      return corDaPaleta(PALETAS.temp, (v - min) / (max - min));
    }

    const amplitude = meta.escala_dif;
    const t = (v - meta.mediana[estado.mes]) / (2 * amplitude) + 0.5;
    return corDaPaleta(PALETAS.dif, t);
  }

  function semDado(p) {
    return estado.modo === "rec" ? !p.n_meses : valorDoMes(p, estado.mes) === null;
  }

  function estiloDaCelula(feature) {
    const p = feature.properties;
    const vazio = semDado(p);
    const cor = vazio ? COR_SEM_DADO : corDaCelula(p);
    const opacidade = vazio ? 0.6 : 0.8;

    return {
      color: cor,
      fillColor: cor,
      fillOpacity: opacidade,
      opacity: opacidade,
      weight: 0.6
    };
  }



  function textoCurto(p) {
    const bairro = p.bairro ? "<b>" + p.bairro + "</b><br>" : "";

    if (!p.n_meses) return bairro + "Sem imagem de satélite aproveitável";

    if (estado.modo === "rec") {
      return bairro + "Entre as mais quentes em " + p.rec + " de " + p.n_meses + " meses";
    }

    const v = valorDoMes(p, estado.mes);
    if (v === null) return bairro + "Sem imagem boa neste mês";

    return bairro + graus(v) + " (" + difDaMediana(v, estado.mes) + " da média da cidade)";
  }

  // Mini gráfico de barras com os 12 meses
  function graficoDoAno(p) {
    const [min, max] = meta.escala_temp;
    let barras = "";
    let rotulos = "";

    for (let mes = 1; mes <= 12; mes++) {
      const v = valorDoMes(p, mes);
      const t = v === null ? 0 : (v - min) / (max - min);
      const altura = v === null ? 4 : Math.max(8, Math.min(56, Math.round(t * 50 + 6)));
      const cor = v === null ? "#ddd" : corDaPaleta(PALETAS.temp, t);
      const classe = mes === estado.mes ? "atual" : "";
      const dica = MESES_LONGOS[mes - 1] + ": " + (v === null ? "sem dado" : graus(v));

      barras +=
        '<div class="' + classe + '" style="height:' + altura + "px;background:" + cor + '"' +
        ' title="' + dica + '"></div>';
      rotulos += "<span>" + MESES_CURTOS[mes - 1][0] + "</span>";
    }

    return '<div class="grafico">' + barras + '</div><div class="rotulos">' + rotulos + "</div>";
  }

  function popupDaCelula(p) {
    const v = valorDoMes(p, estado.mes);

    const diferenca = v === null
      ? ""
      : '<div class="peq">' + difDaMediana(v, estado.mes) + " em relação à média da cidade</div>";

    const recorrencia = p.n_meses
      ? '<div class="peq">Entre as 10% mais quentes da cidade em <b>' + p.rec + " de " + p.n_meses + "</b> meses</div>"
      : "";

    return (
      '<div class="pop">' +
        '<b class="t">' + (p.bairro || "Sobral") + "</b>" +
        '<div class="peq">' + nomeDoMes(estado.mes) + "</div>" +
        '<div class="grande">' + (v === null ? "sem imagem boa" : graus(v)) + "</div>" +
        diferenca +
        recorrencia +
        graficoDoAno(p) +
      "</div>"
    );
  }



  const camadaCelulas = L.geoJSON(grade, {
    style: estiloDaCelula,
    onEachFeature: (feature, layer) => {
      layer.bindTooltip(() => textoCurto(feature.properties), { sticky: true });
      layer.bindPopup(() => popupDaCelula(feature.properties), { minWidth: 220 });
    }
  }).addTo(map);

  map.fitBounds(camadaCelulas.getBounds());


  map.createPane("contorno").style.zIndex = 450;
  map.getPane("contorno").style.pointerEvents = "none";

  const camadaBairros = bairros
    ? L.geoJSON(bairros, {
        pane: "contorno",
        interactive: false,
        style: { color: "#2b2825", weight: 1, fill: false, opacity: 0.7 }
      }).addTo(map)
    : null;



  function popupDoLocal(feature, tipo) {
    const p = feature.properties;
    const celula = celulaPorId[p.cell_id];
    let detalhes = '<div class="peq">Sem dado de temperatura aqui</div>';

    if (celula) {
      const v = valorDoMes(celula, estado.mes);

      if (v !== null) {
        detalhes =
          '<div class="grande">' + graus(v) + "</div>" +
          '<div class="peq">' + nomeDoMes(estado.mes) + ", " +
          difDaMediana(v, estado.mes) + " da média da cidade</div>";
      }

      if (celula.n_meses) {
        detalhes +=
          '<div class="peq">Área entre as mais quentes em <b>' +
          celula.rec + " de " + celula.n_meses + "</b> meses</div>";
      }
    }

    return (
      '<div class="pop">' +
        '<b class="t">' + p.nome + "</b>" +
        '<div class="peq">' + tipo + "</div>" +
        detalhes +
        (celula ? graficoDoAno(celula) : "") +
      "</div>"
    );
  }

  
  const marcadores = [];

  function criarCamadaDePontos(geojson, classe, emoji, tipo) {
    if (!geojson) return null;

    return L.geoJSON(geojson, {
      pointToLayer: (feature, latlng) => {
        const icone = L.divIcon({
          className: "poi " + classe,
          html: emoji,
          iconSize: [24, 24]
        });
        const marcador = L.marker(latlng, { icon: icone });

        marcadores.push({ f: feature, m: marcador, emoji, rotulo: tipo });
        return marcador;
      },
      onEachFeature: (feature, layer) => {
        layer.bindPopup(() => popupDoLocal(feature, tipo));
      }
    });
  }

  const camadaEscolas = criarCamadaDePontos(escolas, "escola", "🏫", "Escola");
  const camadaSaude = criarCamadaDePontos(saude, "saude", "🏥", "Unidade de saúde");

  const camadaParques = parques
    ? L.geoJSON(parques, {
        style: { color: "#1b5e20", weight: 1, fillColor: "#43a047", fillOpacity: 0.5 },
        pointToLayer: (feature, latlng) =>
          L.circleMarker(latlng, {
            radius: 6,
            color: "#1b5e20",
            fillColor: "#43a047",
            fillOpacity: 0.8,
            weight: 1
          }),
        onEachFeature: (feature, layer) => {
          layer.bindPopup(() => popupDoLocal(feature, "Parque ou praça"));
        }
      })
    : null;



  const caixinhas = [
    [camadaParques, "#c-parques"],
    [camadaEscolas, "#c-escolas"],
    [camadaSaude, "#c-saude"],
    [camadaBairros, "#c-bairros"]
  ];

  caixinhas.forEach(([camada, seletor]) => {
    const caixa = $(seletor);


    if (!camada) {
      caixa.checked = false;
      caixa.disabled = true;
      caixa.parentElement.classList.add("off");
      return;
    }

    if (caixa.checked) camada.addTo(map);

    caixa.addEventListener("change", () => {
      if (caixa.checked) camada.addTo(map);
      else map.removeLayer(camada);
    });
  });

  $("#c-sat").addEventListener("change", e => {
    if (e.target.checked) {
      mapaSatelite.addTo(map);
      map.removeLayer(mapaClaro);
    } else {
      mapaClaro.addTo(map);
      map.removeLayer(mapaSatelite);
    }
  });



  const maisExpostos = marcadores
    .map(item => ({ ...item, celula: celulaPorId[item.f.properties.cell_id] }))
    .filter(item => item.celula && item.celula.n_meses && item.f.properties.nome !== "(sem nome)")
    .sort((a, b) => {
      const porExposicao = exposicao(b.celula) - exposicao(a.celula);
      const porTemperatura = (numeroOuNulo(b.celula.lst_ano) ?? 0) - (numeroOuNulo(a.celula.lst_ano) ?? 0);
      return porExposicao || porTemperatura;
    })
    .slice(0, 8);

  if (!maisExpostos.length) $("#g-expostos").style.display = "none";

  function irParaLocal(item) {
    const ehEscola = item.rotulo === "Escola";
    const camada = ehEscola ? camadaEscolas : camadaSaude;
    const caixa = $(ehEscola ? "#c-escolas" : "#c-saude");

    if (!map.hasLayer(mapaSatelite) && !map.hasLayer(mapaClaro)) mapaClaro.addTo(map);

    if (!map.hasLayer(camada)) {
      camada.addTo(map);
      caixa.checked = true;
    }

    map.flyTo(item.m.getLatLng(), 16);
    item.m.openPopup();

    if (matchMedia(MOBILE).matches) alternarPainel(true);
  }

  maisExpostos.forEach(item => {
    const { celula } = item;
    const li = document.createElement("li");

    const dif = numeroOuNulo(celula.lst_ano) === null
      ? ""
      : sinal(celula.lst_ano - meta.mediana[0]) + ", ";

    li.innerHTML =
      "<button>" +
        '<span class="nome">' + item.emoji + " " + item.f.properties.nome + "</span><br>" +
        '<span class="det">' + dif + "quente em " + celula.rec + " de " + celula.n_meses + " meses</span>" +
      "</button>";

    li.firstChild.addEventListener("click", () => irParaLocal(item));
    $("#lista").appendChild(li);
  });


  function atualizarLegenda() {
    const gradeCores = $("#grad");
    const textoMin = $("#leg-min");
    const textoMeio = $("#leg-meio");
    const textoMax = $("#leg-max");

    if (estado.modo === "temp") {
      gradeCores.style.background = gradiente(PALETAS.temp);
      textoMin.textContent = meta.escala_temp[0] + " °C";
      textoMeio.textContent = "";
      textoMax.textContent = meta.escala_temp[1] + " °C";
    } else if (estado.modo === "dif") {
      const a = meta.escala_dif;
      gradeCores.style.background = gradiente(PALETAS.dif);
      textoMin.textContent = "−" + a + " °C, mais fresco";
      textoMeio.textContent = "média da cidade";
      textoMax.textContent = "+" + a + " °C, mais quente";
    } else {
      gradeCores.style.background = gradiente(PALETAS.rec);
      textoMin.textContent = "nunca";
      textoMeio.textContent = "";
      textoMax.textContent = "quase todo mês";
    }
  }

  function atualizarBarraDoMes() {
    const modoRec = estado.modo === "rec";
    const info = $("#mes-info");

    $("#barra").classList.toggle("inativa", modoRec);
    $("#mes").disabled = modoRec;

    if (modoRec) {
      $("#mes-nome").textContent = "Ano todo";
      info.textContent = "Este modo considera os 12 meses";
      info.classList.remove("pouco");
      return;
    }

    const imagens = imagensPorMes[estado.mes];
    const poucas = estado.mes > 0 && imagens < POUCAS_IMAGENS;

    $("#mes-nome").textContent = nomeDoMes(estado.mes);

    info.textContent = estado.mes === 0
      ? "Média dos 12 meses, " + imagensPorMes[0]  + " imagens"
      : imagens + " imagens de satélite" + (poucas ? ", poucas: valores menos seguros" : "");

    info.classList.toggle("pouco", poucas);
  }

  function atualizar() {
    camadaCelulas.setStyle(estiloDaCelula);
    atualizarLegenda();
    $("#nota-modo").textContent = NOTAS[estado.modo];
    atualizarBarraDoMes();
  }


  $("#mes").addEventListener("input", e => {
    estado.mes = Number(e.target.value);
    atualizar();
  });

  $$("#modos button").forEach(botao => {
    botao.addEventListener("click", () => {
      estado.modo = botao.dataset.modo;

      $$("#modos button").forEach(outro => {
        outro.setAttribute("aria-pressed", outro === botao);
      });

      atualizar();
    });
  });

  function alternarPainel(fechar) {
    $("#painel").classList.toggle("fechado", fechar);
    $("#recolher").textContent = fechar ? "+" : "–";
    $("#recolher").setAttribute("aria-expanded", String(!fechar));
  }

  $("#recolher").addEventListener("click", () => {
    const estaFechado = $("#painel").classList.contains("fechado");
    alternarPainel(!estaFechado);
  });

  if (matchMedia(MOBILE).matches) alternarPainel(true);


  function montarAbertura() {
    const media = lista => lista.reduce((soma, v) => soma + v, 0) / lista.length;

    // Diferença entre os 10% mais quentes e os 10% mais frescos
    const anuais = grade.features
      .map(f => numeroOuNulo(f.properties.lst_ano))
      .filter(v => v !== null)
      .sort((a, b) => a - b);

    const decil = Math.max(1, Math.floor(anuais.length * 0.1));
    const distancia = media(anuais.slice(-decil)) - media(anuais.slice(0, decil));

    $("#gancho").innerHTML =
      "Em média, os trechos mais quentes da cidade ficam <b>" +
      distancia.toFixed(1).replace(".", ",") +
      " °C acima</b> dos mais frescos, e algumas áreas são as mais quentes em quase todos os meses do ano.";

    const itens = [];

    // Mês mais quente e mais fresco
    const medianas = meta.mediana.slice(1);
    const validas = medianas.filter(v => v !== null);
    const mesQuente = medianas.indexOf(Math.max(...validas));
    const mesFresco = medianas.indexOf(Math.min(...validas));

    itens.push(
      "O mês mais quente é <b>" + MESES_LONGOS[mesQuente] + "</b> (" + graus(medianas[mesQuente]) +
      " de mediana) e o mais fresco é <b>" + MESES_LONGOS[mesFresco] + "</b> (" + graus(medianas[mesFresco]) + ")."
    );

    // Quantas escolas e unidades de saúde estão em áreas quentes
    [[escolas, "escolas"], [saude, "unidades de saúde"]].forEach(([geojson, nome]) => {
      if (!geojson) return;

      const celulas = geojson.features
        .map(f => celulaPorId[f.properties.cell_id])
        .filter(c => c && c.n_meses);

      if (!celulas.length) return;

      const quentes = celulas.filter(c => exposicao(c) >= 0.5).length;

      itens.push(
        "<b>" + quentes + " de " + celulas.length + " " + nome + "</b> ficam em áreas que estão " +
        "entre as mais quentes da cidade em metade dos meses ou mais."
      );
    });

    itens.push(
      "Troque entre <b>Temperatura</b>, <b>Ilha de calor</b> e <b>Calor fixo</b> " +
      "e mova a barra de meses para ver como o calor muda no ano."
    );

    $("#intro-itens").innerHTML = itens.map(texto => "<li>" + texto + "</li>").join("");
  }

  montarAbertura();

  $("#entrar").addEventListener("click", () => $("#intro").classList.add("oculta"));
  $("#abrir-intro").addEventListener("click", () => $("#intro").classList.remove("oculta"));

  document.addEventListener("keydown", e => {
    if (e.key === "Escape") $("#intro").classList.add("oculta");
  });


  atualizar();
})();