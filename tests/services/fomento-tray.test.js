// Teste de regressão do tray FOMENTO-ONASP (fomento-tray.ps1).
// Cobre o incidente: porta 8790 ocupada pelo proprio servidor,
// mas Get-PidServidor retornava vazio e o tray abortava como
// "fora do FOMENTO ONASP (PID )".
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const trayPath = path.join(__dirname, "..", "..", "scripts", "windows", "fomento-tray.ps1");

function lerTray() {
  return fs.readFileSync(trayPath, "utf8");
}

test("Get-PidServidor ignora OwningProcess 0 e prioriza Listen", () => {
  const texto = lerTray();
  // Nao pode confiar no primeiro registro com PID 0 (CLOSED/TIME_WAIT ou
  // adaptador). Deve exigir PID > 0.
  assert.match(texto, /OwningProcess.*-gt 0/);
  assert.match(texto, /Listen/i);
});

test("Get-PidServidor tem fallback via netstat quando Get-NetTCPConnection falha", () => {
  const texto = lerTray();
  assert.match(texto, /netstat -ano/);
  assert.match(texto, /LISTENING/);
});

test("tray anexa ao servidor proprio quando HTTP 200 mesmo com PID desconhecido", () => {
  const texto = lerTray();
  // Comportamento antigo: if ($doProjeto -ne $true) aborta inclusive
  // quando $doProjeto e $null (PID nao confirmado), gerando "PID " vazio.
  // Correto: so abortar quando positivamente $false (outro processo).
  const blocoAnexo = texto.slice(texto.indexOf("Servidor ja ativo"));
  assert.ok(!/if \(\$doProjeto -ne \$true\)/.test(blocoAnexo),
    "bloco de anexo nao deve abortar quando PID e desconhecido ($null) e HTTP 200");
  assert.match(blocoAnexo, /-eq \$false/);
});

test("tray reconhece node backend/server.js por varredura de processos como fallback", () => {
  const texto = lerTray();
  assert.match(texto, /Win32_Process/);
  assert.match(texto, /backend[\\/]server\.js/);
  // Funcao de fallback dedicada ou scan explicito
  assert.match(texto, /Get-PidBackendPorProcesso|CommandLine.*backend[\\/]server/);
});

test("Stop-ServidorNode consegue encerrar PID encontrado por fallback", () => {
  const texto = lerTray();
  // Stop deve consultar o fallback quando o PID da porta e nulo,
  // para nao deixar o node orfao preso na 8790 como no incidente.
  assert.match(texto, /Get-PidBackendPorProcesso/);
});
