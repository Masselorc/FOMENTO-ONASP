const fs = require("fs");
const path = require("path");
const XLSX = require("xlsx");
const { query, withTransaction } = require("../db/postgres-client");
const { registrarHistoricoPostgres } = require("./historico-service");
const { validarSenhaEdicao } = require("./auth-service");
const logsOperacionaisService = require("./logs-operacionais-service");

const PAGINA = "orcamento-2026";
const PLANILHA_ORCAMENTO = path.join(__dirname, "..", "..", "Planilhas", "orcamento_onasp.xlsx");
const ABA_BASE = "Base_Dados";
const ABA_PROCESSOS_NORMAIS = "Processos_Normais";
const ABA_PROFOR = "Andamento_CONV_PROFOR";

const STATUS_ORCAMENTO = [
  "PLANEJADO",
  "PROCESSO AUTUADO",
  "EM PESQUISA DE PREÇOS",
  "EM EXECUÇÃO",
  "EXECUTADO",
  "SUSPENSO",
  "CANCELADO",
  "VALIDAR"
];

const ITEM_MODELO_LOCAL_IA_ID = "APON-005";
const VALOR_ORIGINAL_MODELO_LOCAL_IA = 420000;
const VALOR_UNITARIO_MODELO_LOCAL_IA = 14000;
const VALOR_ESTIMADO_MODELO_LOCAL_IA = 678771.73;
const FRENTE_PESSOAL = "Pessoal";
const PROCESSO_DIARIAS_ID = "PESS-001";
const FRENTE_CAPACITACAO = "Capacitação para os Estados";
const VALOR_DISPONIVEL_CAPACITACAO_COM_CONGRESSO = 300000;
const FRENTE_CURSOS_ONASP = "Cursos ONASP";
const PROCESSO_INSCRICOES_CURSOS_ID = "CURS-001";
const PROCESSO_CONGRESSO_OUVIDORES_ID = "CURS-001-F01";

async function registrarLogOrcamentoSeguro(tipoEvento, resumo, payload) {
  try {
    await logsOperacionaisService.registrarLogOperacional({
      modulo: "sistema",
      tipoEvento,
      status: "sucesso",
      resumo,
      payload,
    });
  } catch (error) {
    console.warn(`[logs-operacionais] Falha ao registrar ${tipoEvento}: ${error?.message || "erro desconhecido"}`);
  }
}

const CAMPOS_EDITAVEIS_BASE = [
  "categoria",
  "descricao",
  "acao_orcamentaria",
  "plano_orcamentario",
  "natureza",
  "valor_previsto",
  "valor_disponibilizado",
  "valor_empenhado",
  "valor_executado",
  "valor_estimado_pesquisa_preco",
  "processo_autuado",
  "processo_sei",
  "status",
  "setor_atual",
  "responsavel_atual",
  "data_entrada_setor",
  "pendencia_atual",
  "observacao",
  "classificacao_gerencial",
  "pena_justa"
];

const CAMPOS_EDITAVEIS_RASTREIO = [
  "link_processo_sei",
  "data_processo_sei",
  "demanda_formalizada",
  "link_demanda_formalizada",
  "data_demanda_formalizada",
  "estudo_tecnico",
  "link_estudo_tecnico",
  "data_estudo_tecnico",
  "termo_referencia",
  "link_termo_referencia",
  "data_termo_referencia",
  "pesquisa_precos",
  "link_pesquisa_precos",
  "data_pesquisa_precos",
  "autorizacao_autoridade",
  "link_autorizacao_autoridade",
  "data_autorizacao_autoridade",
  "parecer_juridico",
  "link_parecer_juridico",
  "data_parecer_juridico",
  "empenho",
  "link_empenho",
  "data_empenho",
  "contrato",
  "link_contrato",
  "data_contratacao",
  "ordem_servico",
  "link_ordem_servico",
  "data_ordem_servico",
  "data_entrega",
  "ordem_bancaria",
  "link_ordem_bancaria",
  "data_ordem_bancaria",
  "profor_autuacao",
  "link_profor_autuacao",
  "data_profor_autuacao",
  "profor_parecer_tecnico",
  "link_profor_parecer_tecnico",
  "data_profor_parecer_tecnico",
  "profor_minuta_edital",
  "link_profor_minuta_edital",
  "data_profor_minuta_edital",
  "profor_ddo_cgof",
  "link_profor_ddo_cgof",
  "data_profor_ddo_cgof",
  "profor_abertura_programa",
  "link_profor_abertura_programa",
  "data_profor_abertura_programa",
  "profor_parecer_conjur",
  "link_profor_parecer_conjur",
  "data_profor_parecer_conjur",
  "profor_publicacao_gabsec",
  "link_profor_publicacao_gabsec",
  "data_profor_publicacao_gabsec"
];

const CAMPOS_EDITAVEIS = new Set([
  ...CAMPOS_EDITAVEIS_BASE,
  ...CAMPOS_EDITAVEIS_RASTREIO
]);
const ALIASES_CAMPOS_EDITAVEIS = {
  setorAtual: "setor_atual",
  responsavelAtual: "responsavel_atual",
  dataEntradaSetor: "data_entrada_setor",
  pendenciaAtual: "pendencia_atual",
  penaJusta: "pena_justa"
};
const CAMPOS_ACOMPANHAMENTO_GERENCIAL = new Set([
  "setor_atual",
  "responsavel_atual",
  "data_entrada_setor",
  "pendencia_atual",
  "observacao"
]);
const CAMPOS_REPLICAVEIS_POR_PROCESSO = new Set([
  ...CAMPOS_ACOMPANHAMENTO_GERENCIAL,
  ...CAMPOS_EDITAVEIS_RASTREIO
]);
const CAMPOS_MONETARIOS_ORCAMENTO = new Set([
  "valor_previsto",
  "valor_disponibilizado",
  "valor_empenhado",
  "valor_executado",
  "valor_estimado_pesquisa_preco",
  "valor_unitario",
  "valor_alocado_origem"
]);
const CAMPOS_NOVOS_PERMITIDOS = new Set([
  "id",
  "categoria",
  "descricao",
  "natureza",
  "valor_previsto",
  "valorPrevisto",
  "valor_estimado_pesquisa_preco",
  "valorEstimadoPesquisaPreco",
  "processo_autuado",
  "processoAutuado",
  "pena_justa",
  "penaJusta",
  "processo_sei",
  "processoSei",
  "status",
  "setor_atual",
  "setorAtual",
  "responsavel_atual",
  "responsavelAtual",
  "data_entrada_setor",
  "dataEntradaSetor",
  "pendencia_atual",
  "pendenciaAtual",
  "observacao"
]);

const COLUNAS_ORCAMENTO = [
  "id",
  "categoria",
  "descricao",
  "acao_orcamentaria",
  "plano_orcamentario",
  "natureza",
  "valor_previsto",
  "valor_disponibilizado",
  "valor_empenhado",
  "valor_executado",
  "valor_estimado_pesquisa_preco",
  "processo_autuado",
  "processo_sei",
  "status",
  "setor_atual",
  "responsavel_atual",
  "data_entrada_setor",
  "pendencia_atual",
  "observacao",
  "compoe_orcamento",
  "processo_pai_id",
  "tipo_processo",
  "origem_recurso_id",
  "ordem_exibicao",
  "valor_alocado_origem",
  "classificacao_gerencial",
  "pena_justa",
  "ativo",
  "tipo_rastreio",
  "abrangencia",
  "quantidade",
  "unidade",
  "valor_unitario",
  "link_processo_sei",
  "data_processo_sei",
  "demanda_formalizada",
  "link_demanda_formalizada",
  "data_demanda_formalizada",
  "estudo_tecnico",
  "link_estudo_tecnico",
  "data_estudo_tecnico",
  "termo_referencia",
  "link_termo_referencia",
  "data_termo_referencia",
  "pesquisa_precos",
  "link_pesquisa_precos",
  "data_pesquisa_precos",
  "autorizacao_autoridade",
  "link_autorizacao_autoridade",
  "data_autorizacao_autoridade",
  "parecer_juridico",
  "link_parecer_juridico",
  "data_parecer_juridico",
  "empenho",
  "link_empenho",
  "data_empenho",
  "contrato",
  "link_contrato",
  "data_contratacao",
  "ordem_servico",
  "link_ordem_servico",
  "data_ordem_servico",
  "data_entrega",
  "ordem_bancaria",
  "link_ordem_bancaria",
  "data_ordem_bancaria",
  "profor_autuacao",
  "link_profor_autuacao",
  "data_profor_autuacao",
  "profor_parecer_tecnico",
  "link_profor_parecer_tecnico",
  "data_profor_parecer_tecnico",
  "profor_minuta_edital",
  "link_profor_minuta_edital",
  "data_profor_minuta_edital",
  "profor_ddo_cgof",
  "link_profor_ddo_cgof",
  "data_profor_ddo_cgof",
  "profor_abertura_programa",
  "link_profor_abertura_programa",
  "data_profor_abertura_programa",
  "profor_parecer_conjur",
  "link_profor_parecer_conjur",
  "data_profor_parecer_conjur",
  "profor_publicacao_gabsec",
  "link_profor_publicacao_gabsec",
  "data_profor_publicacao_gabsec"
];

const CAMPOS_BACKFILL_SE_NAO_PREENCHIDOS = COLUNAS_ORCAMENTO.filter((campo) => (
  !["id", "valor_estimado_pesquisa_preco", "observacao", "ativo", "compoe_orcamento"].includes(campo)
));

const MAPA_CAMEL = {
  tipo_rastreio: "tipoRastreio",
  acao_orcamentaria: "acaoOrcamentaria",
  plano_orcamentario: "planoOrcamentario",
  valor_previsto: "valorPrevisto",
  valor_disponibilizado: "valorDisponibilizado",
  valor_empenhado: "valorEmpenhado",
  valor_executado: "valorExecutado",
  valor_estimado_pesquisa_preco: "valorEstimadoPesquisaPreco",
  processo_sei: "processoSei",
  setor_atual: "setorAtual",
  responsavel_atual: "responsavelAtual",
  data_entrada_setor: "dataEntradaSetor",
  pendencia_atual: "pendenciaAtual",
  processo_autuado: "processoAutuadoNumero",
  compoe_orcamento: "compoeOrcamentoNumero",
  processo_pai_id: "processoPaiId",
  tipo_processo: "tipoProcesso",
  origem_recurso_id: "origemRecursoId",
  ordem_exibicao: "ordemExibicao",
  valor_alocado_origem: "valorAlocadoOrigem",
  classificacao_gerencial: "classificacaoGerencial",
  pena_justa: "penaJustaNumero",
  link_processo_sei: "linkProcessoSei",
  data_processo_sei: "dataProcessoSei",
  demanda_formalizada: "demandaFormalizada",
  link_demanda_formalizada: "linkDemandaFormalizada",
  data_demanda_formalizada: "dataDemandaFormalizada",
  estudo_tecnico: "estudoTecnico",
  link_estudo_tecnico: "linkEstudoTecnico",
  data_estudo_tecnico: "dataEstudoTecnico",
  termo_referencia: "termoReferencia",
  link_termo_referencia: "linkTermoReferencia",
  data_termo_referencia: "dataTermoReferencia",
  pesquisa_precos: "pesquisaPrecos",
  link_pesquisa_precos: "linkPesquisaPrecos",
  data_pesquisa_precos: "dataPesquisaPrecos",
  autorizacao_autoridade: "autorizacaoAutoridade",
  link_autorizacao_autoridade: "linkAutorizacaoAutoridade",
  data_autorizacao_autoridade: "dataAutorizacaoAutoridade",
  parecer_juridico: "parecerJuridico",
  link_parecer_juridico: "linkParecerJuridico",
  data_parecer_juridico: "dataParecerJuridico",
  link_empenho: "linkEmpenho",
  data_empenho: "dataEmpenho",
  link_contrato: "linkContrato",
  data_contratacao: "dataContratacao",
  ordem_servico: "ordemServico",
  link_ordem_servico: "linkOrdemServico",
  data_ordem_servico: "dataOrdemServico",
  data_entrega: "dataEntrega",
  ordem_bancaria: "ordemBancaria",
  link_ordem_bancaria: "linkOrdemBancaria",
  data_ordem_bancaria: "dataOrdemBancaria",
  profor_autuacao: "proforAutuacao",
  link_profor_autuacao: "linkProforAutuacao",
  data_profor_autuacao: "dataProforAutuacao",
  profor_parecer_tecnico: "proforParecerTecnico",
  link_profor_parecer_tecnico: "linkProforParecerTecnico",
  data_profor_parecer_tecnico: "dataProforParecerTecnico",
  profor_minuta_edital: "proforMinutaEdital",
  link_profor_minuta_edital: "linkProforMinutaEdital",
  data_profor_minuta_edital: "dataProforMinutaEdital",
  profor_ddo_cgof: "proforDdoCgof",
  link_profor_ddo_cgof: "linkProforDdoCgof",
  data_profor_ddo_cgof: "dataProforDdoCgof",
  profor_abertura_programa: "proforAberturaPrograma",
  link_profor_abertura_programa: "linkProforAberturaPrograma",
  data_profor_abertura_programa: "dataProforAberturaPrograma",
  profor_parecer_conjur: "proforParecerConjur",
  link_profor_parecer_conjur: "linkProforParecerConjur",
  data_profor_parecer_conjur: "dataProforParecerConjur",
  profor_publicacao_gabsec: "proforPublicacaoGabsec",
  link_profor_publicacao_gabsec: "linkProforPublicacaoGabsec",
  data_profor_publicacao_gabsec: "dataProforPublicacaoGabsec"
};

