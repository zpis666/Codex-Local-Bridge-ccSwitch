param(
  [ValidateSet("check", "package", "start", "deploy", "test", "collect", "stop", "full")]
  [string]$Mode = "full",
  [string]$ConfigPath = (Join-Path $PSScriptRoot "vm-config.local.json")
)

$ErrorActionPreference = "Stop"

function Read-VmConfig {
  if (-not (Test-Path -LiteralPath $ConfigPath)) {
    $example = Join-Path $PSScriptRoot "vm-config.example.json"
    throw "Missing config: $ConfigPath. Copy $example to vm-config.local.json and fill vmxPath, guestUsername, guestPassword."
  }

  $config = Get-Content -LiteralPath $ConfigPath -Raw | ConvertFrom-Json
  foreach ($key in @("vmrunPath", "vmxPath", "guestUsername", "guestPassword", "guestWorkDir", "releaseZip", "hostLogDir")) {
    if (-not $config.$key) {
      throw "Missing required config key: $key"
    }
  }

  $repoRoot = Split-Path -Parent $PSScriptRoot
  if ($config.releaseZip -eq "__AUTO_WINDOWS_RELEASE_ZIP__") {
    $config.releaseZip = Join-Path $repoRoot "release\localproxy-windows10-vm.zip"
  }
  if ($config.hostLogDir -eq "__AUTO_HOST_LOG_DIR__") {
    $config.hostLogDir = Join-Path $repoRoot "vm-logs"
  }

  if (-not (Test-Path -LiteralPath $config.vmrunPath)) {
    throw "vmrun.exe not found: $($config.vmrunPath)"
  }

  if (-not (Test-Path -LiteralPath $config.vmxPath)) {
    throw "VMX not found: $($config.vmxPath)"
  }

  return $config
}

function Invoke-Vmrun {
  param(
    [Parameter(Mandatory=$true)] [object]$Config,
    [Parameter(Mandatory=$true)] [string[]]$VmrunArgs,
    [switch]$AllowFail
  )

  $output = & $Config.vmrunPath @VmrunArgs 2>&1
  $exitCode = $LASTEXITCODE
  if ($exitCode -ne 0 -and -not $AllowFail) {
    throw "vmrun failed ($exitCode): $($VmrunArgs -join ' ')`n$output"
  }
  return [pscustomobject]@{
    ExitCode = $exitCode
    Output = ($output -join [Environment]::NewLine)
  }
}

function Invoke-GuestPowerShell {
  param(
    [Parameter(Mandatory=$true)] [object]$Config,
    [Parameter(Mandatory=$true)] [string]$Command,
    [string]$Label = "guest command"
  )

  Write-Host "Guest: $Label"
  Invoke-Vmrun -Config $Config -VmrunArgs @(
    "-T", "ws",
    "-gu", [string]$Config.guestUsername,
    "-gp", [string]$Config.guestPassword,
    "runScriptInGuest",
    [string]$Config.vmxPath,
    "C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe",
    $Command
  ) | Out-Null
}

function Build-Release {
  Write-Host "Host: installing dependencies if needed"
  if (-not (Test-Path -LiteralPath (Join-Path (Split-Path -Parent $PSScriptRoot) "node_modules"))) {
    npm install
  }

  Write-Host "Host: building project"
  npm run build

  Write-Host "Host: packaging release"
  & (Join-Path $PSScriptRoot "package-release.ps1")
}

function Start-GuestVm {
  param([Parameter(Mandatory=$true)] [object]$Config)

  $running = Invoke-Vmrun -Config $Config -VmrunArgs @("list")
  if ($running.Output -like "*$($Config.vmxPath)*") {
    Write-Host "VM is already running."
  } else {
    Write-Host "Starting VM..."
    Invoke-Vmrun -Config $Config -VmrunArgs @("start", [string]$Config.vmxPath, "nogui") | Out-Null
  }

  Write-Host "Waiting for VMware Tools..."
  for ($i = 1; $i -le 60; $i++) {
    $tools = Invoke-Vmrun -Config $Config -VmrunArgs @("checkToolsState", [string]$Config.vmxPath) -AllowFail
    if ($tools.Output -match "running|installed") {
      $guestProbe = Invoke-Vmrun -Config $Config -VmrunArgs @(
        "-T", "ws",
        "-gu", [string]$Config.guestUsername,
        "-gp", [string]$Config.guestPassword,
        "listProcessesInGuest",
        [string]$Config.vmxPath
      ) -AllowFail

      if ($guestProbe.ExitCode -eq 0 -and $guestProbe.Output -match "Process list:") {
        Write-Host "Guest operations are ready."
        return
      }
    }
    Start-Sleep -Seconds 5
  }

  throw "VMware guest operations did not become ready. Check VMware Tools, guest login state, and VIX connectivity."
}

