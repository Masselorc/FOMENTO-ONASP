const test = require("node:test");
const assert = require("node:assert/strict");
const { montarConsolidadoProfor2022 } = require("../../backend/services/profor-2022/profor-consolidado-service");

function item(area, valorPrevisto, valorExecutado = 0) {
  return Object.freeze({
    uf: "DF", numero: "900001", ano: "2022", instrumento: "Convênio",
    natureza: "CAPITAL", descricao: "Item de teste", quantidade: 1,
    area, valorPrevisto, valorExecutado,
  });
}

function consolidar(planoAplicacao) {
  return montarConsolidadoProfor2022({
    origemDados: "reconstrucao-pad",
    carteira: [{ uf: "DF", numeroConvenio: "900001", ano: "2022" }],
    detruCache: [], rendimentosCache: [], planoAplicacao,
  });
}

test("consolidado soma ambos os identificadores da Escola Penal sem alterar a origem", async () => {
  const plano = Object.freeze([
    item("ESCOLA PENAL", 100, 25),
    item("ESCOLA_PENAL", 150, 50),
    item("OUVIDORIA", 75, 10),
  ]);
  const resultado = await consolidar(plano);
  assert.equal(resultado.resumo.previstoEscolaPenal, 250);
  assert.equal(resultado.resumo.valorExecutadoEscolaPenal, 75);
  assert.equal(resultado.resumo.execucaoEscolaPenalPercentual, 30);
  assert.equal(resultado.resumo.valorPrevistoGeral, 325);
  assert.equal(resultado.resumo.valorExecutadoGeral, 85);
  assert.deepEqual(resultado.filtros.areas, ["ESCOLA PENAL", "OUVIDORIA"]);
  assert.equal(resultado.convenios[0].planoAplicacao[1].area, "ESCOLA PENAL");
  assert.equal(plano[1].area, "ESCOLA_PENAL");
});

test("consolidado inclui doze linhas com alias e preserva áreas não classificadas e N/A", async () => {
  const aliases = Array.from({ length: 12 }, (_, i) => item("ESCOLA_PENAL", i === 11 ? 16910.22 : 7000));
  const plano = Object.freeze([
    ...aliases, item("NAO INFORMADO", 40), item("N/A", 30),
  ]);
  const resultado = await consolidar(plano);
  assert.equal(resultado.resumo.previstoEscolaPenal, 93910.22);
  assert.equal(resultado.resumo.valorPrevistoGeral, 93980.22);
  assert.equal(resultado.convenios[0].totalItensPlano, 14);
  assert.deepEqual(resultado.filtros.areas, ["ESCOLA PENAL", "N/A", "NAO INFORMADO"]);
  assert.equal(plano.filter((linha) => linha.area === "ESCOLA_PENAL").length, 12);
});