function valorBooleano(valor) {
  if (valor === true || valor === 1 || String(valor).trim() === "1" || String(valor).trim().toLowerCase() === "true") {
    return true;
  }
  return false;
}

function normalizarDataPostgres(valor) {
  if (valor === null || valor === undefined) return null;
  const texto = String(valor).trim();
  if (texto === "") return null;

  // DD/MM/YYYY
  const matchBr = texto.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (matchBr) {
    const dia = matchBr[1].padStart(2, "0");
    const mes = matchBr[2].padStart(2, "0");
    const ano = matchBr[3];
    return `${ano}-${mes}-${dia}`;
  }

  // YYYY-MM-DD
  const matchIsoDate = texto.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (matchIsoDate) {
    return texto;
  }

  // ISO Datetime (YYYY-MM-DDTHH:MM:SS...)
  if (texto.includes("T")) {
    const parteData = texto.split("T")[0];
    const matchPart = parteData.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (matchPart) return parteData;
  }

  // Outros formatos que comecem com YYYY-MM-DD
  const matchPrefix = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (matchPrefix) {
    return matchPrefix[0];
  }

  return texto;
}

function normalizarTexto(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase();
}

function limparTexto(valor) {
  return String(valor ?? "").replace(/\s+/g, " ").trim();
}

function normalizarStatusOrcamento(status) {
  const texto = normalizarTexto(status).replace(/\s+/g, " ");
  const mapa = {
    PLANEJADO: "PLANEJADO",
    "PROCESSO AUTUADO": "PROCESSO AUTUADO",
    "EM PESQUISA DE PRECOS": "EM PESQUISA DE PREÇOS",
    "EM EXECUCAO": "EM EXECUÇÃO",
    EXECUTADO: "EXECUTADO",
    SUSPENSO: "SUSPENSO",
    CANCELADO: "CANCELADO",
    VALIDAR: "VALIDAR"
  };

  if (mapa[texto]) return mapa[texto];
  if (texto.includes("EXECUCAO")) return "EM EXECUÇÃO";
  if (texto.includes("AUTUADO") || texto.includes("PROCESSO")) return "PROCESSO AUTUADO";
  if (texto.includes("PESQUISA")) return "EM PESQUISA DE PREÇOS";
  if (texto.includes("EXECUTADO")) return "EXECUTADO";
  if (texto.includes("SUSPENS")) return "SUSPENSO";
  if (texto.includes("CANCEL")) return "CANCELADO";
  if (texto.includes("VALID")) return "VALIDAR";
  return "PLANEJADO";
}

function statusIndicaProcessoAutuado(status) {
  const normalizado = normalizarStatusOrcamento(status);
  return normalizado !== "PLANEJADO" && normalizado !== "VALIDAR";
}

function sincronizarStatusEProcessoAutuado(status, processoAutuado) {
  const statusNormalizado = normalizarStatusOrcamento(status);
  const processoAutuadoNormalizado = valorBooleano(processoAutuado);

  if (statusIndicaProcessoAutuado(statusNormalizado)) {
    return {
      status: statusNormalizado,
      processo_autuado: true
    };
  }

  if (
    processoAutuadoNormalizado
    && (statusNormalizado === "PLANEJADO" || statusNormalizado === "VALIDAR")
  ) {
    return {
      status: "PROCESSO AUTUADO",
      processo_autuado: true
    };
  }

  return {
    status: statusNormalizado,
    processo_autuado: processoAutuadoNormalizado
  };
}

function normalizarClassificacaoGerencial(valor) {
  const texto = normalizarTexto(valor).replace(/\s+/g, "_");

  if (
    texto === "APARELHAMENTO"
    || texto === "SIM"
    || texto === "S"
    || texto === "1"
    || texto === "TRUE"
  ) {
    return "APARELHAMENTO";
  }

  if (
    texto === "NAO_APARELHAMENTO"
    || texto === "NAO"
    || texto === "N"
    || texto === "0"
    || texto === "FALSE"
  ) {
    return "NAO_APARELHAMENTO";
  }

  return "NAO_APARELHAMENTO";
}

function classificarGerencialmenteItemOrcamento(item) {
  const id = normalizarTexto(item?.id);
  const idsAparelhamento = new Set([
    "APON-001",
    "APON-002",
    "APON-003",
    "APON-004",
    "APON-005",
    "CONV-001"
  ]);

  return idsAparelhamento.has(id) ? "APARELHAMENTO" : "NAO_APARELHAMENTO";
}

function converterNumero(valor) {
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : 0;
  const texto = String(valor ?? "").trim();
  if (!texto) return 0;
  const normalizado = texto.replace(/\s+/g, "").replace(/^R\$/i, "");
  if (normalizado.includes(",") && normalizado.includes(".")) {
    return Number.parseFloat(normalizado.replace(/\./g, "").replace(",", ".")) || 0;
  }
  if (normalizado.includes(",")) return Number.parseFloat(normalizado.replace(",", ".")) || 0;
  return Number.parseFloat(normalizado) || 0;
}

function arredondarMoeda(valor) {
  return Math.round((Number(valor) + Number.EPSILON) * 100) / 100;
}

function converterNumeroEstrito(valor) {
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : Number.NaN;
  const texto = String(valor ?? "").trim();
  if (!texto) return Number.NaN;
  const normalizado = texto.replace(/\s+/g, "").replace(/^R\$/i, "");
  if (normalizado.includes(",") && normalizado.includes(".")) {
    return Number.parseFloat(normalizado.replace(/\./g, "").replace(",", "."));
  }
  if (normalizado.includes(",")) return Number.parseFloat(normalizado.replace(",", "."));
  return Number.parseFloat(normalizado);
}

function obterTextoOpcional(payload, ...nomes) {
  for (const nome of nomes) {
    const valor = limparTexto(payload?.[nome]);
    if (valor) return valor;
  }
  return "";
}

function normalizarStatusParaCriacao(status) {
  const texto = normalizarTexto(status).replace(/\s+/g, " ");
  if (!texto) {
    return { status: "PLANEJADO", valido: true, informado: false };
  }

  const mapa = {
    PLANEJADO: "PLANEJADO",
    "PROCESSO AUTUADO": "PROCESSO AUTUADO",
    "EM PESQUISA DE PRECOS": "EM PESQUISA DE PREÇOS",
    "EM EXECUCAO": "EM EXECUÇÃO",
    EXECUTADO: "EXECUTADO",
    SUSPENSO: "SUSPENSO",
    CANCELADO: "CANCELADO",
    VALIDAR: "VALIDAR"
  };

  if (mapa[texto]) return { status: mapa[texto], valido: true, informado: true };
  if (texto.includes("EXECUCAO")) return { status: "EM EXECUÇÃO", valido: true, informado: true };
  if (texto.includes("AUTUADO") || texto.includes("PROCESSO")) return { status: "PROCESSO AUTUADO", valido: true, informado: true };
  if (texto.includes("PESQUISA")) return { status: "EM PESQUISA DE PREÇOS", valido: true, informado: true };
  if (texto.includes("EXECUTADO")) return { status: "EXECUTADO", valido: true, informado: true };
  if (texto.includes("SUSPENS")) return { status: "SUSPENSO", valido: true, informado: true };
  if (texto.includes("CANCEL")) return { status: "CANCELADO", valido: true, informado: true };
  if (texto.includes("VALID")) return { status: "VALIDAR", valido: true, informado: true };

  return { status: "PLANEJADO", valido: false, informado: true };
}

function normalizarTipoRastreioParaCriacao(tipoRastreio) {
  const texto = normalizarTexto(tipoRastreio).replace(/\s+/g, " ");
  if (!texto) {
    return { tipoRastreio: "PROCESSO NORMAL", valido: true, informado: false };
  }

  if (texto === "PROCESSO NORMAL") {
    return { tipoRastreio: "PROCESSO NORMAL", valido: true, informado: true };
  }

  if (texto === "CONVENIO / PROFOR" || texto === "CONVÊNIO / PROFOR" || texto === "PROFOR / CONVENIO" || texto === "PROFOR / CONVÊNIO") {
    return { tipoRastreio: "CONVÊNIO / PROFOR", valido: true, informado: true };
  }

  return { tipoRastreio: "PROCESSO NORMAL", valido: false, informado: true };
}

function sanitizarIdProcesso(id) {
  return limparTexto(id)
    .replace(/\s+/g, "-")
    .replace(/[^A-Za-z0-9._-]/g, "")
    .toUpperCase();
}

function gerarIdProcessoVinculado(processoPaiId, registros) {
  const base = sanitizarIdProcesso(processoPaiId);
  if (!base) return "";

  const usados = new Set(
    (Array.isArray(registros) ? registros : [])
      .map((registro) => String(registro?.id || "").trim().toUpperCase())
      .filter(Boolean)
  );

  let sequencial = 1;
  while (sequencial < 10_000) {
    const candidato = `${base}-F${String(sequencial).padStart(2, "0")}`;
    if (!usados.has(candidato.toUpperCase())) return candidato;
    sequencial += 1;
  }

  return "";
}

function calcularSaldoBasicoParaVinculo(processoPai, registros) {
  const filhosAtivos = (Array.isArray(registros) ? registros : []).filter((registro) => (
    String(registro?.processo_pai_id || "").trim() === String(processoPai?.id || "").trim()
    && valorBooleano(registro?.ativo)
  ));

  const totalFilhos = filhosAtivos.reduce((total, registro) => total + (Number(registro?.valor_previsto) || 0), 0);
  const totalPai = Number(processoPai?.valor_previsto) || 0;
  const empenhadoPai = Number(processoPai?.valor_empenhado) || 0;
  const executadoPai = Number(processoPai?.valor_executado) || 0;

  return arredondarMoeda(totalPai - empenhadoPai - executadoPai - totalFilhos);
}

