# Werelden en native mapwijzigingen

## Bewerk een origineel object vanuit Sly SDK

1. Kies **Sly 3 PAL** op Start, maak een modproject en open `v_ext`.
2. Open **Objecten** en zoek `30844`. Selecteer de Bouncer `NEW_PAD_5E` in `v_bouncer`.
3. Vul bij **Verplaats object** `125` in voor ΔX en laat ΔY en ΔZ op `0`. Klik **Voeg verplaatsing toe**. Deze velden zijn originele game-eenheden, met Z omhoog.
4. Bewaar de `.slyn` om de wijziging later verder te bewerken. Kies **Preview met mod** of **F5** om de gewijzigde wereld via SafeHouse te laden.
5. Kies **Exporteer wereldmod** om een speelbare `.sly3mod` te bouwen. SafeHouse neemt de gewijzigde wereldonderdelen op en bewaart de controlehash van het oorspronkelijke level. Bestaande texturekoppelingen in hetzelfde project gaan mee in deze export.

De SDK werkt met unieke OID’s. Een hergebruikt OID kan meerdere instanties aanduiden en vraagt een preciezere selectie in de native editor. De oorspronkelijke bestanden dienen als leesbron. Voor functies buiten de ingebouwde verplaatsing blijft de bestaande SafeHouse-route hieronder beschikbaar.

## Open een origineel level

1. Selecteer **Sly 3 PAL** of **Sly 3 USA** onder **SafeHouse-installatie** op het startscherm. Kies bij **Kies installatiemap…** de map met `extraction_manifest.json`. Als de SDK om een uitvoerbaar bestand vraagt, kies je de SafeHouse-runtime die bij die installatie hoort.
2. Open **Werelden** en selecteer een level, bijvoorbeeld `v_ext` (Venetië buiten, record 3 in de geteste PAL- en USA-installaties).
3. **Kaartweergave** toont een stilstaand beeld van de native SafeHouse-renderer. Klik op **Vernieuw preview** om het opnieuw te laten renderen. De SDK gebruikt een tijdelijk profiel en toont het originele level zonder je geïnstalleerde uitbreidingen.
4. Open **Objecten**, kies een groep en selecteer een objectrecord. Een zoekopdracht doorzoekt alle groepen van de huidige wereld op klasse, groepsnaam of object-ID. Wis de zoekterm om terug te keren naar de geselecteerde groep.

De kaartweergave en objectindex lezen uit de originele installatie. Voeg in de objectbrowser een verplaatsing toe en kies **Preview met mod** om je modlaag te renderen. In de projectscène bewerk je de plaatsing van geïmporteerde GLB-modellen.

## Lees de originele records

Het installatiemanifest vermeldt per wereld het recordnummer, de code, de naam en het relatieve pad naar de `*.world.json`-index. De index vermeldt de groepen en de onderdelen waarnaar ze verwijzen. De inspector toont de klasse-ID, het object-ID (OID), de byte-offset en de recordgrootte. De offset geldt binnen het objectbestand van die groep. Noteer bij een OID ook de wereld, groep en klasse. Een gedeeld sjabloon kan in meerdere instanties voorkomen.

| Onderdeel | Inhoud |
|---|---|
| `<level>.world.json` | Index van groepen en onderdelen, met offsets van objectrecords op het hoogste niveau |
| `World/<groep>/Objects.bin` | Originele binaire objectrecords, waaronder missies en taken |
| `World/<groep>/Scripts.splice` | Groepsscript in het door SafeHouse geconverteerde Splice-bronformaat |
| `World/Text.json` | Tekst-ID’s, taalkolommen en aanvullende tekstgegevens zoals tekenlijsten |
| `World/<groep>/Graphics.bin` | Grafische groepsgegevens, waaronder textures en shaders |

PAL en USA hebben aparte broninstallaties. Gebruik een mapwijziging met de editie en wereldrevisie waarvoor die is gebouwd. Een native pakket legt zijn doel vast in `mod.json` via `game`, `regions`, `files_format` en de betrokken wereldrecords. Als je een origineel groepsbestand direct overschrijft, komt die wijziging buiten het pakket terecht.

## Herhaal een geteste PAL-mapwijziging

Dit PowerShell-voorbeeld gebruikt de bestaande native **SafeHouse**-editor in een verborgen proces. Vul bovenaan je runtime en uitgepakte PAL-installatie in. Het commando maakt een tijdelijk profiel en project, verplaatst de Bouncer die het dichtst bij de oorsprong staat 125 eenheden over de X-as, bewaart het gewijzigde wereldonderdeel en exporteert een native ZIP. De test gebruikte `v_ext`, record 3, met Bouncer-OID `30844`.

```powershell
$runtime = 'C:\SafeHouse\bin\Sly3-Release.exe'
$data = 'C:\SafeHouse\installations\sly3-pal'
$scratch = Join-Path ([IO.Path]::GetTempPath()) "sly-map-$([guid]::NewGuid().ToString('N'))"
$profile = Join-Path $scratch 'profile'
$mods = Join-Path $scratch 'empty-mods'
$project = Join-Path $scratch 'scratch-world'
$zip = Join-Path $scratch 'venice-probe.zip'
New-Item -ItemType Directory -Force -Path $profile, $mods | Out-Null

$argsBase = @(
  '--data-dir', $data, '--user-dir', $profile, '--mods', $mods,
  '--no-mod-packages', '--editor', '3', '--editor-project', $project,
  '--editor-hidden', '--editor-size', '800x600'
)

Push-Location (Split-Path -Parent $runtime)
try {
  $edit = "selectnear:0,0,0;selprint;move:125,0,0;selprint;save;zip:$zip;quit"
  & $runtime @argsBase '--editor-do' $edit
  if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $zip)) {
    throw 'SafeHouse kon de mapwijziging niet exporteren.'
  }

  & $runtime @argsBase '--editor-do' 'selectnear:125,0,0;selprint;quit'
  if ($LASTEXITCODE -ne 0) { throw 'SafeHouse kon het mapproject niet heropenen.' }
} finally {
  Pop-Location
}
```

In de test veranderde de positie van `0.00 0.00 0.00` naar `125.00 0.00 0.00`. Na heropenen rapporteerde de editor dezelfde nieuwe positie. Vergelijk bij een andere installatie de geselecteerde klasse en OID met je eigen uitvoer. Het archief bevatte `mod.json` en `files/Worlds/v_ext/World/002 v_bouncer/Objects.bin`. De broninstallatie staat buiten het proefproject.

Gebruik het native archief via je SafeHouse-modworkflow of Sly Mod Manager. Twee native mods die hetzelfde relatieve wereldbestand vervangen, kunnen elkaar overlappen, ook wanneer ze verschillende objecten binnen dat bestand wijzigen. Controleer conflicten voor dezelfde editie vóór je playtest. Bewaar een bewerkbaar `.slyn`-project apart als je mod ook SDK-bronbestanden bevat.

Gebruik **Vergroot editor (F11)** om de kaart of objectbrowser schermbreed te werken. Druk opnieuw op F11 of op Esc om de zijpanelen en console te herstellen.
