$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root "dist"
$out = Join-Path $root "release"
$zip = Join-Path $out "ember-release.zip"
$setupProj = Join-Path $root "installer\EmberSetup.csproj"
$configSrc = Join-Path $root "installer\install-config.json"

Write-Host "==> Check game files..."
$exe = Get-ChildItem $dist -Filter "*.exe" | Select-Object -First 1
if (-not $exe) { throw "Game exe not found in dist. Publish the game first." }
$www = Join-Path $dist "wwwroot"
if (-not (Test-Path $www)) { throw "Missing dist\wwwroot" }

Write-Host "==> Build installer..."
$env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
$setupOut = Join-Path $out "setup-build"
dotnet publish $setupProj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:EnableCompressionInSingleFile=true -o $setupOut
if ($LASTEXITCODE -ne 0) { throw "Installer build failed" }

Write-Host "==> Zip game package..."
New-Item -ItemType Directory -Force -Path $out | Out-Null
if (Test-Path $zip) { Remove-Item $zip -Force }

$tempPack = Join-Path $env:TEMP ("ember-pack-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force -Path $tempPack | Out-Null
Copy-Item (Join-Path $dist "*") $tempPack -Recurse -Force
Get-ChildItem $tempPack -Filter "*.xml" -Recurse | Remove-Item -Force
Compress-Archive -Path (Join-Path $tempPack "*") -DestinationPath $zip -Force
Remove-Item $tempPack -Recurse -Force

Write-Host "==> Assemble release folder..."
$final = Join-Path $out "distribute"
if (Test-Path $final) { Remove-Item $final -Recurse -Force }
New-Item -ItemType Directory -Force -Path $final | Out-Null

$setupExe = Get-ChildItem $setupOut -Filter "*.exe" | Select-Object -First 1
if (-not $setupExe) { throw "Installer exe not found" }

Copy-Item $setupExe.FullName (Join-Path $final "EmberSetup.exe") -Force
Copy-Item $zip (Join-Path $final "ember-release.zip") -Force
Copy-Item $configSrc (Join-Path $final "install-config.json") -Force

$readme = @"
Ember Realm Setup
=================

Offline:
  Run EmberSetup.exe in this folder.
  It will install using ember-release.zip next to it.

Online:
  1. Upload ember-release.zip to a host / GitHub Release / cloud drive direct link
  2. Edit install-config.json and set downloadUrl
  3. Send EmberSetup.exe + install-config.json to users

Install path: %LocalAppData%\EmberDuel
"@
Set-Content -Path (Join-Path $final "README.txt") -Value $readme -Encoding UTF8

Write-Host ""
Write-Host "Done. Folder to share:"
Write-Host $final
Get-ChildItem $final | Format-Table Name, Length