function formatarDataPlanilha(valor) {
  if (valor === null || valor === undefined || valor === "") return "";
  if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
    return valor.toLocaleDateString("pt-BR", { timeZone: "UTC" });
  }
  if (typeof valor === "number" && Number.isFinite(valor)) {
    const data = new Date(Math.round((valor - 25569) * 86400 * 1000));
    return data.toLocaleDateString("pt-BR", { timeZone: "UTC" });
  }
  return limparTexto(valor);
}

function obterLinhas(sheet) {
  return XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    raw: true,
    defval: null,
    blankrows: false
  });
}

function normalizarOpcoesTermos(opcoes) {
  if (!Array.isArray(opcoes[0])) return [opcoes];
  return opcoes;
}

function obterIndice(headers, opcoes, ignorar = []) {
  const ignorados = ignorar.map(normalizarTexto);
  const conjuntos = normalizarOpcoesTermos(opcoes).map((grupo) => grupo.map(normalizarTexto));
  return headers.findIndex((header) => (
    !ignorados.some((termo) => header.includes(termo))
      && conjuntos.some((grupo) => grupo.every((termo) => header.includes(termo)))
  ));
}

function textoCelula(linha, indice, fallback = "") {
  if (indice < 0 || linha[indice] === null || linha[indice] === undefined) return fallback;
  return limparTexto(linha[indice]) || fallback;
}

function lerValor(linha, indice, tipo = "texto") {
  if (tipo === "numero") return arredondarMoeda(converterNumero(linha[indice]));
  if (tipo === "data") return formatarDataPlanilha(indice < 0 ? "" : linha[indice]);
  return textoCelula(linha, indice);
}

function montarMapaCamposPorId(sheet, definicoes) {
  const mapa = new Map();
  if (!sheet) return mapa;

  const linhas = obterLinhas(sheet);
  if (!linhas.length) return mapa;

  const headers = (linhas[0] || []).map(normalizarTexto);
  const colId = obterIndice(headers, ["ID"]);
  const indices = Object.entries(definicoes).map(([campo, config]) => ({
    campo,
    indice: obterIndice(headers, config.termos, config.ignorar || []),
    tipo: config.tipo || "texto"
  }));

  linhas.slice(1).forEach((linha) => {
    const id = textoCelula(linha, colId);
    if (!id) return;

    const dados = {};
    indices.forEach(({ campo, indice, tipo }) => {
      const valor = lerValor(linha, indice, tipo);
      if (valor !== "" && valor !== 0) dados[campo] = valor;
    });
    mapa.set(id, dados);
  });

  return mapa;
}

function montarMapaRastreioProcessosNormais(workbook) {
  return montarMapaCamposPorId(workbook.Sheets[ABA_PROCESSOS_NORMAIS], {
    status: { termos: ["STATUS"] },
    processo_sei: { termos: ["PROCESSO", "SEI"], ignorar: ["DATA", "LINK"] },
    link_processo_sei: { termos: ["LINK", "PROCESSO", "SEI"] },
    data_processo_sei: { termos: ["DATA", "PROCESSO", "SEI"], tipo: "data" },
    demanda_formalizada: { termos: [["DEMANDA"], ["DFD"], ["FORMALIZACAO", "DEMANDA"]], ignorar: ["DATA", "LINK"] },
    link_demanda_formalizada: { termos: [["LINK", "DEMANDA"], ["LINK", "DFD"]] },
    data_demanda_formalizada: { termos: [["DATA", "DEMANDA"], ["DATA", "DFD"]], tipo: "data" },
    estudo_tecnico: { termos: [["ETP"], ["ESTUDO", "TECNICO"], ["ESPECIFICACAO"]], ignorar: ["DATA", "LINK"] },
    link_estudo_tecnico: { termos: [["LINK", "ETP"], ["LINK", "ESTUDO", "TECNICO"], ["LINK", "ESPECIFICACAO"]] },
    data_estudo_tecnico: { termos: [["DATA", "ETP"], ["DATA", "ESTUDO", "TECNICO"], ["DATA", "ESPECIFICACAO"]], tipo: "data" },
    termo_referencia: { termos: ["TERMO", "REFERENCIA"], ignorar: ["DATA", "LINK"] },
    link_termo_referencia: { termos: ["LINK", "TERMO", "REFERENCIA"] },
    data_termo_referencia: { termos: ["DATA", "TERMO", "REFERENCIA"], tipo: "data" },
    pesquisa_precos: { termos: [["PESQUISA", "PRECO"], ["MAPA", "PRECO"], ["ORCAMENTO", "ESTIMADO"]], ignorar: ["DATA", "LINK"] },
    link_pesquisa_precos: { termos: [["LINK", "PESQUISA", "PRECO"], ["LINK", "MAPA", "PRECO"], ["LINK", "ORCAMENTO", "ESTIMADO"]] },
    data_pesquisa_precos: { termos: [["DATA", "PESQUISA", "PRECO"], ["DATA", "MAPA", "PRECO"], ["DATA", "ORCAMENTO", "ESTIMADO"]], tipo: "data" },
    autorizacao_autoridade: { termos: [["AUTORIZ"], ["APROVACAO"], ["APROVADO"]], ignorar: ["DATA", "LINK"] },
    link_autorizacao_autoridade: { termos: [["LINK", "AUTORIZ"], ["LINK", "APROVACAO"], ["LINK", "APROVADO"]] },
    data_autorizacao_autoridade: { termos: [["DATA", "AUTORIZ"], ["DATA", "APROVACAO"], ["DATA", "APROVADO"]], tipo: "data" },
    parecer_juridico: { termos: [["PARECER", "JURIDICO"], ["PARECER"]], ignorar: ["DATA", "LINK", "TECNICO"] },
    link_parecer_juridico: { termos: ["LINK", "PARECER"] },
    data_parecer_juridico: { termos: ["DATA", "PARECER"], tipo: "data" },
    empenho: { termos: ["EMPENHO"], ignorar: ["DATA", "LINK"] },
    link_empenho: { termos: ["LINK", "EMPENHO"] },
    data_empenho: { termos: ["DATA", "EMPENHO"], tipo: "data" },
    contrato: { termos: ["CONTRAT"], ignorar: ["DATA", "LINK"] },
    link_contrato: { termos: ["LINK", "CONTRAT"] },
    data_contratacao: { termos: ["DATA", "CONTRAT"], tipo: "data" },
    ordem_servico: { termos: ["ORDEM", "SERVICO"], ignorar: ["DATA", "LINK"] },
    link_ordem_servico: { termos: ["LINK", "ORDEM", "SERVICO"] },
    data_ordem_servico: { termos: ["DATA", "ORDEM", "SERVICO"], tipo: "data" },
    data_entrega: { termos: ["DATA", "ENTREG"], tipo: "data" },
    ordem_bancaria: { termos: [["ORDEM", "BANCARIA"], ["OB"]], ignorar: ["DATA", "LINK"] },
    link_ordem_bancaria: { termos: [["LINK", "ORDEM", "BANCARIA"], ["LINK", "OB"]] },
    data_ordem_bancaria: { termos: [["DATA", "ORDEM", "BANCARIA"], ["DATA", "OB"]], tipo: "data" }
  });
}

function montarMapaRastreioProfor(workbook) {
  return montarMapaCamposPorId(workbook.Sheets[ABA_PROFOR], {
    status: { termos: ["STATUS"] },
    processo_sei: { termos: ["PROCESSO", "SEI"], ignorar: ["DATA", "LINK"] },
    link_processo_sei: { termos: ["LINK", "PROCESSO", "SEI"] },
    data_processo_sei: { termos: ["DATA", "PROCESSO", "SEI"], tipo: "data" },
    profor_autuacao: { termos: ["AUTUACAO"], ignorar: ["DATA", "LINK"] },
    link_profor_autuacao: { termos: ["LINK", "AUTUACAO"] },
    data_profor_autuacao: { termos: ["DATA", "AUTUACAO"], tipo: "data" },
    profor_parecer_tecnico: { termos: ["PARECER", "TECNICO"], ignorar: ["DATA", "LINK"] },
    link_profor_parecer_tecnico: { termos: ["LINK", "PARECER", "TECNICO"] },
    data_profor_parecer_tecnico: { termos: ["DATA", "PARECER", "TECNICO"], tipo: "data" },
    profor_minuta_edital: { termos: ["MINUTA", "EDITAL"], ignorar: ["DATA", "LINK"] },
    link_profor_minuta_edital: { termos: ["LINK", "MINUTA", "EDITAL"] },
    data_profor_minuta_edital: { termos: ["DATA", "MINUTA", "EDITAL"], tipo: "data" },
    profor_ddo_cgof: { termos: [["DDO"], ["CGOF"]], ignorar: ["DATA", "LINK"] },
    link_profor_ddo_cgof: { termos: [["LINK", "DDO"], ["LINK", "CGOF"]] },
    data_profor_ddo_cgof: { termos: [["DATA", "DDO"], ["DATA", "CGOF"]], tipo: "data" },
    profor_abertura_programa: { termos: [["ABERTURA", "PROGRAMA"], ["CGGIR"]], ignorar: ["DATA", "LINK"] },
    link_profor_abertura_programa: { termos: [["LINK", "ABERTURA", "PROGRAMA"], ["LINK", "CGGIR"]] },
    data_profor_abertura_programa: { termos: [["DATA", "ABERTURA", "PROGRAMA"], ["DATA", "CGGIR"]], tipo: "data" },
    profor_parecer_conjur: { termos: [["PARECER", "CONJUR"], ["CONJUR"]], ignorar: ["DATA", "LINK"] },
    link_profor_parecer_conjur: { termos: [["LINK", "PARECER", "CONJUR"], ["LINK", "CONJUR"]] },
    data_profor_parecer_conjur: { termos: [["DATA", "PARECER", "CONJUR"], ["DATA", "CONJUR"]], tipo: "data" },
    profor_publicacao_gabsec: { termos: [["PUBLICACAO"], ["GABSEC"]], ignorar: ["DATA", "LINK"] },
    link_profor_publicacao_gabsec: { termos: [["LINK", "PUBLICACAO"], ["LINK", "GABSEC"]] },
    data_profor_publicacao_gabsec: { termos: [["DATA", "PUBLICACAO"], ["DATA", "GABSEC"]], tipo: "data" }
  });
}

