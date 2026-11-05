$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = (Resolve-Path (Join-Path $scriptDir "..\..")).Path
$poolerPath = Join-Path $repoRoot "supabase\.temp\pooler-url"
$logDir = Join-Path $repoRoot "logs"
$logPath = Join-Path $logDir "tray-supabase.log"
$urlAplicacao = "http://127.0.0.1:8790/index.html"
$porta = 8790
$serverOut = Join-Path $logDir "launcher-server.out.log"
$serverErr = Join-Path $logDir "launcher-server.err.log"

# Icone preto/prata criado para o atalho (fica fora do repo)
$script:iconPath = Join-Path $env:LOCALAPPDATA "FOMENTO-ONASP\fomento-onasp.ico"
if (-not (Test-Path $script:iconPath)) {
  $script:iconPath = Join-Path $repoRoot "fomento-onasp.ico"
}

$script:serverProcess = $null
$script:databaseUrl = $null
$script:mutex = $null
# Review Focus: ignora segundo clique em <1500 ms (duplo clique nao duplica aba)
$script:lastOpen = [datetime]::MinValue

# Whitelist consumida (somente leitura) do front: frontend/js/app.js (VIEWS_TRAY, Task 1)
$script:ViewsTray = @('dashboard','detalhamento','formalizacao','profor2022','faf2021','doacoes2023','contatos','diagnostico-ouvidorias','orcamento','status-sistema','revisao-divergencias')

# Rotulos iguais aos do menu lateral, na mesma ordem
$script:MenuItems = @(
  @('dashboard', 'Painel Geral'),
  @('detalhamento', 'Detalhamento por Estado'),
  @('formalizacao', 'Formalização PROFOR 2026'),
  @('profor2022', 'PROFOR 2022'),
  @('faf2021', 'FAF 2021'),
  @('doacoes2023', 'Doações 2023'),
  @('contatos', 'Contatos UFs'),
  @('diagnostico-ouvidorias', 'Parâmetros Mínimos'),
  @('orcamento', 'Orçamento 2026'),
  @('status-sistema', 'Sistema'),
  @('revisao-divergencias', 'Revisão de divergências')
)

function Write-TrayLog {
  param([string]$Message)
  if (-not (Test-Path $logDir)) {
    New-Item -ItemType Directory -Path $logDir -Force | Out-Null
  }
  $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
  Add-Content -Path $logPath -Value "[$timestamp] $Message"
}

function Convert-SecureStringToPlainText {
  param([securestring]$SecureString)
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($SecureString)
  try {
    [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  }
}

function Get-DatabaseUrlDoEnv {
  # Le DATABASE_URL do arquivo .env do repositorio (formato CHAVE=valor).
  # Retorna $null quando o arquivo nao existe ou a chave nao esta definida,
  # permitindo que o fluxo antigo (prompt de senha) continue funcionando.
  $envPath = Join-Path $repoRoot ".env"
  if (-not (Test-Path $envPath)) { return $null }
  foreach ($linha in @(Get-Content -Path $envPath -ErrorAction SilentlyContinue)) {
    if ($linha -match '^\s*DATABASE_URL\s*=\s*(.+?)\s*$') {
      return $Matches[1].Trim()
    }
  }
  return $null
}

function Test-ServidorLocal {
  try {
    $response = Invoke-WebRequest -Uri $urlAplicacao -UseBasicParsing -TimeoutSec 3
    return [int]$response.StatusCode -eq 200
  } catch {
    return $false
  }
}

function Get-PidServidor {
  # Filtro exige PID > 0: Get-NetTCPConnection pode listar registro com
  # OwningProcess 0 (CLOSED/TIME_WAIT) em primeiro, o que antes virou PID nulo.
  $conns = @(Get-NetTCPConnection -LocalPort $porta -ErrorAction SilentlyContinue |
    Where-Object { $_.OwningProcess -gt 0 })
  if ($conns.Count) {
    $ord = @($conns | Sort-Object { if ($_.State -match "Listen") { 0 } else { 1 } }, { $_.LocalAddress })
    $pid = $ord[0].OwningProcess
    if ($pid -gt 0) { return [int]$pid }
  }
  # Fallback 1: netstat quando Get-NetTCPConnection nao retorna PID util.
  try {
    $linhas = @(netstat -ano -p TCP | Select-String "127\.0\.0\.1:$porta" | Select-String "LISTENING")
    foreach ($linha in $linhas) {
      $partes = ($linha.Line -split "\s+") | Where-Object { $_ -ne "" }
      if ($partes.Count) {
        $cand = [int]$partes[-1]
        if ($cand -gt 0) { return $cand }
      }
    }
  } catch {}
  return $null
}

function Get-PidBackendPorProcesso {
  # Fallback por processo (util quando a tabela de sockets nao expoe PID).
  try {
    $procs = @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction Stop)
    foreach ($proc in $procs) {
      $cmd = [string]$proc.CommandLine
      if ($cmd -like "*backend/server.js*" -or $cmd -like "*backend\server.js*") {
        return [int]$proc.ProcessId
      }
    }
  } catch {}
  return $null
}

