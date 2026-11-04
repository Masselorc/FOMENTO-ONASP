const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const raiz = path.resolve(__dirname, '../..');
const app = fs.readFileSync(path.join(raiz, 'frontend/js/app.js'), 'utf8');
const server = fs.readFileSync(path.join(raiz, 'backend/server.js'), 'utf8');

function obterFuncao(fonte, nome, indentacao = '        ') {
  const inicio = Math.max(
    fonte.indexOf(`${indentacao}function ${nome}(`),
    fonte.indexOf(`${indentacao}async function ${nome}(`),
  );
  assert.notEqual(inicio, -1, `Função ${nome} não encontrada`);
  const fechamento = `\n${indentacao}}`;
  const fim = fonte.indexOf(fechamento, inicio);
  assert.notEqual(fim, -1, `Fim da função ${nome} não encontrado`);
  return fonte.slice(inicio, fim + fechamento.length);
}

function criarDashboard() {
  const instancias = [];
  let canvasAtual;
  function novoCanvas() {
    const canvas = { getContext: () => ctx };
    const ctx = { canvas };
    canvasAtual = canvas;
    return canvas;
  }
  novoCanvas();

  class Chart {
    constructor(ctx, configuracao) {
      this.canvas = ctx.canvas;
      this.ctx = ctx;
      this.data = configuracao.data;
      this.options = configuracao.options;
      this.destruido = false;
      this.atualizacoes = 0;
      instancias.push(this);
    }
    destroy() {
      this.destruido = true;
      this.canvas = null;
      this.ctx = null;
    }
    update() {
      assert.equal(this.destruido, false, 'Gráfico destruído não pode ser atualizado');
      assert.ok(this.ctx, 'Gráfico precisa de contexto válido');
      assert.equal(this.canvas, canvasAtual, 'Gráfico precisa do canvas atual');
      this.atualizacoes += 1;
    }
    static getChart(canvas) {
      return instancias.find((instancia) => !instancia.destruido && instancia.canvas === canvas);
    }
  }

  const contexto = {
    Chart,
    chartInstancia: null,
    tabelaInstancia: null,
    filtroTabelaAtual: null,
    document: { getElementById: () => canvasAtual },
    processarDadosAgregados: (data) => ({ global: {}, ufsUnicas: ['AL'], dadosPorUF: data }),
    calcularResumoInstrumentos: () => ({}),
    renderKPIs: () => {},
    registrarFiltroDataTable: () => {},
    initTable: () => {},
    atualizarOpcoesFiltrosVisiveis: () => {},
    obterEstadoFiltroAtual: () => ({}),
    setupEventListeners: () => {},
    atualizarCardsDinamicos: () => {},
    gerarCoresVariadas: (total) => Array(total).fill('10, 20, 30'),
    formatPercent: String,
    formatMoney: String,
    aplicarFiltroUF: () => {},
  };
  const funcoes = vm.runInNewContext([
    obterFuncao(app, 'renderChart'),
    obterFuncao(app, 'initDashboard'),
    '({ renderChart, initDashboard })',
  ].join('\n'), contexto);
  return { contexto, instancias, novoCanvas, ...funcoes };
}

test('abrir o dashboard duas vezes recria o gráfico sem atualizar a instância destruída', () => {
  const cenario = criarDashboard();
  cenario.initDashboard([{ uf: 'AL', percentual: 25 }]);
  cenario.initDashboard([{ uf: 'SP', percentual: 60 }]);

  assert.equal(cenario.instancias.length, 2);
  assert.equal(cenario.instancias[0].destruido, true);
  assert.equal(cenario.instancias[0].atualizacoes, 0);
  assert.equal(cenario.contexto.chartInstancia, cenario.instancias[1]);
  assert.equal(cenario.instancias[1].data.labels[0], 'SP');
  assert.equal(cenario.instancias[1].data.datasets[0].data[0], 60);
});

test('renderChart atualiza a instância válida e recria gráfico com contexto perdido', () => {
  const cenario = criarDashboard();
  cenario.renderChart([{ uf: 'AL', percentual: 25 }]);
  cenario.renderChart([{ uf: 'AL', percentual: 125 }]);
  assert.equal(cenario.instancias.length, 1);
  assert.equal(cenario.instancias[0].atualizacoes, 1);
  assert.equal(cenario.instancias[0].options.scales.x.max, 130);

  cenario.instancias[0].ctx = null;
  cenario.renderChart([{ uf: 'SP', percentual: 30 }]);
  assert.equal(cenario.instancias.length, 2);
  assert.equal(cenario.instancias[0].destruido, true);
  assert.equal(cenario.contexto.chartInstancia, cenario.instancias[1]);
});