function obterRegistrosIniciaisDaPlanilha() {
  if (!fs.existsSync(PLANILHA_ORCAMENTO)) return [];
  const workbook = XLSX.readFile(PLANILHA_ORCAMENTO, { cellDates: false });
  const sheet = workbook.Sheets[ABA_BASE];
  if (!sheet) return [];

  const rastreiosProcessosNormais = montarMapaRastreioProcessosNormais(workbook);
  const rastreiosProfor = montarMapaRastreioProfor(workbook);
  const linhas = obterLinhas(sheet);
  if (!linhas.length) return [];

  const headers = (linhas[0] || []).map(normalizarTexto);
  const colId = obterIndice(headers, ["ID"]);
  const colTipoRastreio = obterIndice(headers, ["TIPO", "RASTREIO"]);
  const colFrente = obterIndice(headers, ["FRENTE"]);
  const colDescricao = obterIndice(headers, [["ITENS"], ["ITEM"], ["DESCRI"], ["OBJETO"]]);
  const colNatureza = obterIndice(headers, ["NATUREZA"]);
  const colModalidade = obterIndice(headers, ["MODALIDADE"]);
  const colAbrangencia = obterIndice(headers, [["ABRANGENCIA"], ["UF"]]);
  const colQuantidade = obterIndice(headers, ["QUANTIDADE"]);
  const colUnidade = obterIndice(headers, ["UNIDADE"]);
  const colValorPrevisto = obterIndice(headers, ["VALOR", "TOTAL"]);
  const colValorUnitario = obterIndice(headers, ["VALOR", "UNITARIO"]);
  const colValorExecutado = obterIndice(headers, [["VALOR", "EXECUTADO"], ["EXECUTADO"], ["PAGO"]]);
  const colStatus = obterIndice(headers, ["STATUS"]);

  return linhas.slice(1).map((linha, index) => {
    const id = textoCelula(linha, colId, `ORC-${String(index + 1).padStart(3, "0")}`);
    const descricao = textoCelula(linha, colDescricao);
    const valorPrevisto = arredondarMoeda(converterNumero(linha[colValorPrevisto]));
    if (!descricao || normalizarTexto(descricao).includes("TOTAL") || valorPrevisto <= 0) return null;

    const tipoRastreio = textoCelula(linha, colTipoRastreio);
    const ehProfor = normalizarTexto(tipoRastreio).includes("PROFOR")
      || normalizarTexto(tipoRastreio).includes("CONVENIO")
      || normalizarTexto(descricao).includes("PROFOR");
    const dadosRastreio = ehProfor
      ? rastreiosProfor.get(id)
      : rastreiosProcessosNormais.get(id);
    const processoSei = dadosRastreio?.processo_sei || "";
    const status = normalizarStatusOrcamento(dadosRastreio?.status || textoCelula(linha, colStatus));

    return preencherColunas({
      id,
      categoria: textoCelula(linha, colFrente, "Não informado"),
      descricao,
      acao_orcamentaria: textoCelula(linha, colModalidade),
      plano_orcamentario: textoCelula(linha, colAbrangencia),
      natureza: textoCelula(linha, colNatureza),
      valor_previsto: valorPrevisto,
      valor_disponibilizado: 0,
      valor_empenhado: 0,
      valor_executado: arredondarMoeda(converterNumero(linha[colValorExecutado])),
      valor_estimado_pesquisa_preco: 0,
      processo_sei: processoSei,
      observacao: "",
      compoe_orcamento: true,
      classificacao_gerencial: classificarGerencialmenteItemOrcamento({ id, descricao }),
      ativo: true,
      tipo_rastreio: tipoRastreio,
      abrangencia: textoCelula(linha, colAbrangencia),
      quantidade: textoCelula(linha, colQuantidade),
      unidade: textoCelula(linha, colUnidade),
      valor_unitario: arredondarMoeda(converterNumero(linha[colValorUnitario])),
      ...(dadosRastreio || {}),
      ...sincronizarStatusEProcessoAutuado(status, processoSei ? 1 : 0)
    });
  }).filter(Boolean);
}

function preencherColunas(item) {
  return COLUNAS_ORCAMENTO.reduce((acc, coluna) => {
    if (coluna === "classificacao_gerencial") {
      acc[coluna] = normalizarClassificacaoGerencial(item[coluna]);
      return acc;
    }
    if (coluna === "tipo_processo") {
      acc[coluna] = item[coluna] || "PRINCIPAL";
      return acc;
    }
    if (coluna === "valor_alocado_origem") {
      acc[coluna] = Number(item[coluna]) || 0;
      return acc;
    }
    if (coluna === "ordem_exibicao") {
      acc[coluna] = item[coluna] ?? null;
      return acc;
    }
    if (["processo_autuado", "compoe_orcamento", "ativo", "pena_justa"].includes(coluna)) {
      acc[coluna] = item[coluna] !== undefined && item[coluna] !== null ? valorBooleano(item[coluna]) : false;
      return acc;
    }
    if (coluna.startsWith("data_")) {
      acc[coluna] = normalizarDataPostgres(item[coluna]);
      return acc;
    }
    acc[coluna] = item[coluna] ?? (coluna.startsWith("valor_") ? 0 : "");
    return acc;
  }, {});
}

function valorAtualVazio(valor) {
  if (valor === null || valor === undefined || valor === "") return true;
  return false;
}

function devePreencherBackfill(atual, novo, campo) {
  if (novo === null || novo === undefined || novo === "") return false;
  if (["valor_previsto", "valor_disponibilizado", "valor_empenhado", "valor_executado", "valor_unitario"].includes(campo)) {
    return (Number(atual) || 0) === 0 && Number(novo) > 0;
  }
  if (campo === "processo_autuado" || campo === "ativo" || campo === "compoe_orcamento") {
    return !valorBooleano(atual) && valorBooleano(novo);
  }
  return valorAtualVazio(atual);
}

async function executarBackfillOrcamento() {
  const registros = obterRegistrosIniciaisDaPlanilha();
  if (!registros.length) return;

  const selectAtualSql = "SELECT * FROM orcamento_2026 WHERE id = $1";
  const insertSql = `
    INSERT INTO orcamento_2026 (${COLUNAS_ORCAMENTO.join(", ")}, atualizado_em)
    VALUES (${COLUNAS_ORCAMENTO.map((_, i) => `$${i + 1}`).join(", ")}, $${COLUNAS_ORCAMENTO.length + 1})
    ON CONFLICT (id) DO NOTHING
  `;
  const updatedAt = new Date().toISOString();

  await withTransaction(async (client) => {
    for (const item of registros) {
      const { rows } = await client.query(selectAtualSql, [item.id]);
      const atual = rows[0];
      if (!atual) {
        const params = [...COLUNAS_ORCAMENTO.map((coluna) => item[coluna]), updatedAt];
        await client.query(insertSql, params);
        continue;
      }

      // Um campo apagado pela interface deve permanecer vazio nas próximas cargas.
      const { rows: historico } = await client.query(`
        SELECT DISTINCT campo FROM historico_alteracoes
        WHERE pagina = $1 AND registro = $2
      `, [PAGINA, item.id]);
      const camposEditados = new Set(historico.map(({ campo }) => ALIASES_CAMPOS_EDITAVEIS[campo] || campo));
      const updates = CAMPOS_BACKFILL_SE_NAO_PREENCHIDOS.filter((campo) => (
        !camposEditados.has(campo) && devePreencherBackfill(atual[campo], item[campo], campo)
      ));
      if (!updates.length) continue;

      const sql = `
        UPDATE orcamento_2026
        SET ${updates.map((campo, idx) => `${campo} = $${idx + 1}`).join(", ")}, atualizado_em = $${updates.length + 1}
        WHERE id = $${updates.length + 2}
      `;
      const params = [...updates.map((campo) => item[campo]), updatedAt, item.id];
      await client.query(sql, params);
    }
  });
}

async function executarBackfillAutuacaoPorStatus() {
  const { rows: linhas } = await query(`
    SELECT id, status, processo_autuado
    FROM orcamento_2026
    WHERE ativo = true
  `);
  if (!linhas.length) return;

  const updateSql = `
    UPDATE orcamento_2026
    SET processo_autuado = true, atualizado_em = $1
    WHERE id = $2
  `;
  const updatedAt = new Date().toISOString();

  await withTransaction(async (client) => {
    for (const linha of linhas) {
      if (statusIndicaProcessoAutuado(linha.status) && !valorBooleano(linha.processo_autuado)) {
        await client.query(updateSql, [updatedAt, linha.id]);
      }
    }
  });
}

async function executarBackfillClassificacaoGerencial() {
  const { rows: linhas } = await query("SELECT id, classificacao_gerencial FROM orcamento_2026");
  if (!linhas.length) return;

  const updateSql = `
    UPDATE orcamento_2026
    SET classificacao_gerencial = $1, atualizado_em = $2
    WHERE id = $3
  `;
  const updatedAt = new Date().toISOString();

  await withTransaction(async (client) => {
    for (const linha of linhas) {
      const classificacaoAtual = normalizarClassificacaoGerencial(linha.classificacao_gerencial);
      const classificacaoAutomatica = classificarGerencialmenteItemOrcamento({ id: linha.id });
      const deveAtualizar = !linha.classificacao_gerencial || classificacaoAtual === "NAO_APARELHAMENTO";

      if (deveAtualizar && classificacaoAutomatica === "APARELHAMENTO") {
        await client.query(updateSql, [classificacaoAutomatica, updatedAt, linha.id]);
      }
    }
  });
}

async function executarAjustesOperacionaisOrcamento2026() {
  const updatedAt = new Date().toISOString();

  await withTransaction(async (client) => {
    async function camposEditadosPorRegistro(registroId) {
      const { rows: historicoRows } = await client.query(`
        SELECT DISTINCT campo FROM historico_alteracoes
        WHERE pagina = $1 AND registro = $2
      `, [PAGINA, registroId]);
      return new Set(historicoRows.map(({ campo }) => ALIASES_CAMPOS_EDITAVEIS[campo] || campo));
    }

    async function aplicarAjusteSeNaoEditado(registroId, ajustes) {
      const editados = await camposEditadosPorRegistro(registroId);
      const aplicaveis = ajustes.filter(({ campo }) => !editados.has(campo));
      if (!aplicaveis.length) return;

      const params = aplicaveis.map(({ valor }) => valor);
      params.push(updatedAt);
      const idxAtualizado = params.length;
      const setSql = aplicaveis.map(({ campo }, idx) => `${campo} = $${idx + 1}`).join(", ");
      const condicoesSql = aplicaveis.map(({ campo }, idx) => `${campo} IS DISTINCT FROM $${idx + 1}`).join(" OR ");
      params.push(registroId);
      const idxId = params.length;
      await client.query(`
        UPDATE orcamento_2026
        SET ${setSql},
            atualizado_em = $${idxAtualizado}
        WHERE id = $${idxId}
          AND (${condicoesSql})
      `, params);
    }

    await aplicarAjusteSeNaoEditado(ITEM_MODELO_LOCAL_IA_ID, [
      { campo: "valor_previsto", valor: VALOR_ORIGINAL_MODELO_LOCAL_IA },
      { campo: "valor_unitario", valor: VALOR_UNITARIO_MODELO_LOCAL_IA },
      { campo: "valor_estimado_pesquisa_preco", valor: VALOR_ESTIMADO_MODELO_LOCAL_IA },
    ]);

    await aplicarAjusteSeNaoEditado("APON-003", [
      { campo: "valor_previsto", valor: 150000 },
      { campo: "valor_estimado_pesquisa_preco", valor: 73100 },
    ]);

    await aplicarAjusteSeNaoEditado("APON-002", [
      { campo: "descricao", valor: "Aquisição de Scanners/Impressoras" },
      { campo: "valor_previsto", valor: 130000 },
      { campo: "valor_estimado_pesquisa_preco", valor: 72000 },
    ]);

    if (!(await camposEditadosPorRegistro("APON-003")).has("alocacao_saldo")) {
      await client.query(`
        UPDATE orcamento_2026_movimentacoes
        SET valor = 76900
        WHERE origem_id = 'APON-003' AND destino_id = 'APON-005' AND ativo = true AND valor IS DISTINCT FROM 76900
      `);
    }

    if (!(await camposEditadosPorRegistro("APON-002")).has("alocacao_saldo")) {
      await client.query(`
        UPDATE orcamento_2026_movimentacoes
        SET valor = 58000
        WHERE origem_id = 'APON-002' AND destino_id = 'APON-005' AND ativo = true AND valor IS DISTINCT FROM 58000
      `);
    }

    await client.query(`
      UPDATE orcamento_2026
      SET ativo = false,
          compoe_orcamento = false,
          atualizado_em = $1
      WHERE ativo = true
        AND (
          id = $2
          OR (
            LOWER(TRIM(categoria)) = LOWER($3)
            AND LOWER(TRIM(descricao)) IN ('diárias', 'diarias')
          )
        )
    `, [updatedAt, PROCESSO_DIARIAS_ID, FRENTE_PESSOAL]);

    await client.query(`
      DELETE FROM orcamento_2026_frentes
      WHERE LOWER(TRIM(frente)) = LOWER($1)
    `, [FRENTE_PESSOAL]);

    await client.query(`
      UPDATE orcamento_2026
      SET categoria = $1,
          acao_orcamentaria = 'Capacitação',
          plano_orcamentario = 'Nacional',
          compoe_orcamento = true,
          processo_pai_id = '',
          tipo_processo = 'PRINCIPAL',
          origem_recurso_id = '',
          valor_alocado_origem = 0,
          atualizado_em = $2
      WHERE id = $3
        AND (
          categoria IS DISTINCT FROM $1
          OR acao_orcamentaria IS DISTINCT FROM 'Capacitação'
          OR plano_orcamentario IS DISTINCT FROM 'Nacional'
          OR compoe_orcamento IS DISTINCT FROM true
          OR COALESCE(processo_pai_id, '') <> ''
          OR COALESCE(tipo_processo, '') <> 'PRINCIPAL'
          OR COALESCE(origem_recurso_id, '') <> ''
          OR COALESCE(valor_alocado_origem, 0) <> 0
        )
    `, [FRENTE_CAPACITACAO, updatedAt, PROCESSO_CONGRESSO_OUVIDORES_ID]);

    await client.query(`
      UPDATE orcamento_2026
      SET ativo = false,
          compoe_orcamento = false,
          atualizado_em = $1
      WHERE ativo = true
        AND (
          id = $2
          OR (
            LOWER(TRIM(categoria)) = LOWER($3)
            AND LOWER(TRIM(descricao)) = 'inscrições em cursos para servidores da onasp'
          )
        )
    `, [updatedAt, PROCESSO_INSCRICOES_CURSOS_ID, FRENTE_CURSOS_ONASP]);

    await client.query(`
      INSERT INTO orcamento_2026_frentes (frente, valor_disponivel, atualizado_em)
      VALUES ($1, $2, $3)
      ON CONFLICT (frente) DO UPDATE
      SET valor_disponivel = GREATEST(orcamento_2026_frentes.valor_disponivel, EXCLUDED.valor_disponivel),
          atualizado_em = EXCLUDED.atualizado_em
      WHERE orcamento_2026_frentes.valor_disponivel < EXCLUDED.valor_disponivel
    `, [FRENTE_CAPACITACAO, VALOR_DISPONIVEL_CAPACITACAO_COM_CONGRESSO, updatedAt]);

    await client.query(`
      DELETE FROM orcamento_2026_frentes
      WHERE LOWER(TRIM(frente)) = LOWER($1)
    `, [FRENTE_CURSOS_ONASP]);
  });
}

