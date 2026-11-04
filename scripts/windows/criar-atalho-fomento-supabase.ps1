$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = (Resolve-Path (Join-Path $scriptDir "..\..")).Path
$launcher = Join-Path $repoRoot "scripts\windows\iniciar-fomento-supabase.ps1"
$desktop = [Environment]::GetFolderPath("Desktop")
$shortcutPath = Join-Path $desktop "FOMENTO ONASP - Supabase.lnk"
$powershell = Join-Path $env:WINDIR "System32\WindowsPowerShell\v1.0\powershell.exe"

if (-not (Test-Path -LiteralPath $launcher)) {
  throw "Launcher nao encontrado: $launcher"
}

$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $powershell
$shortcut.Arguments = "-NoLogo -NoProfile -ExecutionPolicy Bypass -File `"$launcher`""
$shortcut.WorkingDirectory = $repoRoot
$shortcut.Description = "Inicia o servidor local FOMENTO ONASP conectado ao Supabase e solicita a senha do banco."
$shortcut.IconLocation = "$powershell,0"
$shortcut.Save()

Write-Output "Atalho criado: $shortcutPath"
Write-Output "Launcher: $launcher"