# Linha de comando de um processo (para confirmar que o PID da porta e deste projeto).
# Retorna $null quando nao e possivel ler (sem acesso etc.).
function Get-ProcessCommandLine {
  param([int]$ProcessId)
  try {
    $info = Get-CimInstance Win32_Process -Filter "ProcessId = $ProcessId" -ErrorAction Stop
    if ($null -eq $info) { return $null }
    return [string]$info.CommandLine
  } catch {
    return $null
  }
}

# $true  = PID e `node` de `backend/server.js` (deste projeto)
# $false = PID nao e deste projeto
# $null  = nao foi possivel confirmar (linha de comando ilegivel)
function Test-PidServidorDoProjeto {
  param([int]$ProcessId)
  if (-not $ProcessId) { return $false }
  try {
    $proc = Get-Process -Id $ProcessId -ErrorAction Stop
  } catch {
    return $false
  }
  if ($proc.ProcessName -ne "node") { return $false }
  $cmd = Get-ProcessCommandLine -ProcessId $ProcessId
  if ([string]::IsNullOrWhiteSpace($cmd)) { return $null }
  return ($cmd -like "*backend/server.js*" -or $cmd -like "*backend\server.js*")
}

function Open-Chrome {
  param([string]$Url = $urlAplicacao)
  if ([string]::IsNullOrWhiteSpace($Url)) { $Url = $urlAplicacao }
  $chromePaths = @(
    (Join-Path $env:ProgramFiles "Google\Chrome\Application\chrome.exe"),
    (Join-Path ${env:ProgramFiles(x86)} "Google\Chrome\Application\chrome.exe")
  )
  $chrome = $chromePaths | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
  if ($chrome) {
    Start-Process -FilePath $chrome -ArgumentList $Url
    return
  }
  Start-Process $Url
}

function Open-FomentoUrl {
  param([string]$ViewParam)

  # Review Focus: ignora segundo clique em <1500 ms (duplo clique nao duplica aba)
  $agora = Get-Date
  if (($agora - $script:lastOpen).TotalMilliseconds -lt 1500) {
    Write-TrayLog "Clique duplicado ignorado (debounce 1500 ms)."
    return
  }
  $script:lastOpen = $agora

  # Monta http://127.0.0.1:8790/index.html ou ...?view=<value> validado na whitelist
  $view = ""
  if (-not [string]::IsNullOrWhiteSpace($ViewParam)) {
    $view = $ViewParam.Trim().ToLowerInvariant()
  }
  $url = $urlAplicacao
  if ($view) {
    if ($script:ViewsTray -contains $view) {
      $url = "$urlAplicacao?view=$view"
    } else {
      Write-TrayLog "View desconhecida ignorada: '$view'. Abrindo dashboard."
    }
  }

  if (-not (Test-ServidorLocal)) {
    if ($script:databaseUrl) {
      try {
        Start-ServidorNode -DatabaseUrl $script:databaseUrl | Out-Null
      } catch {
        Write-TrayLog "Falha ao subir o servidor: $($_.Exception.Message)"
        [System.Windows.Forms.MessageBox]::Show("Nao foi possivel iniciar o servidor local. Verifique logs/launcher-server.err.log.", "FOMENTO ONASP") | Out-Null
        return
      }
    } else {
      [System.Windows.Forms.MessageBox]::Show("Servidor local nao esta ativo e esta sessao nao tem DATABASE_URL. Abra o atalho novamente para informar a senha do Supabase.", "FOMENTO ONASP") | Out-Null
      return
    }
    if (-not (Test-ServidorLocal)) {
      [System.Windows.Forms.MessageBox]::Show("Servidor local nao respondeu. Verifique logs/launcher-server.err.log.", "FOMENTO ONASP") | Out-Null
      return
    }
  }

  Open-Chrome -Url $url
}

