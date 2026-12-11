# Canal Coupe sample

Canal Coupe is a full-size, drivable car for Sly 3 in SafeHouse. The sample includes a 78-part model with an open cabin, moving wheels and door animations. It shows how a SlyForge project connects a custom car to the game’s controls and physics.

## Play the download

1. Download the [PAL modpack](Canal%20Coupe%20-%20PAL.sly3mod?raw=1) or [USA modpack](Canal%20Coupe%20-%20USA.sly3mod?raw=1) for your Sly 3 edition.
2. [Try the download in Test World](../../guide/Run-modpack.md) with the runtime included in Alpha.6 Setup. If your SafeHouse installation already supports full-size vehicle mods, import the modpack and launch a playable level.
3. While you are free to walk, open **Vehicles** and confirm **Spawn in front**. Walk to the driver’s door, use the displayed button and wait for Sly to sit. Drive a short loop, switch the headlights off and back on, then get out beside the car.

### Default controls

| Action | Keyboard and mouse (QWERTY) | PlayStation layout |
| --- | --- | --- |
| Open Vehicles on foot | Hold **Tab** and right-click | **L3 + R3** |
| Select a menu option | **W / S** or **Up / Down** | **D-pad Up / Down** |
| Confirm spawn | **Space** | **Cross** |
| Close Vehicles | **E** | **Circle** |
| Get in near the driver’s door or get out | **Q** | **Triangle** |
| Accelerate | **Space** | **Cross** |
| Brake and reverse | **E** or **Left Mouse** | **Circle** or **Square** |
| Steer | **A / D** | **Left stick** |
| Switch headlights while driving | **Right Mouse** | **R3** |

SafeHouse displays your current binding beside the door and when you are seated. The button icon follows your device and keyboard layout. The text follows the game language. To despawn, get out, reopen **Vehicles**, select **Remove vehicle** and confirm.

## Edit the model and handling

Download the [PAL project](Canal%20Coupe%20-%20PAL.slyn?raw=1) or [USA project](Canal%20Coupe%20-%20USA.slyn?raw=1) and select the `.slyn` with **Open project** in SlyForge. Connect your extracted Sly 3 game files for that edition. Open **Test World** to try it on an open floor or press **F5** to test a game level. To create a fresh copy from the SDK, choose **New project → Custom drivable vehicle**.

1. In the project overview, choose **Edit model**. Select a body part to adjust its mesh, pivot or material. Leave **Keep parts and pivots** enabled so its wheel and door nodes remain available to the runtime.
2. Open **Mount points** to adjust the seat, driver’s entry and handle. The interaction points `driver_left_grip` and `driver_right_grip` place Sly’s hands on the steering wheel once he has settled into the seat. Move those points with the wheel when you change the cockpit.
3. Open **Door animation** to preview and adjust the door angle, timing and linked parts. The lamp mounts `headlight_left` and `headlight_right` aim the lights along their local +Z axis. Choose **Save to project** after editing.
4. Open **Vehicle settings** to adjust speed, steering, braking, the follow camera, headlights, damage or sinking. Use **Validate**, save the project with **Ctrl+S** and start **Test World** again. Check the new speed on the dashboard and watch the door and steering-wheel contacts from the side.

For your own GLB, name the body node `chassis` and the wheel nodes `wheel_front_left`, `wheel_front_right`, `wheel_rear_left` and `wheel_rear_right`. Add a `driver_seat` seat and a `driver_entry` interaction point. In **Assets → Models**, right-click the GLB and choose **Use as drivable vehicle**.

## What the sample uses

Open the shared [VehicleSettings.json](VehicleSettings.json) on GitHub to see the settings used in both the PAL and USA projects. To change them, open the `.slyn` and edit **Vehicle settings** or `data/vehicles/VehicleSettings.json` in SlyForge.

| File in the editable project | Purpose |
| --- | --- |
| `data/ModelBuilder/Canal-Coupe.json` | Model Builder source for the parts, materials, mount points and door motion |
| `assets/models/Canal-Coupe.glb` | The geometry, material and animation data that SlyForge exports |
| `data/vehicles/VehicleSettings.json` | Handling, camera, lighting, damage and water settings |
| `vehicle/appearance.json` | The project’s link to the GLB as a drivable vehicle |

The **Vehicle settings** form and `VehicleSettings.json` edit the same values. For example, update these fields in the existing JSON to try a slower version.

```json
{
  "speedKmh": 28,
  "reverseKmh": 12,
  "steerDegrees": 20
}
```

Keep the other settings in the file. SafeHouse’s built-in C++ handles the menu, physics and animation. The runtime samples the driver’s game animation and uses the model’s mount points to guide the entry, seat and hand placement. If you have the matching SafeHouse source checkout, open **SafeHouse C++** in the project overview to inspect `Sly3-Release/mod_vehicle_spawn.cpp`. Its related files include `mod_vehicle_driver.cpp` for the seated pose, `mod_vehicle_appearance.cpp` for the exported vehicle definition, and `game/rccar3.cpp` for the driving controller.

## Export your version

1. Save your edits to the `.slyn` and run **Validate**.
2. Choose **Export mod**. Set the title, author, version, short description and optional PNG cover.
3. Share the `.sly3mod` with players. Keep the `.slyn` for future edits and build a separate package for each supported edition.

The export contains `mod.json`, the optional `cover.png`, the generated `files/vehicles.json` and the vehicle GLB under `files/assets/models/vehicles/`. Make tuning and model changes in the project, then export again.
