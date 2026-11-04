const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function carregarFeedback() {
  const app = fs.readFileSync(path.resolve(__dirname, "../../frontend/js/app.js"), "utf8");
  const inicio = app.indexOf("        function mostrarResultadoSalvamentoRevisaoPad(");
  const fim = app.indexOf("\n        }", inicio);
  assert.notEqual(inicio, -1);
  assert.notEqual(fim, -1);
  const chamadas = [];
  const mostrar = vm.runInNewContext(`${app.slice(inicio, fim + "\n        }".length)}\nmostrarResultadoSalvamentoRevisaoPad`, {
    mostrarFeedbackRevisaoPad: (tipo, mensagem) => chamadas.push({ tipo, mensagem }),
  });
  return { mostrar, chamadas };
}

test("save persistido com recarga falha exibe aviso e conserva a mensagem de persistencia", () => {
  const { mostrar, chamadas } = carregarFeedback();
  mostrar({ persistido: true, recargaOperacional: { sucesso: false }, avisos: ["Recarga falhou; refaça a recarga."] }, "Área salva.");
  assert.equal(chamadas.length, 1);
  assert.equal(chamadas[0].tipo, "aviso");
  assert.match(chamadas[0].mensagem, /Área salva/);
  assert.match(chamadas[0].mensagem, /Recarga falhou/);
});

test("recarga sem sucesso continua aviso quando o backend nao envia lista de avisos", () => {
  const { mostrar, chamadas } = carregarFeedback();
  mostrar({ persistido: true, recargaOperacional: { sucesso: false, mensagem: "Falha ao reconstruir o plano." } }, "Rateio salvo.");
  assert.equal(chamadas[0].tipo, "aviso");
  assert.match(chamadas[0].mensagem, /Falha ao reconstruir/);
});

test("save e recarga concluidos exibem sucesso sem alerta falso", () => {
  const { mostrar, chamadas } = carregarFeedback();
  mostrar({ persistido: true, recargaOperacional: { sucesso: true }, avisos: [] }, "Rateio salvo.");
  assert.deepEqual(chamadas, [{ tipo: "sucesso", mensagem: "Rateio salvo." }]);
});

function carregarRenovacaoResumo(estado, buscar) {
  const app = fs.readFileSync(path.resolve(__dirname, "../../frontend/js/app.js"), "utf8");
  const inicio = app.indexOf("        async function recarregarResumoRevisaoPadAposSalvamento(");
  const fim = app.indexOf("\n        }", inicio);
  assert.notEqual(inicio, -1);
  assert.notEqual(fim, -1);
  const renovar = vm.runInNewContext(`${app.slice(inicio, fim + "\n        }".length)}\nrecarregarResumoRevisaoPadAposSalvamento`, {
    revisoesPlanoPadEstado: estado,
    fetchJsonApiOnasp: buscar,
    console: { warn: () => {} },
  });
  return renovar;
}

test("apos save o resumo renovado atualiza pendencias e preserva UF filtros e grupos expandidos", async () => {
  const filtros = { area: "OUVIDORIA", somentePendencias: true, texto: "Planner" };
  const expandidos = new Set(["mae-agenda-planner"]);
  const estado = {
    ufSelecionada: "SP",
    filtros,
    expandidos,
    editorParentId: "mae-agenda-planner",
    dados: { resumoPorUf: { SP: { pendenciasReais: 3 } } },
  };
  const dadosAtualizados = { resumoPorUf: { SP: { pendenciasReais: 2 } }, linhasMae: { SP: [] }, linhasFilhas: { SP: [] } };
  const renovar = carregarRenovacaoResumo(estado, async (url) => {
    assert.equal(url, "/api/profor-2022/pad/revisoes-plano");
    return { resposta: { ok: true }, payload: { success: true, payload: dadosAtualizados } };
  });
  const resultado = { persistido: true, recargaOperacional: { sucesso: true }, avisos: [] };
  await renovar(resultado);

  assert.equal(estado.dados, dadosAtualizados);
  assert.equal(estado.dados.resumoPorUf.SP.pendenciasReais, 2);
  assert.equal(estado.ufSelecionada, "SP");
  assert.equal(estado.filtros, filtros);
  assert.equal(estado.expandidos, expandidos);
  assert.equal(estado.expandidos.has("mae-agenda-planner"), true);
  assert.equal(estado.editorParentId, "mae-agenda-planner");
  assert.equal(resultado.persistido, true);
  assert.deepEqual(resultado.avisos, []);
});

test("falha ao renovar resumo mantem save e estado anterior com aviso sem rejeitar", async () => {
  for (const buscar of [
    async () => { throw new Error("falha simulada de rede"); },
    async () => ({ resposta: { ok: false }, payload: { success: false } }),
  ]) {
    const dados = { resumoPorUf: { SP: { pendenciasReais: 3 } } };
    const estado = { ufSelecionada: "SP", dados, filtros: { texto: "Agenda" }, expandidos: new Set(["mae-agenda"]) };
    const renovar = carregarRenovacaoResumo(estado, buscar);
    const resultado = { persistido: true, recargaOperacional: { sucesso: true }, avisos: ["Aviso anterior."] };
    await assert.doesNotReject(() => renovar(resultado));

    assert.equal(resultado.persistido, true);
    assert.equal(estado.dados, dados);
    assert.equal(estado.ufSelecionada, "SP");
    assert.equal(estado.filtros.texto, "Agenda");
    assert.equal(estado.expandidos.has("mae-agenda"), true);
    assert.equal(resultado.avisos[0], "Aviso anterior.");
    assert.match(resultado.avisos[1], /Dados salvos, mas o resumo não foi atualizado/);
    const { mostrar, chamadas } = carregarFeedback();
    mostrar(resultado, "Área salva.");
    assert.equal(chamadas[0].tipo, "aviso");
    assert.match(chamadas[0].mensagem, /Área salva/);
    assert.match(chamadas[0].mensagem, /resumo não foi atualizado/);
  }
});

test("recarga operacional falha nao consulta nem substitui resumo do save", async () => {
  let consultas = 0;
  const dados = { resumoPorUf: { SP: { pendenciasReais: 3 } } };
  const estado = { ufSelecionada: "SP", dados };
  const renovar = carregarRenovacaoResumo(estado, async () => { consultas += 1; });
  const resultado = { persistido: true, recargaOperacional: { sucesso: false }, avisos: ["Recarga falhou."] };
  await renovar(resultado);
  assert.equal(consultas, 0);
  assert.equal(estado.dados, dados);
  assert.equal(resultado.persistido, true);
  assert.deepEqual(resultado.avisos, ["Recarga falhou."]);
});
