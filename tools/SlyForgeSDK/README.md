# SlyForge SDK

SlyForge SDK is a standalone native Windows editor for Sly 3 mods. It lives alongside SafeHouse and can be built and started without launching the game. The editor keeps scene placements, GLB assets and source files in a `.slyn` project. Its texture pack exporter creates SafeHouse packages. Game preview and playtest use a separately installed copy of Sly 3. [Inside SafeHouse’s package format](../../docs/MODDING.md)

## Build on Windows x64

Install the .NET 9 SDK and Visual Studio Build Tools with **Desktop development with C++**. Run these commands from the root of the SafeHouse checkout.

```powershell
Set-Location .\tools\SlyForgeSDK
& .\native\Build-SafeHouseBridge.ps1
dotnet build .\native\SlySdk.sln -c Release
& .\native\SlySdk.Native\bin\Release\net9.0-windows\SlySdk.exe
```

The bridge builds against `editor/core/world.cpp` in the enclosing SafeHouse checkout and supplies the original world index to the SDK. It needs no game data to build. The managed SDK can also build without the bridge. Reading original world records in the SDK requires the bridge and an installed SafeHouse Sly 3 game.

Open [native/SlySdk.sln](native/SlySdk.sln) in Visual Studio if you prefer to develop in the IDE. Build the bridge first to include world indexing in the application output.

## Build the standalone installer

Install NSIS, then run this command from `tools/SlyForgeSDK`. The output is a Windows setup executable in `release/native` within this folder. The installer registers `.slyn` and includes the required .NET runtime.

```powershell
& .\native\Build-Installer.ps1 -MakeNsis 'C:\Program Files (x86)\NSIS\makensis.exe'
```

## Work on a mod

- Start with the Harbor project in the SDK to try the bundled GLB sample assets.
- Connect an installed Sly 3 game to inspect original maps and objects. Build compatible SafeHouse overlays from the supported tools and test them on your installation.
- Save a `.slyn` for later editing. For an in-game texture replacement, use the separate texture pack export and test it with a compatible SafeHouse build.

The design-kit samples are original demo assets. This folder contains no original game data. For an optional catalog of assets from your own PAL installation, follow the Models guide and use the local Python and C++ tools. [English handbook](src/help/SDK.en.md) · [Nederlandstalige handleiding](src/help/SDK.nl.md) · [Design-kit provenance](docs/SlyForge-Design-Kit/README.md)
