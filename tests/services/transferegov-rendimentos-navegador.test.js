const test = require("node:test");
const assert = require("node:assert/strict");
const {
  iniciarNavegadorRendimentos,
} = require("../../backend/services/profor-2022/transferegov-rendimentos-client");

test("rendimentos usa Chrome instalado quando o executável Chromium está ausente", async () => {
  const chamadas = [];
  const browser = { close: async () => {} };
  const chromium = {
    launch: async (opcoes) => {
      chamadas.push(opcoes);
      if (!opcoes.channel) throw new Error("browserType.launch: Executable doesn't exist at chromium-headless-shell.exe");
      return browser;
    },
  };

  const resultado = await iniciarNavegadorRendimentos(chromium);
  assert.equal(resultado.browser, browser);
  assert.equal(resultado.canal, "chrome");
  assert.deepEqual(chamadas, [{ headless: true }, { headless: true, channel: "chrome" }]);
});

test("rendimentos mantém Chromium preparado e a opção de janela", async () => {
  const chamadas = [];
  const browser = {};
  const resultado = await iniciarNavegadorRendimentos({
    launch: async (opcoes) => { chamadas.push(opcoes); return browser; },
  }, { headless: false });

  assert.equal(resultado.browser, browser);
  assert.equal(resultado.canal, "chromium");
  assert.deepEqual(chamadas, [{ headless: false }]);
});

test("rendimentos preserva outras falhas de inicialização sem trocar de navegador", async () => {
  let totalChamadas = 0;
  const erro = new Error("browserType.launch: processo encerrado inesperadamente");
  await assert.rejects(iniciarNavegadorRendimentos({
    launch: async () => { totalChamadas += 1; throw erro; },
  }), (recebido) => recebido === erro);
  assert.equal(totalChamadas, 1);
});

test("rendimentos explica como preparar o navegador quando Chromium e Chrome faltam", async () => {
  await assert.rejects(iniciarNavegadorRendimentos({
    launch: async (opcoes) => {
      throw new Error(opcoes.channel ? "Chrome executable unavailable" : "Executable doesn't exist");
    },
  }), /Chromium do Playwright ausente.*npm run validar:setup.*Chrome executable unavailable/);
});