test('renderChart recupera o canvas trocado durante navegação e tolera canvas ausente', () => {
  const cenario = criarDashboard();
  cenario.renderChart([{ uf: 'AL', percentual: 25 }]);
  const novoCanvas = cenario.novoCanvas();
  cenario.renderChart([{ uf: 'SP', percentual: 30 }]);
  assert.equal(cenario.instancias.length, 2);
  assert.equal(cenario.instancias[0].destruido, true);
  assert.equal(cenario.instancias[1].canvas, novoCanvas);

  cenario.contexto.document.getElementById = () => null;
  assert.doesNotThrow(() => cenario.renderChart([]));
  cenario.contexto.document.getElementById = () => ({ getContext: () => null });
  assert.doesNotThrow(() => cenario.renderChart([]));
  assert.equal(cenario.instancias.length, 2);
});

const normalizarDetru = vm.runInNewContext(
  `${obterFuncao(server, 'normalizarUltimaAtualizacaoDetru', '')}\nnormalizarUltimaAtualizacaoDetru`,
);

test('status DETRU aceita booleano e JSONB do PostgreSQL preservando contagem de convênios', () => {
  const resumo = { totalEncontrados: 15, totalNaoEncontrados: 0 };
  const registro = Object.freeze({
    sucesso: true, resumo_json: Object.freeze(resumo), total_encontrados: 15,
    iniciado_em: '2026-10-02T13:52:41.628Z', concluido_em: '2026-10-02T13:52:46.749Z',
  });
  const normalizado = normalizarDetru(registro);
  assert.equal(normalizado.sucesso, true);
  assert.equal(normalizado.totalEncontrados, 15);
  assert.equal(normalizado.resumo.totalEncontrados, 15);
  assert.equal(normalizado.iniciadoEm, registro.iniciado_em);
  assert.equal(normalizado.concluidoEm, registro.concluido_em);
  assert.equal(normalizarDetru({ sucesso: false, resumo_json: resumo }).sucesso, false);
});

test('status DETRU mantém compatibilidade com inteiros e JSON textual do legado', () => {
  const normalizado = normalizarDetru({ sucesso: 1, resumo_json: '{"totalEncontrados":15}' });
  assert.equal(normalizado.sucesso, true);
  assert.equal(normalizado.resumo.totalEncontrados, 15);
  assert.equal(normalizarDetru({ sucesso: 0 }).sucesso, false);
  assert.equal(normalizarDetru({ sucesso: true, resumo_json: 'inválido' }).resumo, null);
  assert.equal(normalizarDetru(null), null);
});

function criarAtualizacao(payload, opcoes = {}) {
  const mensagens = [];
  const chamadasApi = [];
  const avisos = [];
  const botao = { disabled: false };
  const cache = Object.freeze([{ numeroConvenio: '937221', saldoRendimentosAtual: 33241.33 }]);
  let diagnosticos = 0;
  const contexto = {
    document: { getElementById: () => botao },
    console: { warn: (...args) => avisos.push(args) },
    estaEmModoPublicacaoEstatica: () => false,
    ehHostnameLocal: () => true,
    mostrarMensagemConsolidadoProfor2022: (tipo, mensagem) => mensagens.push({ tipo, mensagem }),
    fetchJsonApiOnasp: async (url, requisicao) => {
      assert.equal(botao.disabled, true);
      chamadasApi.push({ url, metodo: requisicao.method });
      if (opcoes.erroRede) throw new Error(opcoes.erroRede);
      return { payload };
    },
    carregarStatusAtualizacaoConsolidadaProfor2022: async () => {},
    carregarStatusUltimaAtualizacaoDetruProfor2022: async () => {},
    carregarRotuloUltimaAtualizacaoOperacional: async () => {},
    carregarDiagnosticoAtualizacoesProfor2022: async () => {
      diagnosticos += 1;
      if (opcoes.erroDiagnostico) throw new Error('Diagnóstico temporariamente indisponível');
      return cache;
    },
    obterDadosProfor2022: () => cache,
    renderProfor2022View: () => { throw new Error('Falha na atualização não deve substituir os dados exibidos'); },
  };
  const atualizar = vm.runInNewContext([
    obterFuncao(app, 'resumirFalhaRendimentosProfor2022'),
    obterFuncao(app, 'atualizarRendimentosTransferegovProfor2022UI'),
    'atualizarRendimentosTransferegovProfor2022UI',
  ].join('\n'), contexto);
  return { atualizar, mensagens, chamadasApi, avisos, botao, cache, diagnosticos: () => diagnosticos };
}

