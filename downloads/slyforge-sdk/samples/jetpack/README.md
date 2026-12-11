# Survey Jetpack

This SlyForge sample gives Sly a wearable jetpack in Sly 3. Assign it to a gadget button and hold it for short bursts. The HUD shows fuel and heat, and the pack plays its own sounds when it starts, stops or overheats.

## Play the download

Choose the [PAL modpack](Survey%20Jetpack%20-%20PAL.sly3mod?raw=1) or [USA modpack](Survey%20Jetpack%20-%20USA.sly3mod?raw=1) for your Sly 3 edition. You can [try the download in Test World](../../guide/Run-modpack.md) with the runtime included in Alpha.6 Setup. If your SafeHouse installation already supports custom gadgets and attachments, import the modpack in its mod manager and enable it for your edition.

1. While playing as Sly, press **Select**, highlight **Survey Jetpack**, and press **L1**, **L2** or **R2** to assign it. On a keyboard, use the keys mapped to those controls.
2. Press **Triangle** to close the gadget menu. Hold the assigned button to fly and release it to stop thrust. Try a short burst, then wait for fuel and heat to recover. A longer hold stops when the fuel runs out or the pack overheats.

## Open the sample project in SlyForge

1. On **Start**, connect your extracted Sly 3 PAL or USA game data.
2. Download the [PAL project](Survey%20Jetpack%20-%20PAL.slyn?raw=1) or [USA project](Survey%20Jetpack%20-%20USA.slyn?raw=1) for your edition. In SlyForge, choose **Open project** and select the `.slyn`. The project contains the JSON settings, values form, jetpack model and three WAV sounds.
3. Choose **Build → Test world** to try it on a flat floor, or press **F5** for a level playtest. Venice (`v_canal`) is the default level for this example. Equip and fly the jetpack using the steps above.

You can also create the example from **Start → Mod Examples → Outback Survey Jetpack**. To start with default flight settings and add your own assets, choose **New project → Custom gadget · Jetpack**.

## Make your own version

Open **Project overview → Variants and HUD**, or choose **HUD and settings…** under **Jetpack variants** in Project Explorer.

- Change **Fuel capacity** from `80` to `35`. Choose **Apply to project**, save with `Ctrl+S`, and repeat the same test. The bar should empty sooner on a continuous boost.
- Toggle **Fuel percentage** and **Heat meter** to preview the HUD. Open **JSON and languages…** and choose **Add translation** to add a game-text language. Apply the JSON and then apply it to the project. SafeHouse uses the selected game-text language and falls back to the top-level name and description. The sample includes Dutch (`nl`) and French (`fr`).
- Choose **Model attachment…** to adjust the included GLB or choose your own static GLB. The sample uses Sly’s chest joint `61`, with an editable offset, rotation and scale. **Show on Sly** uses a local character preview when available. Choose **Apply attachment**, then **Apply to project**.
- Use **Choose WAV…** or drag a WAV onto the start, stop or overheat slot. Use 16-bit PCM WAV, mono or stereo, 8–48 kHz, up to 10 seconds and 4 MiB per file. SlyForge copies the sound into the project and includes it in the export.

Open **Values form** on the project overview to edit values through the sample’s own form. Open **Tools → Design values form…** to change its labels, groups or controls. A field such as `/fuelCapacity` points to the corresponding setting in `jetpack.json`.

## Read the source

Open the shared [jetpack.json](jetpack.json) on GitHub to see the settings used in both the PAL and USA projects. To change them, open the `.slyn` and edit **Jetpack JSON** in SlyForge.

| File in the editable project | What it does |
| --- | --- |
| `gadget-definitions/jetpack.json` | Selects the `jetpack` behavior and defines fuel, heat, thrust, translated text, sound files and the model attachment. |
| `editor/forms/jetpack.json` | Defines the editable values form used by SlyForge. |
| `assets/models/gadgets/jetpack.glb` | The wearable jetpack model. |
| `assets/audio/gadgets/jetpack-*.wav` | The start, stop and overheat sounds. |

The sample starts with these flight values. Edit the existing keys in **Jetpack JSON** and preserve the rest of the definition.

```json
{
  "fuelCapacity": 80,
  "fuelPerSecond": 30,
  "fuelRecoveryPerSecond": 26,
  "heatPerSecond": 52,
  "heatRecoveryPerSecond": 45,
  "liftAcceleration": 1200,
  "maxRiseSpeed": 650
}
```

Flight runs in SafeHouse’s native C++ runtime. You can tune the sample entirely through its JSON. Read **Jetpack runtime (C++)** in SlyForge’s handbook to see `StartJetpack`, `StopJetpack` and `ApplyJetpackMotion` from the SDK’s runtime reference.

To edit those functions, open **Flight behavior · C++** in Project Explorer and connect a SafeHouse checkout that contains the matching gadget implementation in `Sly3-Release/gadget.cpp`. Use **Build runtime**, then **Test build**. Engine changes need the rebuilt runtime. [SafeHouse source repository](https://github.com/Mr-Shakos/SafeHouse)

## Export and install

1. Save your `.slyn`, then select **Validate** and do one more playtest.
2. Click **Export mod**, check the name, author, version and description, and choose a `.sly3mod` destination. You can also add a PNG cover.
3. Import the exported package in SafeHouse, enable it for the matching Sly 3 edition, and launch the game. Equip the jetpack from the gadget menu as above.

The shipped `.sly3mod` contains `mod.json` and the gadget JSON, GLB and WAVs under `files/Gadgets/Definitions/outback-survey-jetpack/`. Keep your own `.slyn` for future edits and to reuse your values form.
