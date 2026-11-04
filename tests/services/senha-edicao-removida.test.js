const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

process.env.ONASP_EDIT_PASSWORD = '';

test('edicao local nao exige senha (DATABASE_URL segue obrigatoria no preparar-banco)', () => {
  delete process.env.ONASP_EDIT_PASSWORD;
  const auth = require('../../backend/services/auth-service');
  assert.equal(auth.validarSenhaEdicao(''), true);
  assert.equal(auth.validarSenhaEdicao(), true);
  assert.equal(auth.validarSenhaEdicao('qualquer'), true);

  const app = fs.readFileSync(path.join(__dirname, '../../frontend/js/app.js'), 'utf8');
  // A interface local nao deve pedir senha de edicao.
  assert.doesNotMatch(app, /Senha de confirmação/);
  assert.doesNotMatch(app, /id="senhaOrcamento"/);
  assert.doesNotMatch(app, /id="senhaFormalizacao"/);
  assert.doesNotMatch(app, /id="senhaParametrosMinimos"/);
  assert.doesNotMatch(app, /id="faf2021SenhaEdicao"/);
  assert.doesNotMatch(app, /id="budgetAllocPassword"/);
  assert.doesNotMatch(app, /id="budgetSplitPassword"/);
  assert.doesNotMatch(app, /id="senhaValorFrenteOrcamento"/);
});

test('preparar-banco continua exigindo DATABASE_URL', () => {
  const source = fs.readFileSync(path.join(__dirname, '../../backend/db/preparar-banco.js'), 'utf8');
  assert.match(source, /DATABASE_URL nao configurada/);
  assert.match(source, /isPostgresConfigured/);
});
