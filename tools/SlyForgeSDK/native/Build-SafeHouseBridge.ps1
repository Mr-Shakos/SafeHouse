param([string] $SafeHouse = (Join-Path $PSScriptRoot '../../..'))

$ErrorActionPreference = 'Stop'
$SafeHouse = (Resolve-Path -LiteralPath $SafeHouse).Path
$worldSource = Join-Path $SafeHouse 'editor/core/world.cpp'
if (!(Test-Path -LiteralPath $worldSource -PathType Leaf)) { throw "SafeHouse-editorbron ontbreekt: $worldSource" }

$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio/Installer/vswhere.exe'
$install = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (!$install) { throw 'MSVC C++ Build Tools ontbreekt.' }

$dev = Join-Path $install 'Common7/Tools/VsDevCmd.bat'
$output = Join-Path $PSScriptRoot 'SafeHouseBridge/bin'
$null = New-Item -ItemType Directory -Force -Path $output
$build = Join-Path $output 'build.cmd'
$source = Join-Path $PSScriptRoot 'SafeHouseBridge/world_bridge.cpp'
$dll = Join-Path $output 'SlySafeHouseBridge.dll'
@"
@echo off
call "$dev" -arch=x64 -host_arch=x64 >nul
if errorlevel 1 exit /b 1
cd /d "$output"
cl /nologo /std:c++20 /utf-8 /EHsc /O2 /MT /LD /DNOMINMAX /I"$SafeHouse\editor\core" /I"$SafeHouse\Libraries\include" "$source" "$worldSource" /link /OUT:"$dll"
"@ | Set-Content -LiteralPath $build -Encoding ascii
& $build
if ($LASTEXITCODE -ne 0) { throw 'Bouwen van de SafeHouse-bridge is mislukt.' }
Get-Item -LiteralPath $dll
