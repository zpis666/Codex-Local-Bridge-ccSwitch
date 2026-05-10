$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$candidateRoot = Join-Path $scriptDir "..\.."
if ((Test-Path -LiteralPath (Join-Path $candidateRoot "package.json")) -and (Test-Path -LiteralPath (Join-Path $candidateRoot "src"))) {
  $root = (Resolve-Path -LiteralPath $candidateRoot).Path
} else {
  $root = $scriptDir
}
$dataDir = Join-Path $root "data"
$pidPath = Join-Path $dataDir "localproxy.pid"
$port = 15721

if (Test-Path -LiteralPath $pidPath) {
  $rawPid = Get-Content -LiteralPath $pidPath -ErrorAction SilentlyContinue | Select-Object -First 1
  $pidValue = 0
  if ([int]::TryParse([string]$rawPid, [ref]$pidValue) -and $pidValue -gt 0) {
    Stop-Process -Id $pidValue -Force -ErrorAction SilentlyContinue
  }
  Remove-Item -LiteralPath $pidPath -Force -ErrorAction SilentlyContinue
}

$nodeProcesses = Get-CimInstance Win32_Process -Filter "name = 'node.exe'" |
  Where-Object { $_.CommandLine -match 'dist[\\/]index\.js' }

foreach ($process in $nodeProcesses) {
  Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
}

for ($attempt = 1; $attempt -le 15; $attempt++) {
  $listening = cmd.exe /c "netstat -ano | findstr /R /C:"":$port .*LISTENING"""
  if ($LASTEXITCODE -ne 0 -or -not $listening) {
    Write-Host "LocalProxy stopped."
    exit 0
  }
  Start-Sleep -Seconds 1
}

Write-Host "LocalProxy stop requested, but port $port is still in use."
Write-Host "Restart Windows if this keeps happening."
exit 1
