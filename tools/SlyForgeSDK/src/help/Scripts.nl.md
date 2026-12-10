# Scripts, missiegegevens en Splice

## Kies het bestand voor je wijziging

| Bestand | Waar het wordt gebruikt | Wat de SDK controleert |
|---|---|---|
| `scripts/Mission.lua` | SDK-projectbroncode | Lua-syntaxis |
| `scripts/Preload.lua` | SDK-projectbroncode | Lua-syntaxis |
| `data/Mission.json` | SDK-projectgegevens | JSON-syntaxis |
| `World/<groep>/Scripts.splice` | De bijbehorende SafeHouse-runtime bij het laden van de originele wereldonderdelen | Bekijk het onderdeel via de wereldindex. Controleer native Splice-broncode in SafeHouse. |
| `World/<groep>/Objects.bin` | De bijbehorende gameruntime | Bekijk de originele record-ID’s en klassen via **Werelden → Objecten**. |

Lua in een `.slyn`-project is broncode voor het SDK-project. De huidige native SDK gebruikt de MoonSharp-parser en bewaart de broncode in het archief. Voor Lua-callbacks in Sly 3 is een gameadapter nodig. Het SDK-bestand `Mission.json` bewaart projectgegevens. Een native missie gebruikt binaire missie- en taakrecords, markerverwijzingen en taakkoppelingen, en kan naar Splice-modules verwijzen. Test wijzigingen aan die records in een native SafeHouse-project voor de gekozen editie.

## Bewerk en controleer SDK-broncode

1. Open een `.slyn`-project en kies **Scripts**. De bestandsknoppen openen `Mission.lua`, `Preload.lua` en `Mission.json`.
2. Zoek in het zoekpaneel naar regels in die bestanden. Klik bij Lua op een functie onder **Symbolen** om naar de definitie te gaan. **Ctrl+Space** toont Lua-trefwoorden en namen uit het huidige bestand, of JSON-waarden en namen in JSON.
3. Kies **Build → Valideer project**. Deze controle test de Lua- en JSON-syntaxis en meldt ontbrekende meshbestanden die de projectscène gebruikt. Gebruik de native SafeHouse-tools en playtests om het gedrag van missies in de game te controleren.
4. Sla het bewerkbare project op met **Ctrl+S**. Selecteer in de documentatie code, of plaats de cursor in het codeblok en kies **Kopieer voorbeeld**.

### Voorbeeld voor Mission.lua

Plak dit in `Mission.lua`. Deze functies zijn gewone Lua-functies die je kunt hergebruiken in je project. Ze beschrijven een eenvoudig doel en ontvangen de volgende gebeurtenis als invoer.

```lua
local Mission = {}

function Mission.new_state()
    return { current = "arrival", complete = false, completed = 0 }
end

function Mission.finish_objective(state, id)
    if state.complete or id ~= state.current then
        return false
    end

    state.completed = state.completed + 1
    if id == "arrival" then
        state.current = "inspect_dock"
    else
        state.complete = true
    end
    return true
end

return Mission
```

### Voorbeeld voor Preload.lua

Deze functie geeft een lijst met SDK-projectpaden terug. Pas de lijst aan je eigen `.slyn`-project aan voordat je ze in een adapter gebruikt.

```lua
local Assets = {}

function Assets.list()
    return {
        "data/Mission.json",
        "scripts/Mission.lua"
    }
end

return Assets
```

### Voorbeeld voor Mission.json

De doel-ID’s komen overeen met het Lua-voorbeeld. Dit zijn gegevens voor het SDK-project.

```json
{
  "id": "dock-workshop",
  "objectives": ["arrival", "inspect_dock"]
}
```

## Controleer Splice in SafeHouse

Splice is het eigen scriptformaat van de game. SafeHouse exporteert het als S-expressies in `Scripts.splice` en compileert die onderdelen terug naar wereldgegevens bij een ondersteunde installatie. Een groep kan verschillende modules hebben. Hun volgorde, native symbool-ID’s en objectverwijzingen tellen mee. Gebruik de wereld en editie waartoe het script behoort.

Kopieer dit zelfstandige syntaxisvoorbeeld naar `valid.splice`. De native SafeHouse-editor accepteerde het voor PAL `v_ext`. Gebruik het in de syntaxiscontrole met een proefproject hieronder.

```text
(debug-info 0)
(module 0
  ((define sym10 42)))
```

Vul je eigen runtime en installatiemap in. Zet in `$source` het volledige pad naar het gekopieerde voorbeeld. Het commando controleert de broncode in een verborgen native proces met een tijdelijk project.

```powershell
$runtime = 'C:\SafeHouse\bin\Sly3-Release.exe'
$data = 'C:\SafeHouse\installations\sly3-pal'
$source = 'C:\ModWork\valid.splice'
$scratch = Join-Path ([IO.Path]::GetTempPath()) "sly-splice-$([guid]::NewGuid().ToString('N'))"
$profile = Join-Path $scratch 'profile'
$mods = Join-Path $scratch 'empty-mods'
$project = Join-Path $scratch 'syntax-project'
New-Item -ItemType Directory -Force -Path $profile, $mods | Out-Null

$argsBase = @(
  '--data-dir', $data, '--user-dir', $profile, '--mods', $mods,
  '--no-mod-packages', '--editor', '3', '--editor-project', $project,
  '--editor-hidden'
)

Push-Location (Split-Path -Parent $runtime)
try {
  & $runtime @argsBase '--editor-do' "scriptcheck:$source;quit"
} finally {
  Pop-Location
}
```

In het logboek verschijnt `editor: script check ok (0 oid problems)`. Zet je `module 0` op `module 1`, dan meldt de geteste runtime `expected module 0`. Lees het diagnoserapport, want de editor kan ook na een scriptfout normaal afsluiten. Controleer echt missiegedrag daarna met een playtest in de originele wereld.