async function garantirColunasOrcamento2026Postgres() {
  await query("ALTER TABLE orcamento_2026 ADD COLUMN IF NOT EXISTS pena_justa boolean DEFAULT false");
  await query(`
    CREATE TABLE IF NOT EXISTS orcamento_2026_frentes (
      frente text PRIMARY KEY,
      valor_disponivel numeric(15,2) NOT NULL DEFAULT 0,
      atualizado_em timestamptz
    )
  `);
}

async function converterVinculadosAutonomos() {
  const { rows: vinculadosTodos } = await query(
    `SELECT * FROM orcamento_2026 WHERE tipo_processo = $1 AND ativo = true`,
    ["VINCULADO"]
  );
  const vinculados = vinculadosTodos.filter((registro) => String(registro.tipo_processo || "").toUpperCase() === "VINCULADO");
  if (!vinculados.length) return;
  const atualizadoEm = new Date().toISOString();
  await withTransaction(async (client) => {
    for (const atual of vinculados) {
      await client.query(`
        UPDATE orcamento_2026
        SET tipo_processo = 'PRINCIPAL',
            processo_pai_id = '',
            origem_recurso_id = '',
            ordem_exibicao = NULL,
            valor_alocado_origem = 0,
            compoe_orcamento = true,
            atualizado_em = $1
        WHERE id = $2
      `, [atualizadoEm, atual.id]);
      await registrarHistoricoPostgres(client, {
        pagina: PAGINA,
        registro: atual.id,
        campo: "tipo_processo",
        valorAnterior: atual.tipo_processo || "VINCULADO",
        valorNovo: "PRINCIPAL",
      });
    }
  });
}

async function inicializarOrcamento2026() {
  await garantirColunasOrcamento2026Postgres();
  await executarBackfillOrcamento();
  await executarBackfillAutuacaoPorStatus();
  await executarBackfillClassificacaoGerencial();
  await executarAjustesOperacionaisOrcamento2026();
  await converterVinculadosAutonomos();
}

function linhaParaItem(linha) {
  const valorPrevisto = Number(linha.valor_previsto) || 0;
  const valorEstimadoPesquisaPreco = Number(linha.valor_estimado_pesquisa_preco) || 0;
  const compoeOrcamento = valorBooleano(linha.compoe_orcamento);
  const statusNormalizado = normalizarStatusOrcamento(linha.status);
  const processoAutuado = valorBooleano(linha.processo_autuado) || statusIndicaProcessoAutuado(statusNormalizado);
  const penaJusta = valorBooleano(linha.pena_justa);
  const classificacaoGerencial = normalizarClassificacaoGerencial(
    linha.classificacao_gerencial || classificarGerencialmenteItemOrcamento(linha)
  );
  const deveConsiderarEmExecucao = compoeOrcamento
    && processoAutuado
    && !statusNormalizado.includes("CANCELADO")
    && !statusNormalizado.includes("SUSPENSO")
    && !statusNormalizado.includes("EXECUTADO");
  const valorEmExecucaoConsiderado = deveConsiderarEmExecucao ? valorEstimadoPesquisaPreco : 0;
  const saldoAparelhamento = classificacaoGerencial === "APARELHAMENTO"
    ? Math.max(0, arredondarMoeda(valorPrevisto - valorEmExecucaoConsiderado))
    : 0;
  const item = {
    id: linha.id,
    categoria: linha.categoria || "",
    frente: linha.categoria || "",
    descricao: linha.descricao || "",
    acaoOrcamentaria: linha.acao_orcamentaria || "",
    modalidade: linha.acao_orcamentaria || "-",
    planoOrcamentario: linha.plano_orcamentario || "",
    abrangencia: linha.abrangencia || linha.plano_orcamentario || "-",
    natureza: linha.natureza || "",
    quantidade: linha.quantidade || "",
    unidade: linha.unidade || "",
    valorPrevisto,
    valorTotal: valorPrevisto,
    valorUnitario: Number(linha.valor_unitario) || valorPrevisto,
    valorDisponibilizado: Number(linha.valor_disponibilizado) || 0,
    valorEmpenhado: Number(linha.valor_empenhado ?? linha.valor_disponibilizado) || 0,
    valorExecutado: Number(linha.valor_executado) || 0,
    valorEstimadoPesquisaPreco,
    processoAutuado,
    processoAutuadoNumero: processoAutuado ? 1 : 0,
    penaJusta,
    penaJustaNumero: penaJusta ? 1 : 0,
    processoSei: linha.processo_sei || "",
    status: normalizarStatusOrcamento(linha.status || "PLANEJADO"),
    setorAtual: linha.setor_atual || "",
    responsavelAtual: linha.responsavel_atual || "",
    dataEntradaSetor: linha.data_entrada_setor || "",
    pendenciaAtual: linha.pendencia_atual || "",
    observacao: linha.observacao || "",
    compoeOrcamento,
    compoeOrcamentoNumero: compoeOrcamento ? 1 : 0,
    classificacaoGerencial,
    ehAparelhamento: classificacaoGerencial === "APARELHAMENTO",
    ativo: valorBooleano(linha.ativo),
    valorEmExecucaoConsiderado,
    saldoAparelhamento,
    atualizadoEm: linha.atualizado_em || ""
  };

  Object.entries(MAPA_CAMEL).forEach(([coluna, propriedade]) => {
    if (item[propriedade] === undefined) item[propriedade] = linha[coluna] ?? "";
  });

  item.processoPaiId = linha.processo_pai_id || "";
  item.tipoProcesso = linha.tipo_processo || "PRINCIPAL";
  item.origemRecursoId = linha.origem_recurso_id || "";
  item.ordemExibicao = linha.ordem_exibicao === "" || linha.ordem_exibicao === null || linha.ordem_exibicao === undefined
    ? null
    : Number(linha.ordem_exibicao);
  item.valorAlocadoOrigem = Number(linha.valor_alocado_origem) || 0;

  return item;
}

function agruparResumo(itens, chave, campoValor = "valorPrevisto") {
  const mapa = new Map();
  itens.forEach((item) => {
    const nome = item[chave] || "Não informado";
    const atual = mapa.get(nome) || { nome, itens: 0, total: 0 };
    atual.itens += 1;
    atual.total = arredondarMoeda(atual.total + (Number(item[campoValor]) || 0));
    mapa.set(nome, atual);
  });
  return Array.from(mapa.values()).sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, "pt-BR"));
}

function montarResumoFrentes(itensOficiais, frentesPersistidas = []) {
  const valoresPorFrente = new Map(
    (Array.isArray(frentesPersistidas) ? frentesPersistidas : []).map((frente) => [
      normalizarTexto(frente.frente),
      {
        frente: frente.frente || "Não informado",
        valorDisponivel: Number(frente.valor_disponivel ?? frente.valorDisponivel) || 0,
        atualizadoEm: frente.atualizado_em ?? frente.atualizadoEm ?? ""
      }
    ])
  );
  const mapa = new Map();

  itensOficiais.forEach((item) => {
    const nome = item.frente || "Não informado";
    const chave = normalizarTexto(nome);
    const atual = mapa.get(chave) || {
      nome,
      frente: nome,
      itens: 0,
      valorPrevistoProcessos: 0,
      valorEmExecucao: 0,
      valorEmpenhado: 0,
      valorExecutado: 0
    };

    atual.itens += 1;
    atual.valorPrevistoProcessos = arredondarMoeda(atual.valorPrevistoProcessos + (Number(item.valorPrevisto) || 0));
    atual.valorEmExecucao = arredondarMoeda(atual.valorEmExecucao + (Number(item.valorEmExecucaoConsiderado) || 0));
    atual.valorEmpenhado = arredondarMoeda(atual.valorEmpenhado + (Number(item.valorEmpenhado) || 0));
    atual.valorExecutado = arredondarMoeda(atual.valorExecutado + (Number(item.valorExecutado) || 0));
    mapa.set(chave, atual);
  });

  valoresPorFrente.forEach((valorFrente, chave) => {
    if (!mapa.has(chave)) {
      mapa.set(chave, {
        nome: valorFrente.frente,
        frente: valorFrente.frente,
        itens: 0,
        valorPrevistoProcessos: 0,
        valorEmExecucao: 0,
        valorEmpenhado: 0,
        valorExecutado: 0
      });
    }
  });

  return Array.from(mapa.entries()).map(([chave, resumo]) => {
    const valorPersistido = valoresPorFrente.get(chave);
    const valorDisponivel = valorPersistido
      ? arredondarMoeda(valorPersistido.valorDisponivel)
      : arredondarMoeda(resumo.valorPrevistoProcessos);
    return {
      ...resumo,
      valorDisponivel,
      total: valorDisponivel,
      saldoDisponivel: arredondarMoeda(valorDisponivel - resumo.valorPrevistoProcessos),
      atualizadoEm: valorPersistido?.atualizadoEm || ""
    };
  }).sort((a, b) => b.valorDisponivel - a.valorDisponivel || a.nome.localeCompare(b.nome, "pt-BR"));
}

