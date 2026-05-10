$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$windowsDir = Join-Path $root "launchers\windows"

$requiredFiles = @(
  "win-env.bat",
  "win-stop-localproxy.ps1",
  "win-start.bat",
  "win-doctor.bat",
  "win-smoke-test.bat"
)

foreach ($file in $requiredFiles) {
  $path = Join-Path $windowsDir $file
  if (-not (Test-Path -LiteralPath $path)) {
    throw "Missing Windows release file: $file"
  }
}

$batchFiles = Get-ChildItem -LiteralPath $windowsDir -Filter "win-*.bat"
foreach ($file in $batchFiles) {
  $text = Get-Content -LiteralPath $file.FullName -Raw -Encoding UTF8
  if ($file.Name -ne "win-env.bat" -and $text -notmatch 'call\s+("%%SCRIPT_DIR%%win-env\.bat"|"%SCRIPT_DIR%win-env\.bat"|win-env\.bat)') {
    throw "$($file.Name) does not load win-env.bat"
  }
}

$startText = Get-Content -LiteralPath (Join-Path $windowsDir "win-start.bat") -Raw -Encoding UTF8
if ($startText -match "npm run build") {
  throw "win-start.bat must not run npm run build in the release package path"
}
if ($startText -notmatch "dist\\index\.js") {
  throw "win-start.bat must start dist\index.js"
}
if ($startText -notmatch "npm install --omit=dev") {
  throw "win-start.bat must install production dependencies only"
}
if ($startText -notmatch "netstat -ano" -or $startText -notmatch "LISTENING") {
  throw "win-start.bat must check whether port 15721 is already in use with cmd-native netstat"
}
if ($startText -notmatch "ErrorActionPreference='Stop'") {
  throw "win-start.bat must make PowerShell process start fail on script errors"
}

$stopText = Get-Content -LiteralPath (Join-Path $windowsDir "win-stop.bat") -Raw -Encoding UTF8
if ($stopText -notmatch "win-stop-localproxy\.ps1") {
  throw "win-stop.bat must delegate process cleanup to win-stop-localproxy.ps1"
}

$stopHelperText = Get-Content -LiteralPath (Join-Path $windowsDir "win-stop-localproxy.ps1") -Raw -Encoding UTF8
if ($stopHelperText -notmatch "Get-CimInstance" -or $stopHelperText -notmatch "dist" -or $stopHelperText -notmatch "netstat") {
  throw "win-stop-localproxy.ps1 must clean stale LocalProxy node processes and verify the port"
}

$envText = Get-Content -LiteralPath (Join-Path $windowsDir "win-env.bat") -Raw -Encoding UTF8
if ($envText -notmatch [regex]::Escape("C:\LocalProxyNode")) {
  throw "win-env.bat must support C:\LocalProxyNode"
}

$smokeText = Get-Content -LiteralPath (Join-Path $windowsDir "win-smoke-test.bat") -Raw -Encoding UTF8
foreach ($required in @("/admin/export/cc-switch", "authJsonSnippet", "configTomlSnippet", "/v1/responses", "/v1/chat/completions")) {
  if ($smokeText -notmatch [regex]::Escape($required)) {
    throw "win-smoke-test.bat must check $required"
  }
}
foreach ($forbidden in @("/admin/export/codex", "/v1/models")) {
  if ($smokeText -match [regex]::Escape($forbidden)) {
    throw "win-smoke-test.bat must not include $forbidden"
  }
}
if ($smokeText -match 'model"\s*:\s*"localproxy-default"') {
  throw 'win-smoke-test.bat must not request localproxy-default'
}

Write-Host "Windows release checks passed."
