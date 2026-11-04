const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("frontend sem dividir e alocar", () => {
  const app = fs.readFileSync(path.join(__dirname, "..", "..", "frontend", "js", "app.js"), "utf8");
  assert.ok(!app.includes("renderizarBotaoDividirRecursoOrcamento"));
  assert.ok(!app.includes("renderizarBotaoAlocarSaldoOrcamento"));
  assert.ok(!app.includes("/api/orcamento-2026/processos-vinculados/criar"));
  assert.ok(!app.includes("/api/orcamento-2026/saldos/alocar"));
  assert.ok(app.includes("valor_previsto"));
});

test("backend bloqueia rotas de remanejo com 410", () => {
  const server = fs.readFileSync(path.join(__dirname, "..", "..", "backend", "server.js"), "utf8");
  assert.match(server, /processos-vinculados\/criar[\s\S]{0,400}410/);
  assert.match(server, /saldos\/alocar[\s\S]{0,400}410/);
});

test("backend nao expoe pai e filho na listagem", () => {
  const svc = fs.readFileSync(path.join(__dirname, "..", "..", "backend", "services", "orcamento-2026-service.js"), "utf8");
  assert.match(svc, /converterVinculadosAutonomos/);
  assert.match(svc, /valor_previsto/);
});