function montarResumo(itensOficiais, resumoFrentes = []) {
  const totalOrcamento = arredondarMoeda(
    (Array.isArray(resumoFrentes) && resumoFrentes.length)
      ? resumoFrentes.reduce((total, frente) => total + (Number(frente.valorDisponivel) || 0), 0)
      : itensOficiais.reduce((total, item) => total + item.valorPrevisto, 0)
  );
  const valorEmExecucao = arredondarMoeda(itensOficiais.reduce((total, item) => total + item.valorEmExecucaoConsiderado, 0));
  const valorEmpenhado = arredondarMoeda(itensOficiais.reduce((total, item) => total + item.valorEmpenhado, 0));
  const valorExecutado = arredondarMoeda(itensOficiais.reduce((total, item) => total + item.valorExecutado, 0));
  const saldoPlanejado = arredondarMoeda(totalOrcamento - valorEmExecucao - valorExecutado);
  const processosAutuados = itensOficiais.filter((item) => item.processoAutuado).length;

  return {
    totalGeral: totalOrcamento,
    totalOrcamento,
    totalItens: itensOficiais.length,
    totalEmpenhado: valorEmpenhado,
    valorEmpenhado,
    totalEmExecucao: valorEmExecucao,
    valorEmExecucao,
    totalExecutado: valorExecutado,
    valorExecutado,
    saldoPlanejado,
    percentualEmExecucao: totalOrcamento > 0 ? (valorEmExecucao / totalOrcamento) * 100 : 0,
    processosAutuados,
    porStatus: agruparResumo(itensOficiais, "status"),
    porNatureza: agruparResumo(itensOficiais, "natureza"),
    porModalidade: agruparResumo(itensOficiais, "modalidade"),
    porFrente: Array.isArray(resumoFrentes) && resumoFrentes.length
      ? resumoFrentes.map((frente) => ({
        nome: frente.nome,
        itens: frente.itens,
        total: frente.valorDisponivel,
        valorPrevistoProcessos: frente.valorPrevistoProcessos,
        valorEmExecucao: frente.valorEmExecucao,
        saldoDisponivel: frente.saldoDisponivel
      }))
      : agruparResumo(itensOficiais, "frente")
  };
}

function calcularResumoAparelhamento(itens) {
  const itensAparelhamento = itens.filter((item) => (
    item.ativo
    && item.compoeOrcamento
    && item.classificacaoGerencial === "APARELHAMENTO"
  ));

  const previstoAparelhamento = arredondarMoeda(
    itensAparelhamento.reduce((total, item) => total + (Number(item.valorPrevisto) || 0), 0)
  );
  const emExecucaoAparelhamento = arredondarMoeda(
    itensAparelhamento.reduce((total, item) => total + (Number(item.valorEmExecucaoConsiderado) || 0), 0)
  );
  const saldoAparelhamento = arredondarMoeda(previstoAparelhamento - emExecucaoAparelhamento);
  const pendentesPesquisaPreco = itensAparelhamento.filter((item) => {
    const status = normalizarTexto(item.status);
    return Boolean(item.processoAutuado)
      && (Number(item.valorEstimadoPesquisaPreco) || 0) <= 0
      && !status.includes("CANCELADO")
      && !status.includes("SUSPENSO");
  });

  return {
    previstoAparelhamento,
    emExecucaoAparelhamento,
    saldoAparelhamento,
    quantidadeItensAparelhamento: itensAparelhamento.length,
    quantidadePendentesPesquisaPreco: pendentesPesquisaPreco.length,
    itensPendentesPesquisaPreco: pendentesPesquisaPreco.map((item) => ({
      id: item.id,
      descricao: item.descricao,
      processoSei: item.processoSei || ""
    }))
  };
}

function valoresUnicos(itens, chave) {
  return Array.from(new Set(itens.map((item) => item[chave]).filter(Boolean))).sort((a, b) => a.localeCompare(b, "pt-BR"));
}

async function listarOrcamento2026() {
  await inicializarOrcamento2026();
  const { rows: linhas } = await query(`
    SELECT *
    FROM orcamento_2026
    WHERE ativo = true
    ORDER BY compoe_orcamento DESC, categoria, descricao
  `);
  const itens = linhas.map(linhaParaItem);

  const itensOficiais = itens.filter((item) => item.compoeOrcamento);
  const outrosProcessos = itens.filter((item) => !item.compoeOrcamento);
  const { rows: frentesPersistidas } = await query(`
    SELECT frente, valor_disponivel, atualizado_em
    FROM orcamento_2026_frentes
  `);
  const resumoFrentes = montarResumoFrentes(itensOficiais, frentesPersistidas);

  return {
    arquivo: "Dados consolidados ONASP",
    disponivel: true,
    aba: "orcamento_2026",
    itens: itensOficiais,
    itensOficiais,
    outrosProcessos,
    statusPermitidos: STATUS_ORCAMENTO,
    resumo: montarResumo(itensOficiais, resumoFrentes),
    resumoFrentes,
    resumoAparelhamento: calcularResumoAparelhamento(itensOficiais),
    movimentacoes: await listarMovimentacoesOrcamento2026(),
    filtros: {
      frentes: valoresUnicos(itensOficiais, "frente"),
      status: valoresUnicos(itensOficiais, "status"),
      naturezas: valoresUnicos(itensOficiais, "natureza"),
      modalidades: valoresUnicos(itensOficiais, "modalidade")
    }
  };
}

async function salvarValorFrenteOrcamento2026(payload = {}) {
  const senha = payload.password ?? payload.senha;
  if (!validarSenhaEdicao(senha)) {
    return { success: false, message: "Senha inválida. Alterações não foram salvas." };
  }

  const frente = limparTexto(payload.frente);
  if (!frente) {
    return { success: false, message: "Frente é obrigatória." };
  }

  const valorBruto = converterNumeroEstrito(payload.valorDisponivel ?? payload.valor_disponivel);
  if (!Number.isFinite(valorBruto) || valorBruto < 0) {
    return { success: false, message: "Valor disponível da frente deve ser um número maior ou igual a zero." };
  }

  await inicializarOrcamento2026();
  const valorDisponivel = arredondarMoeda(valorBruto);
  const atualizadoEm = new Date().toISOString();
  const { rows: atuais } = await query(
    "SELECT valor_disponivel FROM orcamento_2026_frentes WHERE frente = $1",
    [frente]
  );
  const valorAnterior = atuais[0]?.valor_disponivel ?? "";

  await withTransaction(async (client) => {
    await client.query(`
      INSERT INTO orcamento_2026_frentes (frente, valor_disponivel, atualizado_em)
      VALUES ($1, $2, $3)
      ON CONFLICT (frente)
      DO UPDATE SET valor_disponivel = EXCLUDED.valor_disponivel,
                    atualizado_em = EXCLUDED.atualizado_em
    `, [frente, valorDisponivel, atualizadoEm]);

    await registrarHistoricoPostgres(client, {
      pagina: PAGINA,
      registro: `frente:${frente}`,
      campo: "valor_disponivel_frente",
      valorAnterior,
      valorNovo: valorDisponivel
    });
  });

  await registrarLogOrcamentoSeguro(
    "orcamento_2026_frente_valor_disponivel",
    "Orçamento 2026: valor disponível da frente atualizado",
    {
      frente,
      valorDisponivel,
      totalAlteracoes: 1,
      camposAlterados: ["valor_disponivel_frente"],
      origem: "interface",
    }
  );

  return {
    success: true,
    message: "Valor da frente atualizado com sucesso.",
    frente,
    valorDisponivel,
    updatedAt: atualizadoEm,
    backupPath: null
  };
}

async function criarProcessoVinculadoOrcamento2026(payload = {}) {
  const senha = payload.password ?? payload.senha;
  if (!validarSenhaEdicao(senha)) {
    return { success: false, message: "Senha inválida. Alterações não foram salvas." };
  }

  const processoPaiId = limparTexto(payload.processoPaiId ?? payload.processo_pai_id);
  if (!processoPaiId) {
    return { success: false, message: "processoPaiId é obrigatório." };
  }

  const descricao = limparTexto(payload.descricao);
  if (!descricao) {
    return { success: false, message: "Descrição é obrigatória." };
  }

  const valorAlocadoBruto = converterNumeroEstrito(payload.valorAlocado ?? payload.valor_alocado);
  if (!Number.isFinite(valorAlocadoBruto) || valorAlocadoBruto <= 0) {
    return { success: false, message: "valorAlocado deve ser um número maior que zero." };
  }
  const valorAlocado = arredondarMoeda(valorAlocadoBruto);

  const validacaoStatus = normalizarStatusParaCriacao(payload.status);
  if (validacaoStatus.informado && !validacaoStatus.valido) {
    return { success: false, message: "Status inválido." };
  }

  const validacaoTipoRastreio = normalizarTipoRastreioParaCriacao(payload.tipoRastreio ?? payload.tipo_rastreio);
  if (validacaoTipoRastreio.informado && !validacaoTipoRastreio.valido) {
    return { success: false, message: "tipoRastreio inválido." };
  }

  await inicializarOrcamento2026();
  const { rows: registros } = await query("SELECT * FROM orcamento_2026");
  const processoPaiIdComparavel = processoPaiId.toUpperCase();
  const processoPai = registros.find((registro) => String(registro.id || "").trim().toUpperCase() === processoPaiIdComparavel);

  if (!processoPai) {
    return { success: false, message: "Processo pai não localizado." };
  }

  if (!valorBooleano(processoPai.ativo)) {
    return { success: false, message: "Processo pai está inativo." };
  }

  if (normalizarTexto(processoPai.tipo_processo || "PRINCIPAL") === "VINCULADO") {
    return { success: false, message: "Processo pai já é vinculado. Use um processo principal." };
  }

  const saldoBasicoDisponivel = calcularSaldoBasicoParaVinculo(processoPai, registros);
  if (valorAlocado > saldoBasicoDisponivel) {
    return {
      success: false,
      message: "Valor alocado excede o saldo básico disponível do processo pai."
    };
  }

  const idFilho = gerarIdProcessoVinculado(processoPai.id, registros);
  if (!idFilho) {
    return { success: false, message: "Não foi possível gerar um ID válido para o processo vinculado." };
  }
  if (registros.some((registro) => String(registro.id || "").trim().toUpperCase() === idFilho.toUpperCase())) {
    return { success: false, message: "ID de processo vinculado já existe." };
  }

  const processoSei = obterTextoOpcional(payload, "processoSei", "processo_sei");
  const linkProcessoSei = obterTextoOpcional(payload, "linkProcessoSei", "link_processo_sei");
  const dataProcessoSei = obterTextoOpcional(payload, "dataProcessoSei", "data_processo_sei");
  const observacao = obterTextoOpcional(payload, "observacao");
  const setorAtual = obterTextoOpcional(payload, "setorAtual", "setor_atual");
  const responsavelAtual = obterTextoOpcional(payload, "responsavelAtual", "responsavel_atual");
  const dataEntradaSetor = obterTextoOpcional(payload, "dataEntradaSetor", "data_entrada_setor");
  const pendenciaAtual = obterTextoOpcional(payload, "pendenciaAtual", "pendencia_atual");

  const filhosAtivos = registros.filter((registro) => (
    String(registro?.processo_pai_id || "").trim().toUpperCase() === String(processoPai.id || "").trim().toUpperCase()
    && valorBooleano(registro?.ativo)
  ));
  const ordemExibicao = filhosAtivos.reduce((maximo, registro) => {
    const ordem = Number(registro?.ordem_exibicao);
    return Number.isFinite(ordem) && ordem > maximo ? ordem : maximo;
  }, 0) + 1;
  const agora = new Date().toISOString();

  const sincronizado = sincronizarStatusEProcessoAutuado(validacaoStatus.status, processoSei ? 1 : 0);

  const item = preencherColunas({
    id: idFilho,
    categoria: limparTexto(processoPai.categoria),
    descricao,
    acao_orcamentaria: obterTextoOpcional(payload, "acaoOrcamentaria", "acao_orcamentaria") || limparTexto(processoPai.acao_orcamentaria),
    plano_orcamentario: obterTextoOpcional(payload, "planoOrcamentario", "plano_orcamentario") || limparTexto(processoPai.plano_orcamentario),
    natureza: obterTextoOpcional(payload, "natureza") || limparTexto(processoPai.natureza),
    valor_previsto: valorAlocado,
    valor_disponibilizado: 0,
    valor_empenhado: 0,
    valor_executado: 0,
    valor_estimado_pesquisa_preco: 0,
    processo_autuado: sincronizado.processo_autuado,
    processo_sei: processoSei,
    status: sincronizado.status,
    setor_atual: setorAtual,
    responsavel_atual: responsavelAtual,
    data_entrada_setor: dataEntradaSetor,
    pendencia_atual: pendenciaAtual,
    observacao,
    compoe_orcamento: false,
    classificacao_gerencial: normalizarClassificacaoGerencial(processoPai.classificacao_gerencial),
    ativo: true,
    tipo_rastreio: validacaoTipoRastreio.tipoRastreio,
    processo_pai_id: processoPai.id,
    tipo_processo: "VINCULADO",
    origem_recurso_id: processoPai.id,
    ordem_exibicao: ordemExibicao,
    valor_alocado_origem: valorAlocado,
    link_processo_sei: linkProcessoSei,
    data_processo_sei: dataProcessoSei
  });

  const insertNovoSql = `
    INSERT INTO orcamento_2026 (${COLUNAS_ORCAMENTO.join(", ")}, atualizado_em)
    VALUES (${COLUNAS_ORCAMENTO.map((_, i) => `$${i + 1}`).join(", ")}, $${COLUNAS_ORCAMENTO.length + 1})
  `;

  await withTransaction(async (client) => {
    const params = [...COLUNAS_ORCAMENTO.map((coluna) => item[coluna]), agora];
    await client.query(insertNovoSql, params);
    await registrarHistoricoPostgres(client, {
      pagina: PAGINA,
      registro: item.id,
      campo: "processo_vinculado",
      valorAnterior: "",
      valorNovo: `pai=${processoPai.id}; valor=${valorAlocado.toFixed(2)}`
    });
  });

  await registrarLogOrcamentoSeguro(
    "orcamento_2026_criacao_processo_vinculado",
    "Orçamento 2026: processo vinculado criado",
    {
      processoPaiId: processoPai.id,
      idFilho: item.id,
      valor: valorAlocado,
      totalAlteracoes: 1,
      camposAlterados: ["processo_vinculado"],
      origem: "interface",
    }
  );

  return {
    success: true,
    message: "Processo vinculado criado com sucesso.",
    updatedAt: agora,
    backupPath: null,
    item
  };
}

