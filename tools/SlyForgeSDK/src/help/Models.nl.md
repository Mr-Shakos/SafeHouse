# Modellen, personages en voertuigen

De native Windows-versie van Sly SDK opent zelfstandige glTF 2.0-bestanden (`.glb`). Je bekijkt geometrie, UV's en albedo in de assetbibliotheek en plaatst modellen in een bewerkbare projectscène. De SDK bewaart de GLB en zijn plaatsing in je `.slyn`. Voor een nieuw speelbaar personage, voertuig of object in Sly 3 is een afzonderlijke koppeling met de SafeHouse-runtime nodig.

## Begin met de havendemo

1. Kies **Bestand → Nieuw project…** en selecteer **Oefenscène**. Bewaar het project als `Harbor.slyn`.
2. Selecteer in **Werelden → Projectscène** de **Wooden crate**. Verplaats de kist langs X, draai haar om de verticale Y-as of pas de uniforme schaal aan. Bevestig wijzigingen in de inspector met **Pas toe**. Met **Kader alles** zet je de hele opstelling weer in beeld.
3. Kies **Assets → GLB-modellen**. Selecteer een tegel en bekijk het model, de afmetingen, materialen en eventueel het UV-raster. Gebruik **Voeg toe aan scène** om bijvoorbeeld een tweede **wooden-barrel** in de projectscène te plaatsen.
4. Sla op met **Ctrl+S** en open het project opnieuw om de plaatsen te controleren. De demo heeft zeven plaatsingen uit zes originele voorbeeldmodellen van de ontwerpkit. De kit bevat ook losse PNG's. De meegeleverde GLB's hebben eenvoudige materiaalkleuren en bevatten geen UV's of armaturen.

## Van Blender naar de SDK