test('falha de rendimentos mostra a causa e recarrega diagnóstico preservando os valores disponíveis', async () => {
  const cenario = criarAtualizacao({
    success: false,
    message: 'Atualização concluída com avisos/erros.',
    resultado: { totalFalhas: 15, falhas: Array.from({ length: 15 }, () => ({
      erro: "browserType.launch: Executable doesn't exist at C:\\runtime\\chrome.exe\nDetalhes técnicos adicionais",
    })) },
  });
  const resultado = await cenario.atualizar();
  assert.equal(resultado.sucesso, false);
  assert.match(resultado.mensagem, /15 convênio\(s\) com falha/);
  assert.match(resultado.mensagem, /O navegador da automação não está disponível/);
  assert.doesNotMatch(resultado.mensagem, /runtime|Detalhes técnicos adicionais/);
  assert.equal(cenario.mensagens.at(-1).tipo, 'danger');
  assert.equal(cenario.diagnosticos(), 1);
  assert.equal(cenario.botao.disabled, false);
  assert.equal(cenario.cache[0].saldoRendimentosAtual, 33241.33);
  assert.deepEqual(cenario.chamadasApi, [{ url: '/api/profor-2022/rendimentos/atualizar', metodo: 'POST' }]);
});

test('falha na recarga do diagnóstico não converte atualização bem-sucedida em erro', async () => {
  const cenario = criarAtualizacao({ success: true, resultado: { sucesso: true } }, { erroDiagnostico: true });
  const resultado = await cenario.atualizar();
  assert.equal(resultado.sucesso, true);
  assert.equal(cenario.diagnosticos(), 1);
  assert.equal(cenario.avisos.length, 1);
  assert.equal(cenario.botao.disabled, false);
  assert.equal(cenario.mensagens.at(-1).tipo, 'success');
});

test('falha de rede também recarrega o diagnóstico e libera o botão', async () => {
  const cenario = criarAtualizacao(null, { erroRede: 'Servidor indisponível' });
  const resultado = await cenario.atualizar();
  assert.equal(resultado.sucesso, false);
  assert.equal(resultado.mensagem, 'Servidor indisponível');
  assert.equal(cenario.diagnosticos(), 1);
  assert.equal(cenario.botao.disabled, false);
});

test('mensagem de atualização parcial exibe a primeira causa sem as linhas técnicas subsequentes', () => {
  const resumir = vm.runInNewContext(
    `${obterFuncao(app, 'resumirFalhaRendimentosProfor2022')}\nresumirFalhaRendimentosProfor2022`,
  );
  const mensagem = resumir({
    message: 'Atualização parcial.',
    resultado: { falhas: [{ erro: 'HTTP 503: consulta indisponível\nPilha técnica' }] },
  });
  assert.match(mensagem, /Atualização parcial.*1 convênio\(s\) com falha.*HTTP 503/);
  assert.doesNotMatch(mensagem, /Pilha técnica/);
  assert.match(resumir({ resultado: { erro: 'Limite de redirects atingido' } }), /Limite de redirects atingido/);
});

const renderizarStatusConsolidado = vm.runInNewContext(
  `${obterFuncao(app, 'renderStatusAtualizacaoConsolidadaProfor2022')}\nrenderStatusAtualizacaoConsolidadaProfor2022`,
  { escapeHtml: String, formatarDataStatusSistema: String },
);

test('status consolidado usa os totais do diagnóstico novo sem inventar zeros para fontes ausentes', () => {
  const html = renderizarStatusConsolidado({
    origemDados: 'reconstrucao-pad',
    diagnosticoConsolidado: { totalConvenios: 15, reconstrucaoPad: { totalConvenios: 15 } },
  });
  assert.match(html, /carteira: 15/);
  assert.match(html, /plano: 15/);
  assert.doesNotMatch(html, /carteira: 0|plano: 0|DETRU:|rendimentos:/);
  assert.doesNotMatch(html, /NaN|undefined/);
});

test('status consolidado preserva totais explícitos legados incluindo zero real', () => {
  const html = renderizarStatusConsolidado({
    origemDados: 'reconstrucao-pad',
    diagnosticoConsolidado: {
      totalCarteira: 15, totalConvenios: 99, totalComPlano: 14,
      totalComDetru: 15, totalComRendimentos: 0, reconstrucaoPad: { totalConvenios: 99 },
    },
  });
  assert.match(html, /carteira: 15/);
  assert.match(html, /plano: 14/);
  assert.match(html, /DETRU: 15/);
  assert.match(html, /rendimentos: 0/);
  assert.doesNotMatch(html, /99/);
});