function valorParaBanco(campo, valor) {
  if (ehCampoMonetarioOrcamento(campo)) {
    return normalizarNumeroNaoNegativoOrcamento(valor, campo);
  }
  if (campo === "processo_autuado" || campo === "ativo" || campo === "compoe_orcamento" || campo === "pena_justa") {
    return valorBooleano(valor);
  }
  if (campo === "status") {
    const validacao = normalizarStatusParaCriacao(valor);
    if (validacao.informado && !validacao.valido) {
      throw new Error(`Status inválido: ${valor}`);
    }
    return validacao.status;
  }
  if (campo === "classificacao_gerencial") return normalizarClassificacaoGerencial(valor);
  if (campo.startsWith("data_")) return normalizarDataPostgres(valor);
  return String(valor ?? "").trim();
}

function ehCampoMonetarioOrcamento(campo) {
  return CAMPOS_MONETARIOS_ORCAMENTO.has(campo);
}

function normalizarNumeroNaoNegativoOrcamento(valor, campo) {
  if (valor === null || valor === undefined || String(valor).trim() === "") {
    return 0;
  }

  const numero = converterNumeroEstrito(valor);
  if (!Number.isFinite(numero)) {
    throw new Error(`Valor inválido para ${campo}.`);
  }
  if (numero < 0) {
    throw new Error(`Valor negativo não permitido para ${campo}.`);
  }
  return arredondarMoeda(numero);
}

function obterValorAtual(row, campo) {
  if (!row) return "";
  return row[campo] === null || row[campo] === undefined ? "" : row[campo];
}

function normalizarProcessoSeiParaComparacao(valor) {
  return String(valor ?? "").replace(/\D/g, "");
}

async function replicarAcompanhamentoGerencialPorProcesso(client, alteracoesPorItem, idsInativos = []) {
  if (!(alteracoesPorItem instanceof Map) || !alteracoesPorItem.size) return;

  const idsInativosSet = new Set((idsInativos || []).map((id) => String(id)));
  const { rows: itensAtivos } = await client.query("SELECT id, processo_sei FROM orcamento_2026 WHERE ativo = true");
  const itensPorId = new Map(itensAtivos.map((item) => [String(item.id), item]));
  const idsPorProcesso = new Map();

  itensAtivos.forEach((item) => {
    const id = String(item.id);
    if (idsInativosSet.has(id)) return;
    const processoSei = normalizarProcessoSeiParaComparacao(item.processo_sei);
    if (!processoSei) return;
    if (!idsPorProcesso.has(processoSei)) idsPorProcesso.set(processoSei, []);
    idsPorProcesso.get(processoSei).push(id);
  });

  Array.from(alteracoesPorItem.entries()).forEach(([id, camposAlterados]) => {
    const itemAtual = itensPorId.get(String(id));
    if (!itemAtual || idsInativosSet.has(String(id))) return;

    const acompanhamento = Object.fromEntries(
      Object.entries(camposAlterados).filter(([campo]) => CAMPOS_REPLICAVEIS_POR_PROCESSO.has(campo))
    );
    if (!Object.keys(acompanhamento).length) return;

    const processoSei = normalizarProcessoSeiParaComparacao(camposAlterados.processo_sei ?? itemAtual.processo_sei);
    if (!processoSei) return;

    (idsPorProcesso.get(processoSei) || []).forEach((idRelacionado) => {
      if (idRelacionado === String(id)) return;
      if (!alteracoesPorItem.has(idRelacionado)) alteracoesPorItem.set(idRelacionado, {});
      const camposDestino = alteracoesPorItem.get(idRelacionado);
      Object.entries(acompanhamento).forEach(([campo, valor]) => {
        if (!Object.prototype.hasOwnProperty.call(camposDestino, campo)) {
          camposDestino[campo] = valor;
        }
      });
    });
  });
}

function validarAlteracoes(changes) {
  if (!changes || typeof changes !== "object" || Array.isArray(changes)) return [];
  return Object.entries(changes).flatMap(([id, campos]) => {
    const idNormalizado = limparTexto(id);
    if (!idNormalizado || !campos || typeof campos !== "object" || Array.isArray(campos)) {
      throw new Error("Registro de alteração inválido.");
    }
    return Object.entries(campos).map(([campo, valor]) => {
      const campoNormalizado = ALIASES_CAMPOS_EDITAVEIS[campo] || campo;
      if (!CAMPOS_EDITAVEIS.has(campoNormalizado)) throw new Error(`Campo não permitido: ${campo}`);
      return { id: idNormalizado, campo: campoNormalizado, valor: valorParaBanco(campoNormalizado, valor) };
    });
  });
}

function validarNovos(novos) {
  if (!Array.isArray(novos)) return [];
  return novos.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error("Novo item inválido.");
    }
    Object.keys(item).forEach((campo) => {
      if (!CAMPOS_NOVOS_PERMITIDOS.has(campo)) {
        throw new Error(`Campo não permitido em novo item: ${campo}`);
      }
    });

    const id = limparTexto(item.id) || `OUT-${Date.now()}-${index + 1}`;
    const descricao = limparTexto(item.descricao);
    if (!descricao) {
      throw new Error("Descrição é obrigatória para novo item.");
    }

    const processoAutuadoInformado = valorParaBanco("processo_autuado", item.processo_autuado ?? item.processoAutuado);
    const status = valorParaBanco("status", item.status || "PLANEJADO");
    const sincronizado = sincronizarStatusEProcessoAutuado(status, processoAutuadoInformado);
    const brutoPrevisto = item.valor_previsto ?? item.valorPrevisto;
    if (brutoPrevisto === undefined || brutoPrevisto === null || String(brutoPrevisto).trim() === "") {
      throw new Error("Valor previsto é obrigatório para novo processo.");
    }
    const valorPrevisto = valorParaBanco("valor_previsto", brutoPrevisto);
    if (!(Number(valorPrevisto) > 0)) {
      throw new Error("Valor previsto deve ser maior que zero.");
    }
    return preencherColunas({
      id,
      categoria: limparTexto(item.categoria) || "Outros processos de interesse da Ouvidoria",
      descricao,
      natureza: limparTexto(item.natureza),
      valor_previsto: valorPrevisto,
      valor_estimado_pesquisa_preco: valorParaBanco(
        "valor_estimado_pesquisa_preco",
        item.valor_estimado_pesquisa_preco ?? item.valorEstimadoPesquisaPreco
      ),
      processo_autuado: sincronizado.processo_autuado,
      pena_justa: valorParaBanco("pena_justa", item.pena_justa ?? item.penaJusta),
      processo_sei: limparTexto(item.processo_sei ?? item.processoSei),
      status: sincronizado.status,
      setor_atual: limparTexto(item.setor_atual ?? item.setorAtual),
      responsavel_atual: limparTexto(item.responsavel_atual ?? item.responsavelAtual),
      data_entrada_setor: limparTexto(item.data_entrada_setor ?? item.dataEntradaSetor),
      pendencia_atual: limparTexto(item.pendencia_atual ?? item.pendenciaAtual),
      observacao: limparTexto(item.observacao),
      classificacao_gerencial: "NAO_APARELHAMENTO",
      compoe_orcamento: true,
      ativo: true
    });
  });
}

