$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$linuxLaunchersDir = Join-Path $root "launchers\linux"
$windowsLaunchersDir = Join-Path $root "launchers\windows"
$quickstartDir = Join-Path $root "docs\quickstart"
$releaseDir = Join-Path $root "release"
$bundleDir = Join-Path $releaseDir "localproxy-ubuntu"
$archivePath = Join-Path $releaseDir "localproxy-ubuntu.zip"
$windowsBundleDir = Join-Path $releaseDir "localproxy-windows10-vm"
$windowsArchivePath = Join-Path $releaseDir "localproxy-windows10-vm.zip"

if (Test-Path $bundleDir) {
  Remove-Item -LiteralPath $bundleDir -Recurse -Force
}

if (Test-Path $archivePath) {
  Remove-Item -LiteralPath $archivePath -Force
}

if (Test-Path $windowsBundleDir) {
  Remove-Item -LiteralPath $windowsBundleDir -Recurse -Force
}

if (Test-Path $windowsArchivePath) {
  Remove-Item -LiteralPath $windowsArchivePath -Force
}

New-Item -ItemType Directory -Path $bundleDir | Out-Null
New-Item -ItemType Directory -Path (Join-Path $bundleDir "dist") | Out-Null
New-Item -ItemType Directory -Path (Join-Path $bundleDir "public") | Out-Null
New-Item -ItemType Directory -Path (Join-Path $bundleDir "data") | Out-Null

New-Item -ItemType Directory -Path $windowsBundleDir | Out-Null
New-Item -ItemType Directory -Path (Join-Path $windowsBundleDir "dist") | Out-Null
New-Item -ItemType Directory -Path (Join-Path $windowsBundleDir "public") | Out-Null
New-Item -ItemType Directory -Path (Join-Path $windowsBundleDir "data") | Out-Null

Copy-Item -LiteralPath (Join-Path $root "package.json") -Destination $bundleDir
Copy-Item -LiteralPath (Join-Path $root "package-lock.json") -Destination $bundleDir
Copy-Item -LiteralPath (Join-Path $root "README.md") -Destination $bundleDir
Copy-Item -LiteralPath (Join-Path $root ".gitignore") -Destination $bundleDir
Copy-Item -Path (Join-Path $root "dist\\*") -Destination (Join-Path $bundleDir "dist") -Recurse
Copy-Item -Path (Join-Path $root "public\\*") -Destination (Join-Path $bundleDir "public") -Recurse

Copy-Item -LiteralPath (Join-Path $root "package.json") -Destination $windowsBundleDir
Copy-Item -LiteralPath (Join-Path $root "package-lock.json") -Destination $windowsBundleDir
Copy-Item -LiteralPath (Join-Path $root "README.md") -Destination $windowsBundleDir
Copy-Item -LiteralPath (Join-Path $root ".gitignore") -Destination $windowsBundleDir
Copy-Item -Path (Join-Path $root "dist\\*") -Destination (Join-Path $windowsBundleDir "dist") -Recurse
Copy-Item -Path (Join-Path $root "public\\*") -Destination (Join-Path $windowsBundleDir "public") -Recurse

$linuxFiles = @(
  "localproxy-start.sh",
  "localproxy-stop.sh",
  "localproxy-status.sh",
  "localproxy-logs.sh",
  "localproxy-uninstall.sh",
  "localproxy-open-logs.sh"
)

foreach ($file in $linuxFiles) {
  Copy-Item -LiteralPath (Join-Path $linuxLaunchersDir $file) -Destination $bundleDir
}

Copy-Item -LiteralPath (Join-Path $quickstartDir "QUICKSTART.txt") -Destination $bundleDir

$windowsFiles = @(
  "win-env.bat",
  "win-stop-localproxy.ps1",
  "win-start.bat",
  "win-status.bat",
  "win-logs.bat",
  "win-doctor.bat",
  "win-smoke-test.bat",
  "win-collect-logs.bat",
  "win-stop.bat",
  "win-uninstall.bat"
)

foreach ($file in $windowsFiles) {
  Copy-Item -LiteralPath (Join-Path $windowsLaunchersDir $file) -Destination $windowsBundleDir
}

Copy-Item -LiteralPath (Join-Path $quickstartDir "QUICKSTART-WINDOWS.txt") -Destination $windowsBundleDir

Compress-Archive -Path (Join-Path $bundleDir "*") -DestinationPath $archivePath
Compress-Archive -Path (Join-Path $windowsBundleDir "*") -DestinationPath $windowsArchivePath
Write-Host "Release package created:"
Write-Host $archivePath
Write-Host $windowsArchivePath
