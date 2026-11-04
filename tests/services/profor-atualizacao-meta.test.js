const test = require('node:test');
const assert = require('node:assert/strict');
const {
  calcularUltimaAtualizacaoDadosProfor2022: calcular,
  obterUltimaAtualizacaoDadosProfor2022: obter,
} = require('../../backend/services/profor-2022/profor-atualizacao-meta-service');
const {
  montarCachePadTransferegov,
} = require('../../backend/services/profor-2022/profor-pad-transferegov-cache-service');

const antes = '2026-08-31T15:52:45.504Z';
const padHoje = '2026-10-02T13:51:00.930Z';
const detruHoje = '2026-10-02T13:52:46.749Z';
const falhaHoje = '2026-10-02T13:55:17.000Z';

function cachePad(dataHora = padHoje) {
  return {
    ...montarCachePadTransferegov([{
      numeroConvenio: '937221', uf: 'AL', extraidoEm: dataHora,
      itens: [{ descricao: 'Computador', natureza: 'CAPITAL', quantidade: 1, valorTotalPrevisto: 1000 }],
    }]),
    geradoEm: dataHora,
  };
}

test('tentativa falha de rendimentos nao rotula dados como atualizados', () => {
  const resultado = calcular(
    { sucesso: true, concluidoEm: detruHoje },
    { sucesso: false, concluidoEm: falhaHoje, totalSucesso: 0, totalFalha: 15 },
    cachePad(),
  );
  assert.equal(resultado.dataHora, detruHoje);
  assert.equal(resultado.fonte, 'DETRU');
  assert.equal(resultado.fontesConsideradas.rendimentos, null);
  assert.equal(resultado.fontesConsideradas.pad, padHoje);
});

test('rendimentos parciais entram no timestamp apenas se salvaram algum resultado', () => {
  const detru = { sucesso: true, concluidoEm: detruHoje };
  assert.equal(calcular(detru, {
    sucesso: false, statusResultado: 'parcial', totalSucesso: 1, concluidoEm: falhaHoje,
  }).dataHora, falhaHoje);
  assert.equal(calcular(detru, {
    sucesso: false, statusResultado: 'parcial', totalSucesso: 0, concluidoEm: falhaHoje,
  }).dataHora, detruHoje);
});

test('inicios de consultas em andamento e datas invalidas nao contam como dado atualizado', () => {
  assert.equal(calcular(
    { sucesso: false, iniciadoEm: detruHoje },
    { iniciadoEm: falhaHoje, totalSucesso: 0 },
  ).dataHora, null);
  assert.equal(calcular({ sucesso: true, concluidoEm: 'invalido' }, null).dataHora, null);
  assert.equal(calcular(
    { sucesso: true, totalEncontrados: 0, concluidoEm: detruHoje },
    { sucesso: true, totalSucesso: 0, concluidoEm: falhaHoje },
  ).dataHora, null);
});

test('DETRU aceita sucesso PostgreSQL e legado sem considerar tentativas com erro', () => {
  assert.equal(calcular({ sucesso: true, concluido_em: detruHoje }, null).dataHora, detruHoje);
  assert.equal(calcular({ sucesso: 1, concluido_em: detruHoje }, null).dataHora, detruHoje);
  assert.equal(calcular({ sucesso: false, concluido_em: detruHoje }, null).dataHora, null);
  assert.equal(calcular({ sucesso: true, concluido_em: detruHoje, erro: 'Falha' }, null).dataHora, null);
});

test('PAD coletado valido mantem a data mesmo com recarga bloqueada por pendencias de revisao', () => {
  const cache = cachePad();
  const recarga = { sucesso: true, aptoParaUsoLocal: false, aptoParaPublicacao: false, dataHora: falhaHoje };
  const resultado = calcular(null, { sucesso: true, concluidoEm: antes }, cache);
  assert.equal(resultado.dataHora, padHoje);
  assert.equal(resultado.fonte, 'PAD/Transferegov');
  assert.equal(calcular(null, null, recarga).dataHora, null);
  assert.equal(calcular(null, null, { ...cache, origem: 'invalida' }).dataHora, null);
  assert.equal(calcular(null, null, { ...cache, geradoEm: 'invalido' }).dataHora, null);
  cache.convenios[0].aptoParaImportacaoTecnica = false;
  assert.equal(calcular(null, null, cache).dataHora, null);
});

test('historico PAD conta somente execucao concluida com timestamp final', () => {
  assert.equal(calcular(null, null, { status: 'CONCLUIDA', concluidoEm: padHoje }).dataHora, padHoje);
  assert.equal(calcular(null, null, { status: 'FALHOU', concluidoEm: padHoje }).dataHora, null);
  assert.equal(calcular(null, null, { status: 'CONCLUIDA', iniciadoEm: padHoje }).dataHora, null);
});

function dependencias(ajustes = {}) {
  return {
    obterUltimaAtualizacaoDetru: async () => ({ sucesso: true, concluido_em: detruHoje }),
    obterUltimaConsultaRendimentos: async () => ({ sucesso: false, concluidoEm: falhaHoje, totalSucesso: 0 }),
    lerCachePadTransferegov: () => cachePad(),
    listarCacheDetruProfor2022: async () => [],
    listarSaldosRendimentosCache: async () => [{ sucesso: true, atualizadoEm: antes }],
    ...ajustes,
  };
}

test('leitura segura recupera ultima data valida do cache apos tentativa falha', async () => {
  const cacheMaisRecente = '2026-10-01T14:00:00.000Z';
  const resultado = await obter({}, dependencias({
    obterUltimaAtualizacaoDetru: async () => ({ sucesso: false, concluido_em: falhaHoje }),
    lerCachePadTransferegov: () => null,
    listarCacheDetruProfor2022: async () => [{ dados: {}, atualizadoEm: antes }],
    listarSaldosRendimentosCache: async () => [
      { sucesso: true, atualizadoEm: antes },
      { sucesso: true, atualizadoEm: cacheMaisRecente },
      { sucesso: false, atualizadoEm: falhaHoje },
    ],
  }));
  assert.equal(resultado.dataHora, cacheMaisRecente);
  assert.equal(resultado.fonte, 'Transferegov/rendimentos');
  assert.equal(resultado.fontesConsideradas.detru, antes);
});

test('cache PAD indisponivel nao mascara DETRU e erro de banco nao mascara PAD', async () => {
  const semPad = await obter({}, dependencias({
    lerCachePadTransferegov: () => { throw new Error('JSON invalido'); },
  }));
  assert.equal(semPad.dataHora, detruHoje);
  const soPad = await obter({}, dependencias({
    obterUltimaAtualizacaoDetru: async () => { throw new Error('Banco indisponivel'); },
    obterUltimaConsultaRendimentos: async () => { throw new Error('Banco indisponivel'); },
    listarCacheDetruProfor2022: async () => { throw new Error('Banco indisponivel'); },
    listarSaldosRendimentosCache: async () => { throw new Error('Banco indisponivel'); },
  }));
  assert.equal(soPad.dataHora, padHoje);
  assert.equal(soPad.fonte, 'PAD/Transferegov');
});

test('metadados publicos nao incluem caminhos e detalhes tecnicos do cache PAD', () => {
  const resultado = calcular(null, null, {
    ...cachePad(),
    caminhosRelatorios: { caminho: 'C:\\interno\\relatorio.json' },
  });
  assert.deepEqual(Object.keys(resultado).sort(), ['dataHora', 'fonte', 'fontesConsideradas']);
  assert.equal(JSON.stringify(resultado).includes('interno'), false);
});