async function salvarOrcamento2026({ password, changes, novos, inativos }) {
  if (!validarSenhaEdicao(password)) {
    return { success: false, message: "Senha inválida. Alterações não foram salvas." };
  }

  let alteracoes = [];
  let novosItens = [];
  let idsInativos = [];
  try {
    alteracoes = validarAlteracoes(changes);
    novosItens = validarNovos(novos);
    idsInativos = validarInativos(inativos);
  } catch (error) {
    return { success: false, message: error.message };
  }

  if (!alteracoes.length && !novosItens.length && !idsInativos.length) {
    return { success: false, message: "Não há alterações para salvar." };
  }

  await inicializarOrcamento2026();
  if (novosItens.length) {
    const { rows: frentesCredito } = await query(`SELECT frente, valor_disponivel, atualizado_em FROM orcamento_2026_frentes`);
    const totalCreditoFrentes = frentesCredito.reduce((total, frente) => total + (Number(frente.valor_disponivel) || 0), 0);
    const creditoTotal = totalCreditoFrentes > 0 ? arredondarMoeda(totalCreditoFrentes) : 6100000;
    const { rows: registrosCredito } = await query(`SELECT * FROM orcamento_2026`);
    const reservadoAtual = registrosCredito
      .filter((registro) => valorBooleano(registro.ativo) && valorBooleano(registro.compoe_orcamento))
      .reduce((total, registro) => total + (Number(registro.valor_previsto) || 0), 0);
    const previstoNovos = novosItens.reduce((total, item) => total + (Number(item.valor_previsto) || 0), 0);
    if (arredondarMoeda(reservadoAtual + previstoNovos) > arredondarMoeda(creditoTotal)) {
      return { success: false, message: "Valor previsto excede o crédito disponível." };
    }
  }
  const updatedAt = new Date().toISOString();
  const selectAtualSql = "SELECT * FROM orcamento_2026 WHERE id = $1";
  const insertNovoSql = `
    INSERT INTO orcamento_2026 (${COLUNAS_ORCAMENTO.join(", ")}, atualizado_em)
    VALUES (${COLUNAS_ORCAMENTO.map((_, i) => `$${i + 1}`).join(", ")}, $${COLUNAS_ORCAMENTO.length + 1})
  `;
  const inativarSql = "UPDATE orcamento_2026 SET ativo = false, atualizado_em = $1 WHERE id = $2";
  const alteracoesPorItem = new Map();
  const idsCriados = [];
  const idsAlterados = new Set();
  const idsInativadosEfetivos = [];
  const camposAlteradosLog = new Set();
  let totalAlteracoesLog = 0;

  alteracoes.forEach((item) => {
    if (!alteracoesPorItem.has(item.id)) {
      alteracoesPorItem.set(item.id, {});
    }
    alteracoesPorItem.get(item.id)[item.campo] = item.valor;
  });

  await withTransaction(async (client) => {
    await replicarAcompanhamentoGerencialPorProcesso(client, alteracoesPorItem, idsInativos);

    for (const item of novosItens) {
      const params = [...COLUNAS_ORCAMENTO.map((coluna) => item[coluna]), updatedAt];
      await client.query(insertNovoSql, params);
      await registrarHistoricoPostgres(client, {
        pagina: PAGINA,
        registro: item.id,
        campo: "registro",
        valorAnterior: "",
        valorNovo: "criado"
      });
      idsCriados.push(item.id);
      idsAlterados.add(item.id);
      camposAlteradosLog.add("registro");
      totalAlteracoesLog += 1;
    }

    for (const [id, camposAlterados] of alteracoesPorItem.entries()) {
      const { rows } = await client.query(selectAtualSql, [id]);
      const atual = rows[0];
      if (!atual) throw new Error(`Item não localizado: ${id}`);

      const sincronizado = sincronizarStatusEProcessoAutuado(
        Object.prototype.hasOwnProperty.call(camposAlterados, "status") ? camposAlterados.status : atual.status,
        Object.prototype.hasOwnProperty.call(camposAlterados, "processo_autuado") ? camposAlterados.processo_autuado : atual.processo_autuado
      );

      const atualizacoes = {
        ...camposAlterados,
        status: sincronizado.status,
        processo_autuado: sincronizado.processo_autuado
      };

      const camposEfetivos = Object.entries(atualizacoes).filter(([campo, valor]) => (
        String(obterValorAtual(atual, campo)) !== String(valor)
      ));

      if (!camposEfetivos.length) continue;

      const sqlUpdate = `
        UPDATE orcamento_2026
        SET ${camposEfetivos.map(([campo], idx) => `${campo} = $${idx + 1}`).join(", ")}, atualizado_em = $${camposEfetivos.length + 1}
        WHERE id = $${camposEfetivos.length + 2}
      `;
      const paramsUpdate = [...camposEfetivos.map(([, valor]) => valor), updatedAt, id];
      await client.query(sqlUpdate, paramsUpdate);

      for (const [campo, valorNovo] of camposEfetivos) {
        await registrarHistoricoPostgres(client, {
          pagina: PAGINA,
          registro: id,
          campo,
          valorAnterior: obterValorAtual(atual, campo),
          valorNovo
        });
        idsAlterados.add(id);
        camposAlteradosLog.add(campo);
        totalAlteracoesLog += 1;
      }
    }

    for (const id of idsInativos) {
      const { rows } = await client.query(selectAtualSql, [id]);
      const atual = rows[0];
      if (!atual) continue;
      await client.query(inativarSql, [updatedAt, id]);
      await registrarHistoricoPostgres(client, {
        pagina: PAGINA,
        registro: id,
        campo: "ativo",
        valorAnterior: valorBooleano(atual.ativo),
        valorNovo: false
      });
      if (valorBooleano(atual.ativo) !== false) {
        idsInativadosEfetivos.push(id);
      }
    }
  });

  if (totalAlteracoesLog > 0) {
    await registrarLogOrcamentoSeguro(
      "orcamento_2026_edicao",
      "Orçamento 2026: itens atualizados",
      {
        idsAfetados: Array.from(idsAlterados).sort(),
        idsCriados: idsCriados.sort(),
        totalAlteracoes: totalAlteracoesLog,
        camposAlterados: Array.from(camposAlteradosLog).sort(),
        origem: "interface",
      }
    );
  }

  if (idsInativadosEfetivos.length > 0) {
    await registrarLogOrcamentoSeguro(
      "orcamento_2026_inativacao",
      "Orçamento 2026: itens inativados",
      {
        idsAfetados: idsInativadosEfetivos.sort(),
        totalAlteracoes: idsInativadosEfetivos.length,
        camposAlterados: ["ativo"],
        origem: "interface",
      }
    );
  }

  return {
    success: true,
    message: "Alterações salvas com sucesso.",
    updatedAt,
    backupPath: null
  };
}

function validarInativos(inativos) {
  if (inativos === undefined || inativos === null) return [];
  if (!Array.isArray(inativos)) {
    throw new Error("Lista de inativos inválida.");
  }
  return inativos.map((id) => {
    const idNormalizado = limparTexto(id);
    if (!idNormalizado) {
      throw new Error("ID inválido na lista de inativos.");
    }
    return idNormalizado;
  });
}

async function listarHistoricoOrcamento2026() {
  const { rows } = await query(`
    SELECT id, pagina, registro, campo, valor_anterior AS "valorAnterior",
           valor_novo AS "valorNovo", alterado_em AS "alteradoEm"
    FROM historico_alteracoes
    WHERE pagina = $1
    ORDER BY id DESC
    LIMIT 200
  `, [PAGINA]);
  return rows;
}

async function obterMovimentacoesAtivasOrcamento2026() {
  const { rows } = await query(`
    SELECT * FROM orcamento_2026_movimentacoes WHERE ativo = true
  `);
  return rows;
}

function calcularSaldoTransferivelOrcamento2026(item, registros, movimentacoes) {
  const id = String(item.id || "").trim();
  const alocacoes = Array.isArray(movimentacoes) ? movimentacoes : [];

  const valorRecebido = alocacoes
    .filter((m) => String(m.destino_id || "").trim() === id)
    .reduce((t, m) => t + (Number(m.valor) || 0), 0);

  const valorCedido = alocacoes
    .filter((m) => String(m.origem_id || "").trim() === id)
    .reduce((t, m) => t + (Number(m.valor) || 0), 0);

  const filhosAtivos = (Array.isArray(registros) ? registros : []).filter((r) => (
    String(r?.processo_pai_id || "").trim() === id
    && valorBooleano(r?.ativo)
  ));
  const valorDistribuidoParaFilhos = filhosAtivos.reduce((t, r) => t + (Number(r?.valor_previsto) || 0), 0);

  return arredondarMoeda(
    (Number(item.valor_previsto) || 0)
    + valorRecebido
    - valorCedido
    - (Number(item.valor_empenhado) || 0)
    - (Number(item.valor_executado) || 0)
    - valorDistribuidoParaFilhos
  );
}

async function alocarSaldoOrcamento2026(payload = {}) {
  const senha = payload.password ?? payload.senha;
  if (!validarSenhaEdicao(senha)) {
    return { success: false, message: "Senha inválida. Alterações não foram salvas." };
  }

  const origemId = limparTexto(payload.origemId ?? payload.origem_id);
  if (!origemId) {
    return { success: false, message: "origemId é obrigatório." };
  }

  const destinoId = limparTexto(payload.destinoId ?? payload.destino_id);
  if (!destinoId) {
    return { success: false, message: "destinoId é obrigatório." };
  }

  if (origemId.toUpperCase() === destinoId.toUpperCase()) {
    return { success: false, message: "Origem e destino não podem ser o mesmo processo." };
  }

  const valorBruto = converterNumeroEstrito(payload.valor);
  if (!Number.isFinite(valorBruto) || valorBruto <= 0) {
    return { success: false, message: "Valor deve ser um número maior que zero." };
  }
  const valor = arredondarMoeda(valorBruto);

  const justificativa = limparTexto(payload.justificativa);
  if (!justificativa) {
    return { success: false, message: "Justificativa é obrigatória para rastreabilidade." };
  }

  await inicializarOrcamento2026();
  const { rows: registros } = await query("SELECT * FROM orcamento_2026");

  const origem = registros.find((r) => String(r.id || "").trim().toUpperCase() === origemId.toUpperCase());
  if (!origem) {
    return { success: false, message: "Processo de origem não localizado." };
  }
  if (!valorBooleano(origem.ativo)) {
    return { success: false, message: "Processo de origem está inativo." };
  }

  const destino = registros.find((r) => String(r.id || "").trim().toUpperCase() === destinoId.toUpperCase());
  if (!destino) {
    return { success: false, message: "Processo de destino não localizado." };
  }
  if (!valorBooleano(destino.ativo)) {
    return { success: false, message: "Processo de destino está inativo." };
  }

  const categoriaOrigem = normalizarTexto(origem.categoria || "");
  const categoriaDestino = normalizarTexto(destino.categoria || "");
  if (categoriaOrigem !== categoriaDestino) {
    return { success: false, message: "Origem e destino pertencem a categorias diferentes. Alocação não permitida." };
  }

  const movimentacoes = await obterMovimentacoesAtivasOrcamento2026();
  const saldoTransferivel = calcularSaldoTransferivelOrcamento2026(origem, registros, movimentacoes);
  if (valor > saldoTransferivel) {
    return {
      success: false,
      message: `Valor (${valor.toFixed(2)}) excede o saldo transferível da origem (${saldoTransferivel.toFixed(2)}).`
    };
  }

  const agora = new Date().toISOString();
  const criadoPor = limparTexto(payload.criadoPor ?? payload.criado_por) || "";

  const inserirSql = `
    INSERT INTO orcamento_2026_movimentacoes
      (tipo, origem_id, destino_id, valor, justificativa, criado_em, criado_por, ativo)
    VALUES ($1, $2, $3, $4, $5, $6, $7, true)
    RETURNING id
  `;

  let movimentacaoId;
  await withTransaction(async (client) => {
    const { rows } = await client.query(inserirSql, ["ALOCACAO_SALDO", origem.id, destino.id, valor, justificativa, agora, criadoPor]);
    movimentacaoId = rows[0].id;
    await registrarHistoricoPostgres(client, {
      pagina: PAGINA,
      registro: origem.id,
      campo: "alocacao_saldo",
      valorAnterior: "",
      valorNovo: `origem=${origem.id}; destino=${destino.id}; valor=${valor.toFixed(2)}`
    });
  });

  await registrarLogOrcamentoSeguro(
    "orcamento_2026_alocacao_saldo",
    "Orçamento 2026: saldo alocado",
    {
      origemId: origem.id,
      destinoId: destino.id,
      valor,
      movimentacaoId,
      totalAlteracoes: 1,
      camposAlterados: ["alocacao_saldo"],
      origem: "interface",
    }
  );

  return {
    success: true,
    message: "Saldo alocado com sucesso.",
    backupPath: null,
    movimentacao: {
      id: movimentacaoId,
      tipo: "ALOCACAO_SALDO",
      origemId: origem.id,
      destinoId: destino.id,
      valor,
      justificativa,
      criadoEm: agora
    }
  };
}

async function listarMovimentacoesOrcamento2026() {
  const { rows } = await query(`
    SELECT id, tipo,
           origem_id AS "origemId", destino_id AS "destinoId",
           valor, justificativa,
           criado_em AS "criadoEm", criado_por AS "criadoPor", ativo
    FROM orcamento_2026_movimentacoes
    ORDER BY id DESC
    LIMIT 500
  `);
  return rows;
}

module.exports = {
  STATUS_ORCAMENTO,
  inicializarOrcamento2026,
  listarOrcamento2026,
  criarProcessoVinculadoOrcamento2026,
  alocarSaldoOrcamento2026,
  listarMovimentacoesOrcamento2026,
  salvarOrcamento2026,
  salvarValorFrenteOrcamento2026,
  listarHistoricoOrcamento2026,
  valorBooleano,
  normalizarDataPostgres
};
