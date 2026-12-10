param(
    [string] $MakeNsis,
    [string] $SafeHouse = (Join-Path $PSScriptRoot '../../..'),
    [string] $OutputDirectory = (Join-Path $PSScriptRoot '../release/native')
)
$ErrorActionPreference = 'Stop'
$release = [IO.Path]::GetFullPath($OutputDirectory)
$project = Join-Path $PSScriptRoot 'SlySdk.Native/SlySdk.Native.csproj'
$version = ([xml](Get-Content -LiteralPath $project -Raw)).SelectSingleNode('/Project/PropertyGroup/Version').InnerText
$fileVersion = ([version]($version -split '[-+]', 2)[0]).ToString(3) + '.0'
$productName = if ($version -match '-alpha(?:\.|$)') { 'SlyForge SDK Alpha' } else { 'SlyForge SDK' }
$publish = Join-Path $release "publish-$version"
if (!$MakeNsis) {
    $normal = Get-Command makensis.exe -ErrorAction SilentlyContinue
    if ($normal) { $MakeNsis = $normal.Source }
    else {
        $bundled = Join-Path $env:LOCALAPPDATA 'electron-builder/Cache/nsis/nsis-3.0.4.1/makensis.exe'
        if (Test-Path -LiteralPath $bundled) { $MakeNsis = $bundled }
    }
}
if (!$MakeNsis) { throw 'Geef de locatie van makensis.exe met -MakeNsis op.' }

$bridgeDirectory = Join-Path $release 'bridge'
$bridge = & (Join-Path $PSScriptRoot 'Build-SafeHouseBridge.ps1') -SafeHouse $SafeHouse -OutputDirectory $bridgeDirectory
$artifacts = Join-Path $release 'build'
dotnet publish $project -c Release -r win-x64 --self-contained true --artifacts-path $artifacts -o $publish "-p:SafeHouseBridgePath=$($bridge.FullName)" --nologo
if ($LASTEXITCODE -ne 0) { throw 'Native publicatie mislukt.' }
$resolved = (Resolve-Path -LiteralPath $publish).Path
$base = (Resolve-Path -LiteralPath $release).Path + '\'
if (!$resolved.StartsWith($base, [StringComparison]::OrdinalIgnoreCase)) { throw 'Ongeldige publicatiemap.' }
$removeList = Join-Path $release 'uninstall-files.nsh'
$prefix = $resolved + '\'
$items = Get-ChildItem -LiteralPath $resolved -Recurse -Force
$lines = foreach ($file in $items | Where-Object { !$_.PSIsContainer }) {
    $name = $file.FullName.Substring($prefix.Length)
    if ($name -match '[\r\n"$`]') { throw "Onveilige installatiebestandsnaam: $name" }
    'Delete "$INSTDIR\' + $name + '"'
}
$lines += foreach ($folder in $items | Where-Object PSIsContainer | Sort-Object { $_.FullName.Length } -Descending) {
    $name = $folder.FullName.Substring($prefix.Length)
    if ($name -match '[\r\n"$`]') { throw "Onveilige installatiemap: $name" }
    'RMDir "$INSTDIR\' + $name + '"'
}
$lines | Set-Content -LiteralPath $removeList -Encoding ascii
$installer = Join-Path $release "Sly-SDK-$version-Setup.exe"
& $MakeNsis "/DPUBLISH=$publish" "/DREMOVE_LIST=$removeList" "/DOUTFILE=$installer" "/DVERSION=$version" "/DFILE_VERSION=$fileVersion" "/DPRODUCT_NAME=$productName" (Join-Path $PSScriptRoot 'installer.nsi')
if ($LASTEXITCODE -ne 0) { throw 'Installer build mislukt.' }
Get-Item -LiteralPath $installer