function Start-ServidorNode {
  param([string]$DatabaseUrl)
  $env:DATABASE_URL = $DatabaseUrl
  $env:HOST = "127.0.0.1"
  $env:PORT = "8790"

  $script:serverProcess = Start-Process `
    -FilePath "node" `
    -ArgumentList "backend/server.js" `
    -WorkingDirectory $repoRoot `
    -WindowStyle Hidden `
    -RedirectStandardOutput $serverOut `
    -RedirectStandardError $serverErr `
    -PassThru

  Write-TrayLog "Servidor iniciado. PID=$($script:serverProcess.Id)."

  $deadline = (Get-Date).AddSeconds(35)
  while ((Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 1
    if ($script:serverProcess.HasExited) {
      Write-TrayLog "Falha: servidor encerrou. PID=$($script:serverProcess.Id)."
      throw "Servidor encerrou antes de responder. Verifique logs/launcher-server.err.log."
    }
    if (Test-ServidorLocal) {
      Write-TrayLog "Servidor respondeu HTTP 200."
      return $true
    }
  }
  throw "Servidor nao respondeu em 35 segundos. Verifique logs/launcher-server.err.log."
}

# Mata SOMENTE o PID da porta 8790 (se confirmado como node de backend/server.js)
# ou o PID salvo do launcher. Nunca todos os node.exe.
# Review Focus: se a porta pertence a outro processo, avisa e nao mata.
function Stop-ServidorNode {
  $pidPorta = Get-PidServidor
  $pidSalvo = $null
  if ($script:serverProcess -and -not $script:serverProcess.HasExited) {
    $pidSalvo = $script:serverProcess.Id
  }

  $pidAlvo = $null
  if ($pidSalvo) {
    if ((Test-PidServidorDoProjeto $pidSalvo) -eq $true) {
      $pidAlvo = $pidSalvo
    } else {
      Write-TrayLog "PID salvo $pidSalvo nao confirmado, nao encerrado."
    }
  }
  if (-not $pidAlvo -and $pidPorta) {
    if ((Test-PidServidorDoProjeto $pidPorta) -eq $true) {
      $pidAlvo = $pidPorta
    } elseif ((Test-PidServidorDoProjeto $pidPorta) -eq $false) {
      Write-TrayLog "Porta 8790 ocupada por PID=$pidPorta fora do projeto; nao encerrado."
      [System.Windows.Forms.MessageBox]::Show("A porta 8790 esta ocupada por outro processo (PID $pidPorta). O tray nao vai encerra-lo. Feche manualmente no Gerenciador de Tarefas.", "FOMENTO ONASP") | Out-Null
      $script:serverProcess = $null
      return
    } else {
      Write-TrayLog "Porta 8790 com PID=$pidPorta nao confirmado; usando varredura de processos."
    }
  }
  if (-not $pidAlvo) {
    $pidScan = Get-PidBackendPorProcesso
    if ($pidScan -and (Test-PidServidorDoProjeto $pidScan) -eq $true) {
      $pidAlvo = $pidScan
      Write-TrayLog "PID=$pidScan encontrado por varredura de processos."
    }
  }

  if ($pidAlvo) {
    try { Stop-Process -Id $pidAlvo -Force -ErrorAction Stop } catch { Write-TrayLog "Falha ao encerrar PID=$pidAlvo : $($_.Exception.Message)" }
    Write-TrayLog "Servidor encerrado. PID=$pidAlvo."
  } else {
    Write-TrayLog "Nenhum servidor do projeto encontrado para encerrar."
  }
  $script:serverProcess = $null
}

Set-Location $repoRoot
Write-TrayLog "Tray iniciado."

# --- Instância única: se ja ha um tray aberto, so abre o Chrome e sai ---
$script:mutex = New-Object System.Threading.Mutex($false, "FOMENTO-ONASP-TRAY")
$mutexAdquirido = $false
try {
  $mutexAdquirido = $script:mutex.WaitOne(0)
} catch [System.Threading.AbandonedMutexException] {
  # Mutex abandonado (tray anterior morto/crash sem ReleaseMutex): significa que
  # o mutex FOI adquirido; assumimos a posicao em vez de fingir segunda instancia.
  Write-TrayLog "Mutex abandonado detectado; assumindo a instancia unica."
  $mutexAdquirido = $true
} catch {
  $mutexAdquirido = $false
}
if (-not $mutexAdquirido) {
  Write-TrayLog "Segunda instancia detectada; abrindo Chrome e saindo (instancia unica)."
  try { Open-FomentoUrl "" } catch {}
  $script:mutex.Dispose()
  return
}

# Pooler ausente/vazio: aborta sem icone fantasma (antes de criar o NotifyIcon)
$pooler = $null
if (Test-Path $poolerPath) {
  $poolerConteudo = (Get-Content $poolerPath -Raw)
  if ($null -ne $poolerConteudo -and -not [string]::IsNullOrWhiteSpace($poolerConteudo.Trim())) {
    $pooler = $poolerConteudo.Trim()
  }
}

if (-not $pooler) {
  Write-TrayLog "Falha: pooler-url nao encontrado ou vazio. Abortando sem icone."
  try { [System.Windows.Forms.MessageBox]::Show("Arquivo supabase/.temp/pooler-url nao encontrado ou vazio. O FOMENTO ONASP nao foi iniciado.", "FOMENTO ONASP") | Out-Null } catch {}
  try { $script:mutex.ReleaseMutex() } catch {}
  $script:mutex.Dispose()
  return
}

# Se ja esta de pe (processo antigo), anexa ao tray sem perguntar senha de novo.
if (Test-ServidorLocal) {
  $pidPorta = Get-PidServidor
  if (-not $pidPorta) { $pidPorta = Get-PidBackendPorProcesso }
  $doProjeto = $true
  if ($pidPorta) { $doProjeto = Test-PidServidorDoProjeto $pidPorta } else { $doProjeto = $null }
  if ($doProjeto -eq $false) {
    Write-TrayLog "Porta 8790 ocupada por processo nao confirmado como parte do projeto (PID=$pidPorta). Abortando sem icone."
    try { [System.Windows.Forms.MessageBox]::Show("A porta 8790 esta ocupada por outro processo (PID $pidPorta), fora do FOMENTO ONASP. O tray nao vai assumir esse servidor.", "FOMENTO ONASP") | Out-Null } catch {}
    try { $script:mutex.ReleaseMutex() } catch {}
    $script:mutex.Dispose()
    return
  }
  if ($doProjeto -eq $null) {
    Write-TrayLog "Servidor respondeu HTTP 200 mas PID nao foi confirmado (PID=$pidPorta). Anexando mesmo assim."
  }
  Write-TrayLog "Servidor ja ativo. PID=$pidPorta. Anexado ao tray."
  Open-Chrome -Url $urlAplicacao
  $script:lastOpen = Get-Date
} else {
  $pidPorta = Get-PidServidor
  if ($pidPorta -and (Test-PidServidorDoProjeto $pidPorta) -eq $false) {
    Write-TrayLog "Porta 8790 ocupada por processo nao confirmado como parte do projeto (PID=$pidPorta), sem HTTP 200. Abortando antes de pedir senha."
    try { [System.Windows.Forms.MessageBox]::Show("A porta 8790 esta ocupada por outro processo (PID $pidPorta), fora do FOMENTO ONASP. O tray nao vai assumir esse servidor.", "FOMENTO ONASP") | Out-Null } catch {}
    try { $script:mutex.ReleaseMutex() } catch {}
    $script:mutex.Dispose()
    return
  }
  $script:databaseUrl = Get-DatabaseUrlDoEnv
  if (-not [string]::IsNullOrWhiteSpace($script:databaseUrl)) {
    Write-TrayLog "DATABASE_URL carregada do .env; prompt de senha dispensado."
  } else {
    $securePassword = Read-Host "Digite a senha do banco Supabase" -AsSecureString
    $plainPassword = Convert-SecureStringToPlainText $securePassword
    if ([string]::IsNullOrWhiteSpace($plainPassword)) {
      Write-TrayLog "Falha: senha vazia. Abortando sem icone."
      try { [System.Windows.Forms.MessageBox]::Show("Senha vazia. A aplicação nao foi iniciada.", "FOMENTO ONASP") | Out-Null } catch {}
      try { $script:mutex.ReleaseMutex() } catch {}
      $script:mutex.Dispose()
      return
    }
    try {
      $uri = [Uri]$pooler
      $encodedPassword = [System.Uri]::EscapeDataString($plainPassword.Trim())
      $script:databaseUrl = "postgresql://$($uri.UserInfo):$encodedPassword@$($uri.Host):$($uri.Port)$($uri.AbsolutePath)?sslmode=no-verify"
    } catch {
      Write-TrayLog "Falha: pooler-url invalido. $($_.Exception.Message)"
      try { [System.Windows.Forms.MessageBox]::Show("O arquivo supabase/.temp/pooler-url esta invalido. O FOMENTO ONASP nao foi iniciado.", "FOMENTO ONASP") | Out-Null } catch {}
      try { $script:mutex.ReleaseMutex() } catch {}
      $script:mutex.Dispose()
      return
    }
  }
  try {
    Start-ServidorNode -DatabaseUrl $script:databaseUrl | Out-Null
  } catch {
    Write-TrayLog "Falha ao subir o servidor: $($_.Exception.Message)"
    try { [System.Windows.Forms.MessageBox]::Show($_.Exception.Message, "FOMENTO ONASP") | Out-Null } catch {}
    try { $script:mutex.ReleaseMutex() } catch {}
    $script:mutex.Dispose()
    return
  }
  Open-Chrome -Url $urlAplicacao
  $script:lastOpen = Get-Date
}

# --- Tray icon ---
$notifyIcon = New-Object System.Windows.Forms.NotifyIcon
$notifyIcon.Text = "FOMENTO ONASP - servidor local (clique direito para opções)"
$notifyIcon.Visible = $true

if (Test-Path $script:iconPath) {
  try {
    $notifyIcon.Icon = New-Object System.Drawing.Icon($script:iconPath)
  } catch {
    $notifyIcon.Icon = [System.Drawing.SystemIcons]::Application
  }
} else {
  $notifyIcon.Icon = [System.Drawing.SystemIcons]::Application
}

$contextMenu = New-Object System.Windows.Forms.ContextMenuStrip

# 11 atalhos diretos na ordem do sidebar; cada um chama Open-FomentoUrl '<value>'
foreach ($pair in $script:MenuItems) {
  $view = [string]$pair[0]
  $rotulo = [string]$pair[1]
  $item = New-Object System.Windows.Forms.ToolStripMenuItem($rotulo)
  $item.Add_Click(({
    try { Open-FomentoUrl $view } catch { Write-TrayLog $_.Exception.Message }
  }).GetNewClosure())
  $contextMenu.Items.Add($item) | Out-Null
}

$separador = New-Object System.Windows.Forms.ToolStripSeparator
$contextMenu.Items.Add($separador) | Out-Null

$itemReiniciar = New-Object System.Windows.Forms.ToolStripMenuItem("Reiniciar servidor")
$itemParar = New-Object System.Windows.Forms.ToolStripMenuItem("Encerrar servidor")

$itemParar.Add_Click({
  $resposta = [System.Windows.Forms.MessageBox]::Show(
    "Encerrar o FOMENTO ONASP e parar o servidor local?",
    "FOMENTO ONASP",
    [System.Windows.Forms.MessageBoxButtons]::YesNo,
    [System.Windows.Forms.MessageBoxIcon]::Question)
  if ($resposta -eq [System.Windows.Forms.DialogResult]::Yes) {
    try { Stop-ServidorNode } catch { Write-TrayLog $_.Exception.Message }
    $notifyIcon.Visible = $false
    [System.Windows.Forms.Application]::Exit()
  }
})

$itemReiniciar.Add_Click({
  try {
    Stop-ServidorNode
    if ($script:databaseUrl) {
      Start-ServidorNode -DatabaseUrl $script:databaseUrl | Out-Null
    } else {
      # processo herdado: so tenta remover; usuario deve reabrir o atalho
      Write-TrayLog "Reinicio ignorado: sem DATABASE_URL nesta sessao."
      [System.Windows.Forms.MessageBox]::Show("Servidor herdado encerrado. Abra o atalho novamente para informar a senha do Supabase.", "FOMENTO ONASP") | Out-Null
      $notifyIcon.Visible = $false
      [System.Windows.Forms.Application]::Exit()
      return
    }
    Open-FomentoUrl ""
  } catch {
    Write-TrayLog $_.Exception.Message
    [System.Windows.Forms.MessageBox]::Show($_.Exception.Message, "FOMENTO ONASP") | Out-Null
  }
})

$contextMenu.Items.Add($itemReiniciar) | Out-Null
$contextMenu.Items.Add($itemParar) | Out-Null
$notifyIcon.ContextMenuStrip = $contextMenu

$notifyIcon.Add_MouseDoubleClick({
  try { Open-FomentoUrl "" } catch {}
})

# Clique esquerdo abre (Dashboard); clique direito abre o menu (ContextMenuStrip)
$notifyIcon.Add_MouseClick({
  param($sender, $e)
  if ($e.Button -eq [System.Windows.Forms.MouseButtons]::Left) {
    try { Open-FomentoUrl "" } catch {}
  }
})

$notifyIcon.ShowBalloonTip(2500, "FOMENTO ONASP", "Servidor ativo. Clique direito no icone para controlar.", [System.Windows.Forms.ToolTipIcon]::Info)

try {
  [System.Windows.Forms.Application]::Run()
} finally {
  $notifyIcon.Visible = $false
  $notifyIcon.Dispose()
  try { $script:mutex.ReleaseMutex() } catch {}
  try { $script:mutex.Dispose() } catch {}
}
