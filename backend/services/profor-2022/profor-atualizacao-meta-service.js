// Metadados seguros de ultima atualizacao operacional PROFOR 2022.
// Usado pelo endpoint /api/profor-2022/atualizacao/status (modo local/API)
// e pela publicacao estatica (modo GitHub Pages), garantindo um unico
// calculo da "data/hora mais recente" de dados validos DETRU, rendimentos e PAD.
//
// Nao expoe URLs internas, cookies, HAR, HTML bruto ou caminhos sensiveis.

const {
  obterUltimaAtualizacaoDetru,
  listarCacheDetruProfor2022,
} = require("./profor-detru-cache-service");
const {
  obterUltimaConsultaRendimentos,
  listarSaldosRendimentosCache,
} = require("./transferegov-rendimentos-cache-service");
const {
  lerCachePadTransferegov,
  validarCachePadTransferegov,
} = require("./profor-pad-transferegov-cache-service");

function comoTimestamp(iso) {
  if (!iso) return null;
  const ts = Date.parse(iso);
  return Number.isFinite(ts) ? ts : null;
}

function extrairDataHoraFinalizada(registro) {
  if (!registro) return null;
  return [
    registro.concluidoEm, registro.concluido_em,
    registro.atualizadoEm, registro.atualizado_em,
    registro.consultadoEm, registro.consultado_em,
  ].find((dataHora) => comoTimestamp(dataHora) !== null) || null;
}

function sucessoConfirmado(registro) {
  return registro?.sucesso === true || registro?.sucesso === 1;
}

function extrairDataHoraDetru(registro) {
  const totalEncontrados = registro?.totalEncontrados ?? registro?.total_encontrados;
  if (totalEncontrados !== undefined && totalEncontrados !== null && !(Number(totalEncontrados) > 0)) return null;
  return sucessoConfirmado(registro) && !registro.erro ? extrairDataHoraFinalizada(registro) : null;
}

function extrairDataHoraRendimentos(registro) {
  if (!registro) return null;
  const totalSucessoInformado = registro.totalSucesso ?? registro.total_sucesso ?? registro.resumo?.totalSucesso;
  const totalSucesso = Number(totalSucessoInformado ?? 0);
  if (totalSucessoInformado !== undefined && totalSucessoInformado !== null && !(totalSucesso > 0)) return null;
  // O lote parcial so atualiza dados quando pelo menos um resultado foi salvo.
  if (!sucessoConfirmado(registro) && !(totalSucesso > 0)) return null;
  return extrairDataHoraFinalizada(registro);
}

function extrairDataHoraPad(registro) {
  if (!registro) return null;
  if (registro.status === "CONCLUIDA") return extrairDataHoraFinalizada(registro);
  // Coleta valida atualiza PAD, mesmo se o rateio estiver pendente de revisao.
  // A data de uma recarga/reclassificacao posterior nao representa nova coleta.
  if (!validarCachePadTransferegov(registro).valido) return null;
  return comoTimestamp(registro.geradoEm) !== null ? registro.geradoEm : null;
}

function calcularUltimaAtualizacaoDadosProfor2022(ultimaDetru, ultimaRendimentos, ultimaPad = null) {
  const detruIso = extrairDataHoraDetru(ultimaDetru);
  const rendimentosIso = extrairDataHoraRendimentos(ultimaRendimentos);
  const padIso = extrairDataHoraPad(ultimaPad);
  const candidatos = [
    { dataHora: detruIso, fonte: "DETRU" },
    { dataHora: rendimentosIso, fonte: "Transferegov/rendimentos" },
    { dataHora: padIso, fonte: "PAD/Transferegov" },
  ].filter((candidato) => comoTimestamp(candidato.dataHora) !== null);
  const ultimo = candidatos.reduce((atual, candidato) => (
    !atual || comoTimestamp(candidato.dataHora) >= comoTimestamp(atual.dataHora) ? candidato : atual
  ), null);

  return {
    dataHora: ultimo?.dataHora || null,
    fonte: ultimo?.fonte || null,
    fontesConsideradas: {
      detru: detruIso,
      rendimentos: rendimentosIso,
      pad: padIso,
    },
  };
}

function ultimoRegistroCache(registros, validar) {
  return (registros || []).filter(validar).reduce((ultimo, registro) => {
    const dataHora = extrairDataHoraFinalizada(registro);
    if (!dataHora) return ultimo;
    if (ultimo && comoTimestamp(extrairDataHoraFinalizada(ultimo)) >= comoTimestamp(dataHora)) return ultimo;
    return registro;
  }, null);
}

async function obterUltimaAtualizacaoDadosProfor2022(opcoes = {}, dependencias = {}) {
  const deps = {
    obterUltimaAtualizacaoDetru,
    obterUltimaConsultaRendimentos,
    lerCachePadTransferegov,
    listarCacheDetruProfor2022,
    listarSaldosRendimentosCache,
    ...dependencias,
  };
  const lerSeguro = async (fn) => {
    try { return await fn(); } catch { return null; }
  };
  let [detru, rendimentos, pad] = await Promise.all([
    lerSeguro(() => deps.obterUltimaAtualizacaoDetru()),
    lerSeguro(() => deps.obterUltimaConsultaRendimentos()),
    lerSeguro(() => deps.lerCachePadTransferegov(opcoes)),
  ]);

  // Uma tentativa posterior falha nao apaga a data do ultimo dado valido.
  if (!extrairDataHoraDetru(detru)) {
    const cache = await lerSeguro(() => deps.listarCacheDetruProfor2022());
    const ultimo = ultimoRegistroCache(cache, (registro) => Boolean(registro.dados));
    detru = ultimo ? { ...ultimo, sucesso: true } : null;
  }
  if (!extrairDataHoraRendimentos(rendimentos)) {
    const cache = await lerSeguro(() => deps.listarSaldosRendimentosCache());
    rendimentos = ultimoRegistroCache(cache, sucessoConfirmado);
  }
  return calcularUltimaAtualizacaoDadosProfor2022(detru, rendimentos, pad);
}

module.exports = {
  calcularUltimaAtualizacaoDadosProfor2022,
  obterUltimaAtualizacaoDadosProfor2022,
};