function Deploy-Release {
  param([Parameter(Mandatory=$true)] [object]$Config)

  if (-not (Test-Path -LiteralPath $Config.releaseZip)) {
    throw "Release zip not found: $($Config.releaseZip). Run Mode=package first."
  }

  $guestDir = [string]$Config.guestWorkDir
  $hostStagingDir = "C:\LocalProxyHostStaging"
  $hostStagingZip = Join-Path $hostStagingDir "localproxy-windows10-vm.zip"
  $extractStamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $hostExtractDir = Join-Path $hostStagingDir "localproxy-windows10-vm-$extractStamp"
  New-Item -ItemType Directory -Path $hostStagingDir -Force | Out-Null
  Copy-Item -LiteralPath $Config.releaseZip -Destination $hostStagingZip -Force
  New-Item -ItemType Directory -Path $hostExtractDir -Force | Out-Null
  Expand-Archive -LiteralPath $hostStagingZip -DestinationPath $hostExtractDir -Force

  Stop-GuestLocalProxy -Config $Config

  Invoke-GuestPowerShell -Config $Config -Label "prepare guest directory" -Command @"
`$dir = '$guestDir'
if (Test-Path `$dir) { Remove-Item -LiteralPath `$dir -Recurse -Force }
"@

  Invoke-Vmrun -Config $Config -AllowFail -VmrunArgs @(
    "-T", "ws",
    "-gu", [string]$Config.guestUsername,
    "-gp", [string]$Config.guestPassword,
    "createDirectoryInGuest",
    [string]$Config.vmxPath,
    $guestDir
  ) | Out-Null

  Write-Host "Copying extracted release to guest..."
  Copy-DirectoryToGuest -Config $Config -HostDir $hostExtractDir -GuestDir $guestDir

  Invoke-Vmrun -Config $Config -VmrunArgs @(
    "-T", "ws",
    "-gu", [string]$Config.guestUsername,
    "-gp", [string]$Config.guestPassword,
    "fileExistsInGuest",
    [string]$Config.vmxPath,
    "$guestDir\win-start.bat"
  ) | Out-Null
}

function Copy-DirectoryToGuest {
  param(
    [Parameter(Mandatory=$true)] [object]$Config,
    [Parameter(Mandatory=$true)] [string]$HostDir,
    [Parameter(Mandatory=$true)] [string]$GuestDir
  )

  $directories = Get-ChildItem -LiteralPath $HostDir -Directory -Recurse
  foreach ($directory in $directories) {
    $relative = $directory.FullName.Substring($HostDir.Length).TrimStart("\")
    $guestPath = Join-Path $GuestDir $relative
    $guestPath = $guestPath -replace "/", "\"
    Invoke-Vmrun -Config $Config -AllowFail -VmrunArgs @(
      "-T", "ws",
      "-gu", [string]$Config.guestUsername,
      "-gp", [string]$Config.guestPassword,
      "createDirectoryInGuest",
      [string]$Config.vmxPath,
      $guestPath
    ) | Out-Null
  }

  $files = Get-ChildItem -LiteralPath $HostDir -File -Recurse
  foreach ($file in $files) {
    $relative = $file.FullName.Substring($HostDir.Length).TrimStart("\")
    $guestPath = Join-Path $GuestDir $relative
    $guestPath = $guestPath -replace "/", "\"
    Invoke-Vmrun -Config $Config -VmrunArgs @(
      "-T", "ws",
      "-gu", [string]$Config.guestUsername,
      "-gp", [string]$Config.guestPassword,
      "copyFileFromHostToGuest",
      [string]$Config.vmxPath,
      [string]$file.FullName,
      $guestPath
    ) | Out-Null
  }
}

function Run-GuestTests {
  param([Parameter(Mandatory=$true)] [object]$Config)

  $guestDir = [string]$Config.guestWorkDir
  $hostStagingDir = "C:\LocalProxyHostStaging"
  $hostScript = Join-Path $hostStagingDir "run-localproxy-tests.ps1"
  $guestScript = "$guestDir\run-localproxy-tests.ps1"
  New-Item -ItemType Directory -Path $hostStagingDir -Force | Out-Null

  @'
$ErrorActionPreference = "Stop"
$dir = "C:\LocalProxyTest"
$nodeDir = "C:\LocalProxyNode"
if (Test-Path $nodeDir) {
  $env:Path = "$nodeDir;" + $env:Path
}
$data = Join-Path $dir "data"
New-Item -ItemType Directory -Path $data -Force | Out-Null
$log = Join-Path $data "automation.log"
"automation started" | Set-Content -Path $log -Encoding ascii
Set-Location $dir
$env:LOCALPROXY_AUTO = "1"
"resetting config for release smoke" | Add-Content -Path $log -Encoding ascii
Remove-Item -LiteralPath (Join-Path $data "config.json") -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath (Join-Path $data "config.backup.json") -Force -ErrorAction SilentlyContinue
"running win-stop" | Add-Content -Path $log -Encoding ascii
cmd.exe /c "win-stop.bat > data\automation-win-stop.log 2>&1"
"win-stop exit $LASTEXITCODE" | Add-Content -Path $log -Encoding ascii
"running win-start" | Add-Content -Path $log -Encoding ascii
cmd.exe /c "win-start.bat > data\automation-win-start.log 2>&1"
if ($LASTEXITCODE -ne 0) { throw "win-start.bat failed. See automation-win-start.log." }
"win-start exit 0" | Add-Content -Path $log -Encoding ascii
"running win-status" | Add-Content -Path $log -Encoding ascii
cmd.exe /c "win-status.bat > data\automation-win-status.log 2>&1"
if ($LASTEXITCODE -ne 0) { throw "win-status.bat failed. See automation-win-status.log." }
"win-status exit 0" | Add-Content -Path $log -Encoding ascii
"running win-doctor" | Add-Content -Path $log -Encoding ascii
cmd.exe /c "win-doctor.bat > data\automation-win-doctor.log 2>&1"
if ($LASTEXITCODE -ne 0) { throw "win-doctor.bat failed. See automation-win-doctor.log." }
"win-doctor exit 0" | Add-Content -Path $log -Encoding ascii
"running win-smoke-test" | Add-Content -Path $log -Encoding ascii
cmd.exe /c "win-smoke-test.bat > data\automation-win-smoke-test.log 2>&1"
if ($LASTEXITCODE -ne 0) { throw "win-smoke-test.bat failed. See automation-win-smoke-test.log." }
"win-smoke-test exit 0" | Add-Content -Path $log -Encoding ascii
Invoke-RestMethod "http://127.0.0.1:15721/healthz" | ConvertTo-Json -Depth 5 | Out-File -FilePath (Join-Path $data "automation-healthz.json") -Encoding ascii
$ccSwitchExport = Invoke-RestMethod "http://127.0.0.1:15721/admin/export/cc-switch"
if (-not $ccSwitchExport.authJsonSnippet) { throw "authJsonSnippet missing from /admin/export/cc-switch" }
if (-not $ccSwitchExport.configTomlSnippet) { throw "configTomlSnippet missing from /admin/export/cc-switch" }
$ccSwitchExport | ConvertTo-Json -Depth 8 | Out-File -FilePath (Join-Path $data "automation-cc-switch-export.json") -Encoding ascii
Invoke-RestMethod "http://127.0.0.1:15721/v1/responses" -Method Post -ContentType "application/json" -Body '{"model":"deepseek-v4-flash","stream":false}' | ConvertTo-Json -Depth 8 | Out-File -FilePath (Join-Path $data "automation-responses-probe.json") -Encoding ascii
@{
  model = "deepseek-v4-flash"
  stream = $false
  input = @(
    @{
      role = "developer"
      content = "Always answer briefly."
    },
    @{
      role = "user"
      content = "hello"
    }
  )
} | ConvertTo-Json -Depth 8 | Set-Content -Path (Join-Path $data "automation-responses-live-body.json") -Encoding ascii
Invoke-RestMethod "http://127.0.0.1:15721/v1/responses" -Method Post -ContentType "application/json" -Body (Get-Content -Path (Join-Path $data "automation-responses-live-body.json") -Raw) | ConvertTo-Json -Depth 8 | Out-File -FilePath (Join-Path $data "automation-responses-live.json") -Encoding ascii
Invoke-RestMethod "http://127.0.0.1:15721/v1/chat/completions" -Method Post -ContentType "application/json" -Body '{"model":"deepseek-v4-flash","messages":[]}' | ConvertTo-Json -Depth 8 | Out-File -FilePath (Join-Path $data "automation-chat-probe.json") -Encoding ascii
"automation completed" | Add-Content -Path $log -Encoding ascii
'@ | Set-Content -LiteralPath $hostScript -Encoding ascii

  Invoke-Vmrun -Config $Config -VmrunArgs @(
    "-T", "ws",
    "-gu", [string]$Config.guestUsername,
    "-gp", [string]$Config.guestPassword,
    "copyFileFromHostToGuest",
    [string]$Config.vmxPath,
    [string]$hostScript,
    $guestScript
  ) | Out-Null

  Write-Host "Guest: start LocalProxy and run smoke checks"
  Invoke-Vmrun -Config $Config -VmrunArgs @(
    "-T", "ws",
    "-gu", [string]$Config.guestUsername,
    "-gp", [string]$Config.guestPassword,
    "runProgramInGuest",
    [string]$Config.vmxPath,
    "C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe",
    "-ExecutionPolicy",
    "Bypass",
    "-File",
    $guestScript
  ) | Out-Null
}

function Copy-LogsToHost {
  param([Parameter(Mandatory=$true)] [object]$Config)

  New-Item -ItemType Directory -Path $Config.hostLogDir -Force | Out-Null
  $timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $hostZip = Join-Path $Config.hostLogDir "localproxy-vm-logs-$timestamp.zip"
  $hostStagingDir = "C:\LocalProxyHostStaging"
  $hostStagingZip = Join-Path $hostStagingDir "localproxy-vm-logs-latest.zip"
  $guestDir = [string]$Config.guestWorkDir
  $guestZip = "$guestDir\data\localproxy-logs-latest.zip"
  New-Item -ItemType Directory -Path $hostStagingDir -Force | Out-Null
  if (Test-Path -LiteralPath $hostStagingZip) {
    Remove-Item -LiteralPath $hostStagingZip -Force
  }

  $hostScript = Join-Path $hostStagingDir "collect-localproxy-logs.ps1"
  $guestScript = "$guestDir\collect-localproxy-logs.ps1"
  @'
$ErrorActionPreference = "Stop"
try {
  $dir = "C:\LocalProxyTest"
  $data = Join-Path $dir "data"
  New-Item -ItemType Directory -Path $data -Force | Out-Null
  $latest = Join-Path $data "localproxy-logs-latest.zip"
  $snapshot = Join-Path $data "collect-snapshot"
  if (Test-Path $latest) { Remove-Item -LiteralPath $latest -Force }
  if (Test-Path $snapshot) { Remove-Item -LiteralPath $snapshot -Recurse -Force }
  New-Item -ItemType Directory -Path $snapshot -Force | Out-Null
  $files = Get-ChildItem $data -File | Where-Object { $_.Name -ne "localproxy-logs-latest.zip" }
  if (-not $files) {
    "no log files" | Set-Content -Path (Join-Path $data "collect-empty.log") -Encoding ascii
    $files = Get-ChildItem $data -File | Where-Object { $_.Name -ne "localproxy-logs-latest.zip" }
  }
  foreach ($file in $files) {
    Copy-Item -LiteralPath $file.FullName -Destination (Join-Path $snapshot $file.Name) -Force -ErrorAction SilentlyContinue
  }
  Compress-Archive -Path (Join-Path $snapshot "*") -DestinationPath $latest -Force
  Remove-Item -LiteralPath $snapshot -Recurse -Force
} catch {
  $_ | Out-String | Set-Content -Path "C:\LocalProxyTest\data\collect-error.log" -Encoding ascii
  exit 1
}
'@ | Set-Content -LiteralPath $hostScript -Encoding ascii

  Invoke-Vmrun -Config $Config -VmrunArgs @(
    "-T", "ws",
    "-gu", [string]$Config.guestUsername,
    "-gp", [string]$Config.guestPassword,
    "copyFileFromHostToGuest",
    [string]$Config.vmxPath,
    [string]$hostScript,
    $guestScript
  ) | Out-Null

  Write-Host "Guest: create latest log zip"
  Invoke-Vmrun -Config $Config -VmrunArgs @(
    "-T", "ws",
    "-gu", [string]$Config.guestUsername,
    "-gp", [string]$Config.guestPassword,
    "runProgramInGuest",
    [string]$Config.vmxPath,
    "C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe",
    "-NoProfile",
    "-ExecutionPolicy",
    "Bypass",
    "-File",
    $guestScript
  ) | Out-Null

  Write-Host "Copying logs to host..."
  Invoke-Vmrun -Config $Config -VmrunArgs @(
    "-T", "ws",
    "-gu", [string]$Config.guestUsername,
    "-gp", [string]$Config.guestPassword,
    "copyFileFromGuestToHost",
    [string]$Config.vmxPath,
    $guestZip,
    $hostStagingZip
  ) | Out-Null

  Copy-Item -LiteralPath $hostStagingZip -Destination $hostZip -Force
  Write-Host "Logs copied: $hostZip"
}

function Stop-GuestLocalProxy {
  param([Parameter(Mandatory=$true)] [object]$Config)

  $guestDir = [string]$Config.guestWorkDir
  $hostStagingDir = "C:\LocalProxyHostStaging"
  $hostScript = Join-Path $hostStagingDir "stop-localproxy.ps1"
  $guestScript = "$guestDir\stop-localproxy.ps1"
  New-Item -ItemType Directory -Path $hostStagingDir -Force | Out-Null

  @"
`$ErrorActionPreference = "Continue"
`$dir = "$guestDir"
`$env:LOCALPROXY_AUTO = "1"
if (Test-Path "`$dir\win-stop.bat") {
  Set-Location `$dir
  cmd.exe /c win-stop.bat
}
`$portPids = @(Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 15721 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess)
`$cmdPids = @(Get-CimInstance Win32_Process -Filter "name = 'node.exe'" | Where-Object { `$_.CommandLine -match 'dist[\\/]+index\.js' } | Select-Object -ExpandProperty ProcessId)
@(`$portPids + `$cmdPids) | Where-Object { `$_ } | Sort-Object -Unique | ForEach-Object { Stop-Process -Id `$_ -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 1
"@ | Set-Content -LiteralPath $hostScript -Encoding ascii

  Invoke-Vmrun -Config $Config -AllowFail -VmrunArgs @(
    "-T", "ws",
    "-gu", [string]$Config.guestUsername,
    "-gp", [string]$Config.guestPassword,
    "createDirectoryInGuest",
    [string]$Config.vmxPath,
    $guestDir
  ) | Out-Null

  Invoke-Vmrun -Config $Config -VmrunArgs @(
    "-T", "ws",
    "-gu", [string]$Config.guestUsername,
    "-gp", [string]$Config.guestPassword,
    "copyFileFromHostToGuest",
    [string]$Config.vmxPath,
    [string]$hostScript,
    $guestScript
  ) | Out-Null

  Write-Host "Guest: stop LocalProxy"
  Invoke-Vmrun -Config $Config -VmrunArgs @(
    "-T", "ws",
    "-gu", [string]$Config.guestUsername,
    "-gp", [string]$Config.guestPassword,
    "runProgramInGuest",
    [string]$Config.vmxPath,
    "C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe",
    "-NoProfile",
    "-ExecutionPolicy",
    "Bypass",
    "-File",
    $guestScript
  ) | Out-Null
}

$config = Read-VmConfig

switch ($Mode) {
  "check" {
    Write-Host "Config OK."
    Write-Host "VMX: $($config.vmxPath)"
    Write-Host "Guest dir: $($config.guestWorkDir)"
  }
  "package" {
    Build-Release
  }
  "start" {
    Start-GuestVm -Config $config
  }
  "deploy" {
    Start-GuestVm -Config $config
    Deploy-Release -Config $config
  }
  "test" {
    Start-GuestVm -Config $config
    Run-GuestTests -Config $config
  }
  "collect" {
    Start-GuestVm -Config $config
    Copy-LogsToHost -Config $config
  }
  "stop" {
    Start-GuestVm -Config $config
    Stop-GuestLocalProxy -Config $config
  }
  "full" {
    Build-Release
    Start-GuestVm -Config $config
    Deploy-Release -Config $config
    Run-GuestTests -Config $config
    Copy-LogsToHost -Config $config
  }
}