1. Open je eigen model in Blender of begin met `docs/SlyForge-Design-Kit/assets/models/hanging-banner.glb` uit de SDK-bronmap. Pas de vorm in **Edit Mode** aan. Geef een getextureerd model een UV-layout en verbind een PNG of JPEG via **Image Texture** met **Base Color** van **Principled BSDF**. De ontwerpkit heeft hiervoor bijvoorbeeld `purple-fabric-albedo.png`. Sla die afbeelding bij je Blender-project op.
2. Selecteer het model en, als je model een rig heeft, de bijbehorende armature. Kies **File → Export → glTF 2.0**, **glTF Binary (.glb)** en **Selected Objects**. Houd de glTF-uitvoer op **+Y Up**. Controleer de schaal in meters en gebruik een ingebedde PNG of JPEG. Bewaar ook je `.blend` om de mesh, rig of materialen later te wijzigen. [Blender-handleiding voor glTF](https://docs.blender.org/manual/en/latest/addons/scene_gltf2.html)
3. Kies in de SDK **Tools → Importeer GLB…**. Een geslaagde import kopieert de originele GLB naar `assets/models/` in het project en plaatst hem op de oorsprong. Bekijk in de assetbibliotheek **Materiaal en UV** voor de albedo en **Onbelicht** voor een weergave zonder de previewbelichting. Gebruik **Wireframe** om de driehoeken te controleren.
4. Bewaar elke goedgekeurde versie met een duidelijke bestandsnaam. Als je de vorm of UV's in Blender wijzigt, exporteer je opnieuw en importeer je die versie als nieuw asset. Voor dezelfde plaatsing neem je de waarden uit de vorige scène-instantie over.

De GLB-preview leest de actieve glTF-scène en gebruikt de lokale knooppunttransformaties. Voor import in een project moeten de buffers en afbeeldingen in het GLB-bestand zitten. De limiet voor een GLB is 128 MB. [Native GLB-lezer](../../native/SlySdk.Native/GltfModels.cs) · [glTF 2.0-specificatie](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html)

## Skeletten en personages

Bewaar in Blender de armature, skin weights en animatieclips samen met de mesh. Geef clips en joints stabiele namen. Houd bij het aanpassen van een model dat al een rig heeft de bestaande jointhiërarchie en de rusthouding aan. Controleer daarna in Blender of de gewijzigde mesh goed vervormt tijdens een clip.

Open een model met een rig in **Assets** en kies **Skelet**. Selecteer een bot, wijzig de lokale X-, Y- of Z-coördinaat en kies **Pas botpositie toe**. De SDK vervormt de preview met de gewichten en bindmatrices uit het model en bewaart de wijziging in je projectkopie. Kies **Exporteer model als GLB…** om de kopie in Blender te openen. Het afspelen en bewerken van animatieclips gebeurt in Blender. Voor speelbare Sly 3-animaties is ondersteuning in de game nodig.

Voor inspectie van een eigen PAL-installatie gebruikt de SDK bovendien de lokale catalogus in `%LOCALAPPDATA%/SlyModTools/PAL Catalog`. De voorbereidende tool `Build-LocalPalCatalog.ps1` vereist lokale SafeHouse- en Sly3Recomp-bronnen, de eigen PAL-data, MSVC en de lokale Python-textuurdecoders. Bij een gevulde catalogus verschijnen Bentley, Murray en Doberman Guard onder **GLB-modellen**. Bentley's lokale GLTF bevat de geëxporteerde ASEG 535-clip. Doberman toont het lichaam en gezicht met de oorspronkelijke oogtextuur op haar startframe. De WPF-weergave toont beide statisch. Deze lokale GLTF-catalogusbestanden zijn bedoeld voor inspectie. De installer levert voorbeeldmodellen uit de ontwerpkit. [Lokale PAL-catalogus bouwen](../../tools/Build-LocalPalCatalog.ps1)

## Schepen, kanonnen en losse objecten

Maak je eerste eigen boot als een projectasset. Bouw in Blender de romp, het dek, de mast en twee kanonnen als aparte meshonderdelen. Zet de oorsprong van de romp op de gewenste plaatsingshoogte. Voor een afzonderlijk te bewegen kanon plaats je de oorsprong op zijn draaipunt en exporteer je het ook als aparte GLB. Importeer de romp en kanonnen afzonderlijk als je hun plaatsingen onafhankelijk wilt aanpassen in de SDK. Controleer de verhoudingen door ze naast de kist in de havendemo te zetten.

Open voor vergelijking **Werelden → Originele werelden** met een gekoppelde SafeHouse Sly 3-installatie. Zoek naar de piratenwerelden `p_ext`, `p_at_sea`, `p_dive` en `p_island_map` als die in je installatie staan. Open **Objecten** en filter op de naam, groep of klasse die de installatie weergeeft. Noteer de wereldcode, groep en object-ID van een bestaand schip. De index in de SDK is alleen-lezen.

In de SafeHouse-bron beschrijft `Sly3-Release/game/ship3.h` zeilschepen als klasse `0x58`. In `Sly3-Release/game/ship3.cpp` staan ook dekkanonnen, hun loopmondingen, besturing en gevechten. Roeiboten hebben een eigen klasse `0x53` in `Sly3-Release/game/rowboat3.h`. Een GLB-mesh uit je eigen project krijgt pas vaargedrag als een runtime-integratie het model verbindt met een passende gameklasse, objectreferenties, botsing en gedrag. Geef de visuele onderdelen duidelijke namen zodat je de juiste koppelingen later kunt controleren.

## Controleer wat je exporteert

**Build → Valideer project** controleert de Lua-/JSON-syntaxis en of de GLB's van de scène in het archief zitten. **Exporteer SDK-projectpakket** deelt het resultaat als ZIP met de SDK-bronbestanden en plaatsingen. Gebruik **Textures → Exporteer texturepack…** voor een door een passende SafeHouse Sly 3-build laadbare texturevervanging. [Modpakketformaat](../../docs/package-format.md) · [Materialen en texturepacks](./Shaders.nl.md)

Deze PowerShell-opdracht leest de objecten uit `Harbor.slyn`. Pas het pad aan naar de map waar je het project hebt opgeslagen.

```powershell
Add-Type -AssemblyName System.IO.Compression.FileSystem
$project = (Resolve-Path -LiteralPath '.\Harbor.slyn').Path
$archive = [IO.Compression.ZipFile]::OpenRead($project)
try {
    $reader = [IO.StreamReader]::new($archive.GetEntry('data/NativeScene.json').Open())
    try { $scene = $reader.ReadToEnd() | ConvertFrom-Json }
    finally { $reader.Dispose() }
    $scene | Select-Object Name, Asset, @{Name='Scale'; Expression={$_.Place.Scale}}
}
finally { $archive.Dispose() }
```

### Problemen oplossen

| Symptoom | Controle |
|---|---|
| Scène leeg na import | Kies **Kader alles**. Controleer of de Blender-export de gewenste mesh in de actieve scène bevat en driehoeksgeometrie exporteert. |
| GLB klaagt over een externe buffer of afbeelding | Exporteer als **glTF Binary (.glb)**. Gebruik ingebedde PNG's of JPEG's en houd het bestand onder 128 MB. |
| **Geen UV-coördinaten** of effen materiaal | Controleer de UV-layout, gekozen UV-set en **Base Color**-verbinding in Blender. De ongebruikte afbeeldingsbestanden uit de voorbeeldbibliotheek veranderen een GLB pas als je ze aan zijn materiaal koppelt. |
| Personage staat stil | Controleer de clip in Blender. De native SDK toont de bestaande statische geometrie. |
| Demo-asset laat zich niet als origineel schip gebruiken | Vergelijk model en objectklasse in de wereldindex. Voor varen, botsingen en kanongebruik moet de runtime het visuele model aan gameplay koppelen. |

## Een lokale PAL-mesh plaatsen

Kies **Assets → Meshes → Lokale PAL-meshexports**. Zoek op een modelnaam of wereldcode, bijvoorbeeld `v_door_apt` uit `v_ext`. Met **Voeg toe aan scène** maakt de SDK een GLB-kopie in je project, met de oriëntatie en schaal van de projectscène. De OBJ-bron blijft beschikbaar in de exportmap. Deze bron levert statische geometrie en eventuele UV’s. Voor speltexturen, geanimeerde rigs en vervanging in het originele level zijn afzonderlijke assets of SafeHouse-ondersteuning nodig.
