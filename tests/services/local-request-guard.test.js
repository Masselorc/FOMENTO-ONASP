const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const vm = require("node:vm");

const serverPath = path.resolve(__dirname, "../../backend/server.js");

// Execute the real request handler with synthetic services. No database,
// workbook, publication, credentials or external endpoint is accessed.
async function iniciarServidorSintetico() {
  const chamadas = { servicos: 0, arquivos: 0 };
  let server;
  let confirmarInicio;
  let rejeitarInicio;
  const iniciou = new Promise((resolve, reject) => {
    confirmarInicio = resolve;
    rejeitarInicio = reject;
  });

  const servicos = new Proxy({}, {
    get() {
      return async () => {
        chamadas.servicos += 1;
        return { success: true, synthetic: true };
      };
    }
  });

  function requireSintetico(nome) {
    if (nome === "dotenv") return { config() {} };
    if (nome === "./db/preparar-banco") return { prepararBanco: async () => {} };
    if (nome === "./services/local-request-guard-service") {
      return require("../../backend/services/local-request-guard-service");
    }
    if (nome.startsWith("./services/")) return servicos;
    if (nome === "fs") return {
      readFile(arquivo, callback) {
        chamadas.arquivos += 1;
        callback(null, Buffer.from("synthetic static resource"));
      }
    };
    if (nome === "http") return {
      createServer(handler) {
        server = http.createServer(handler);
        const listen = server.listen.bind(server);
        server.listen = (porta, host, callback) => {
          server.once("error", rejeitarInicio);
          return listen(0, "127.0.0.1", () => {
            callback();
            confirmarInicio();
          });
        };
        return server;
      }
    };
    return require(nome);
  }

  vm.runInNewContext(fs.readFileSync(serverPath, "utf8"), {
    require: requireSintetico,
    __dirname: path.dirname(serverPath),
    process: { env: {}, exit: rejeitarInicio },
    console: { log() {}, error() {} },
    Buffer,
    URL,
  }, { filename: serverPath });
  await iniciou;

  return {
    chamadas,
    porta: server.address().port,
    fechar: () => new Promise((resolve) => server.close(resolve)),
  };
}

function requisitar(porta, { method = "GET", pathname = "/api/parametros-minimos", headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: "127.0.0.1",
      port: porta,
      method,
      path: pathname,
      headers,
      agent: false,
    }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { body += chunk; });
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.once("error", reject);
    req.end(method === "POST" ? JSON.stringify({ changes: [] }) : undefined);
  });
}

test("HTTP real: rejeita origem externa antes de leitura, escrita, OPTIONS e arquivos", async (t) => {
  const app = await iniciarServidorSintetico();
  t.after(app.fechar);
  for (const [method, pathname] of [
    ["GET", "/api/parametros-minimos"],
    ["POST", "/api/parametros-minimos/salvar"],
    ["OPTIONS", "/api/parametros-minimos/salvar"],
    ["GET", "/index.html"],
  ]) {
    const resposta = await requisitar(app.porta, {
      method,
      pathname,
      headers: { Origin: "https://untrusted.example", "Content-Type": "application/json" },
    });
    assert.equal(resposta.status, 403, `${method} deve recusar origem externa`);
    assert.equal(resposta.headers["access-control-allow-origin"], undefined);
  }
  assert.deepEqual(app.chamadas, { servicos: 0, arquivos: 0 });
});

test("HTTP real: rejeita origem opaca, outra porta, outro alias e Host externo", async (t) => {
  const app = await iniciarServidorSintetico();
  t.after(app.fechar);
  for (const headers of [
    { Origin: "null" },
    { Origin: "http://127.0.0.1:1" },
    { Origin: `http://localhost:${app.porta}` },
    { Host: `untrusted.example:${app.porta}` },
    { Host: "127.0.0.1:1" },
    { "Sec-Fetch-Site": "cross-site" },
    { "Sec-Fetch-Site": "same-site" },
  ]) {
    const resposta = await requisitar(app.porta, { headers });
    assert.equal(resposta.status, 403);
  }
  assert.equal(app.chamadas.servicos, 0);
});

test("HTTP real: permite mesma origem, aliases locais e CLI sem Origin", async (t) => {
  const app = await iniciarServidorSintetico();
  t.after(app.fechar);
  for (const hostname of ["127.0.0.1", "localhost", "[::1]"]) {
    const resposta = await requisitar(app.porta, {
      method: "POST",
      pathname: "/api/parametros-minimos/salvar",
      headers: {
        Host: `${hostname}:${app.porta}`,
        Origin: `http://${hostname}:${app.porta}`,
        "Sec-Fetch-Site": "same-origin",
        "Content-Type": "application/json",
      },
    });
    assert.equal(resposta.status, 200);
    assert.equal(resposta.headers["access-control-allow-origin"], undefined);
    assert.equal(JSON.parse(resposta.body).synthetic, true);
  }
  assert.equal((await requisitar(app.porta)).status, 200);
  assert.equal((await requisitar(app.porta, { pathname: "/index.html", headers: { "Sec-Fetch-Site": "none" } })).status, 200);
  assert.equal((await requisitar(app.porta, { method: "OPTIONS" })).status, 204);
  assert.deepEqual(app.chamadas, { servicos: 4, arquivos: 1 });
});

test("HTTP real: URL malformada recebe 400 e o servidor continua respondendo", async (t) => {
  const app = await iniciarServidorSintetico();
  t.after(app.fechar);
  for (const pathname of ["/%invalid", "/%00", "//untrusted.example/api/parametros-minimos", "http://untrusted.example/api/parametros-minimos"]) {
    const resposta = await requisitar(app.porta, { pathname });
    assert.equal(resposta.status, 400);
  }
  assert.equal(app.chamadas.servicos, 0);
  assert.equal((await requisitar(app.porta)).status, 200);
});

test("guarda valida socket real, IPv6, Host e porta sem confiar em proxy", () => {
  const { validarRequisicaoLocal } = require("../../backend/services/local-request-guard-service");
  function requisicao(remoteAddress, headers = {}, localPort = 8790) {
    return { url: "/api/parametros-minimos", socket: { remoteAddress, localPort }, headers: { host: "localhost:8790", ...headers } };
  }
  for (const endereco of ["127.0.0.1", "::1", "0:0:0:0:0:0:0:1", "::ffff:127.0.0.1", "::ffff:7f00:1"]) {
    assert.equal(validarRequisicaoLocal(requisicao(endereco)).ok, true);
  }
  for (const endereco of ["192.0.2.1", "::ffff:192.0.2.1", "localhost", "", undefined]) {
    assert.equal(validarRequisicaoLocal(requisicao(endereco, { "x-forwarded-for": "127.0.0.1" })).statusCode, 403);
  }
  for (const host of ["user@localhost:8790", "localhost:8790/path", "localhost:8790?query", "localhost:8790#hash", "localhost:8790,untrusted.example", "", undefined]) {
    assert.equal(validarRequisicaoLocal(requisicao("127.0.0.1", { host })).statusCode, 400);
  }
  assert.equal(validarRequisicaoLocal(requisicao("::1", {
    host: "[0:0:0:0:0:0:0:1]:8790", origin: "http://[::1]:8790"
  })).ok, true);
  assert.equal(validarRequisicaoLocal(requisicao("127.0.0.1", {
    host: "localhost", origin: "http://localhost"
  }, 80)).ok, true);
  assert.equal(validarRequisicaoLocal(requisicao("127.0.0.1", {
    origin: "http://localhost:8790/unexpected"
  })).statusCode, 403);
});
