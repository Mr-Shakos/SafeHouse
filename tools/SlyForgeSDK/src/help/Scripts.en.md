# Scripts, mission data and Splice

## Choose the file for the work

| File | What reads it | What the SDK checks |
|---|---|---|
| `scripts/Mission.lua` | SDK project source | Lua syntax |
| `scripts/Preload.lua` | SDK project source | Lua syntax |
| `data/Mission.json` | SDK project data | JSON syntax |
| `World/<group>/Scripts.splice` | The matching SafeHouse runtime when it loads the original world parts | Inspect the part through the world index. Use SafeHouse to check native Splice source. |
| `World/<group>/Objects.bin` | The matching game runtime | Inspect original record IDs and classes in **Worlds → Objects**. |

Lua in a `.slyn` project is authoring source. The current native SDK passes it to MoonSharp's parser and stores it in the project archive. Running Lua callbacks inside Sly 3 requires a game adapter. The SDK's `Mission.json` stores project data. Native missions use binary job and task records, marker references and task links, and may reference Splice modules. Test changes to those records in a native SafeHouse project for the chosen edition.

## Edit and validate SDK project source

1. Open a `.slyn` project and choose **Scripts**. The file buttons open `Mission.lua`, `Preload.lua` and `Mission.json`.
2. Use the search pane to find lines across those files. In Lua, click a function in **Symbols** to jump to its definition. **Ctrl+Space** lists Lua keywords and identifiers from the current file, or JSON literals and identifiers in JSON.
3. Use **Build → Validate project**. It checks Lua and JSON syntax and reports missing mesh entries referenced in the project scene. Use native SafeHouse tools and playtests to check in-game mission behavior.
4. Save the editable project with **Ctrl+S**. To copy an example from documentation, select its text or place the caret in the code block and choose **Copy example**.

### Example for Mission.lua

Paste this into `Mission.lua`. The two functions are ordinary Lua functions you can reuse in project source. They describe a simple objective and accept the next event as data.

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

### Example for Preload.lua

This function returns a list of SDK project paths. Replace the entries with assets in your own `.slyn` project before using the list in an adapter.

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

### Example for Mission.json

The objective IDs match the Lua example. This is data for the SDK project.

```json
{
  "id": "dock-workshop",
  "objectives": ["arrival", "inspect_dock"]
}
```

## Check original-format Splice with SafeHouse

Splice is the game's own script format. SafeHouse exports it as S-expressions in `Scripts.splice`, then compiles those parts back into the world's data when it loads a supported installation. A group can have multiple modules. Their order, native symbol IDs and object references matter. Use the world and edition that owns the script.

Copy this standalone parser fixture into `valid.splice`. The native SafeHouse editor accepted it against PAL `v_ext`. Use it in the scratch syntax check below.

```text
(debug-info 0)
(module 0
  ((define sym10 42)))
```

Set the runtime and installation paths below. Set `$source` to the full path of the copied fixture. The command checks the source in a hidden native process using a scratch project.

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

Read the log for `editor: script check ok (0 oid problems)`. If you change `module 0` to `module 1` in the fixture, the checked runtime reports `expected module 0`. Use the printed diagnostic, since the editor can still exit normally after reporting a script error. A syntax pass is followed by a playtest in the original world when you are checking real mission behavior.
