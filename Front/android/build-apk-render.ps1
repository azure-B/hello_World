# 사용: .\build-apk-render.ps1 -ApiOrigin https://YOUR-SERVICE.onrender.com
param(
  [Parameter(Mandatory = $true)]
  [string]$ApiOrigin
)

$ErrorActionPreference = 'Stop'
$origin = $ApiOrigin.TrimEnd('/')
if ($origin -notmatch '^https://[^/]+$') {
  throw 'ApiOrigin must look like https://your-service.onrender.com (no path)'
}

$env:JAVA_HOME = 'C:\Program Files\Microsoft\jdk-17.0.21.103-hotspot'
$env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:Path"

Set-Location $PSScriptRoot
.\gradlew.bat assembleDebug "-PcampusApiOrigin=$origin" --no-daemon
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$apk = Join-Path $PSScriptRoot 'app\build\outputs\apk\debug\app-debug.apk'
$dest = Join-Path ([Environment]::GetFolderPath('Desktop')) 'baekseok-ai-debug.apk'
Copy-Item -Force $apk $dest
Write-Host "APK ready: $dest"
Write-Host "API: $origin/api"
