#!/usr/bin/env python3
"""Verify shader settings in a private portable launcher on Windows.

python launcher/editor/tests/shader_options_ui.py PATH_TO_LAUNCHER [SCREENSHOT_DIR]
"""
import configparser
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile


def exercise(launcher, root, shots):
    shots.mkdir(parents=True, exist_ok=True)
    exe = root / "bin" / launcher.name
    exe.parent.mkdir()
    shutil.copy2(launcher, exe)
    for dll in launcher.parent.glob("*.dll"):
        shutil.copy2(dll, exe.parent / dll.name)
    (root / "portable.txt").touch()
    settings = root / "data/config/launcher.json"
    settings.parent.mkdir(parents=True)
    ini = root / "data/user/sly3/Settings.ini"
    ini.parent.mkdir(parents=True)
    env = dict(os.environ, HOME=str(root), LOCALAPPDATA=str(root), APPDATA=str(root),
               PROJECTCANE_TEST_PROMPT_FAMILY="xbox")

    def render(name, steps, label, action="", expected=None):
        image = shots / (lang + "-" + name + ".png")
        layout = image.with_suffix(".json")
        route = ["down"] * steps if isinstance(steps, int) else steps
        nav = ",".join(["right"] + route + ([action] if action else []))
        subprocess.run([exe, "--screenshot", image, "--screen", "settings:graphics", "--game", "sly3",
                        "--live", "--size", "960x600", "--language", lang, "--dump-layout", layout,
                        "--nav", nav], cwd=root, env=dict(env, SAFEHOUSE_LANGUAGE=lang), check=True, timeout=30)
        ui = json.loads(layout.read_text(encoding="utf-8"))
        f = ui["focus"]
        assert f and 0 <= f["x"] <= 960 - f["w"] and 0 <= f["y"] <= 600 - f["h"], (name, f)
        assert any(row["label"] == label and abs(row["x"] - f["x"]) < 1 and abs(row["y"] - f["y"]) < 1
                   for row in ui["entries"]), (name, label, f)
        doc = configparser.ConfigParser(interpolation=None)
        doc.read(ini, encoding="utf-8-sig")
        assert doc["Other"]["Keep"] == "untouched"
        section = doc["SlyForge Shaders"]
        state = (section.getint("Bloom"), section.getint("Color Grading"), section.getint("Path Tracing", fallback=0))
        assert state == expected, (name, state, expected)
        return doc

    for lang, scale, bloom, grading in [("nl", 1.5, "Lichtgloed", "Kleurcorrectie"), ("en", 1, "Bloom", "Color grading")]:
        settings.write_text(json.dumps(dict(ui_scale=scale, regions=dict(sly3="europe"))), encoding="utf-8")
        ini.write_text("[Other]\nKeep = untouched\n[SlyForge Shaders]\nBloom = 75\nColor Grading = 50\n", encoding="utf-8")
        # Open the independent Shader profile group. No quality trial
        # can modify these artist settings.
        shaders = ["down"] * 7 + ["a"]
        render("bloom", shaders + ["down"] * 13, bloom, "left", (50, 50, 0))
        render("grading", shaders + ["down"] * 14, grading, "left", (50, 25, 0))
        lighting = "Schermruimtebelichting" if lang == "nl" else "Screen-space lighting"
        render("off", shaders + ["down"] * 15, lighting, expected=(50, 25, 0))
        render("balance", shaders + ["down"] * 15, lighting, "right", (50, 25, 1))
        render("high", shaders + ["down"] * 15, lighting, "right", (50, 25, 2))
        render("wrap", shaders + ["down"] * 15, lighting, "right", (50, 25, 0))

        # Seed manual values that no preset chooses. Changing profiles or
        # opening a fresh launcher must not write through to these fields.
        ini.write_text("[Other]\nKeep = untouched\n[Graphics]\nDraw Distance = 3.0\n"
                       "Internal Resolution = 480\n[Display]\nUpscaling Sharpness = 40\n"
                       "[SlyForge Shaders]\nBloom = 50\nColor Grading = 25\n", encoding="utf-8")
        label = "Grafische kwaliteit" if lang == "nl" else "Graphics preset"
        for preset in ("Low", "Medium", "High", "Ultra", "Custom"):
            for action, suffix in (("right", ""), ("", "-restart")):
                doc = render("preset-" + preset + suffix, 1, label, action, (50, 25, 0))
                assert doc["Sly 3 Quality"]["Preset"] == preset
                assert doc.getfloat("Graphics", "Draw Distance") == 3.0
                assert doc["Graphics"]["Internal Resolution"] == "480"
                assert doc["Display"]["Upscaling Sharpness"] == "40"
        prefs = ini.read_text(encoding="utf-8").replace("Preset = Custom", "Preset = Cinematic")
        ini.write_text(prefs, encoding="utf-8")
        doc = render("missing-mesh-pack", 1, label, expected=(50, 25, 0))
        assert doc["Sly 3 Quality"]["Preset"] == "Cinematic"
        doc = render("wrap-from-fallback", 1, label, "right", (50, 25, 0))
        assert doc["Sly 3 Quality"]["Preset"] == "Custom"

        # Change one row from High. Retain the previous Custom values and
        # start from High, including the other fields of that preset.
        custom = ini.read_text(encoding="utf-8").replace("Preset = Custom", "Preset = High")
        ini.write_text(custom, encoding="utf-8")
        advanced = ["down", "down", "a"]
        scale_label = "Resolutieschaal" if lang == "nl" else "Resolution scale"
        doc = render("from-high", advanced + ["down"] * 5, scale_label, "right", (50, 25, 0))
        assert doc["Sly 3 Quality"]["Preset"] == "Custom"
        assert doc["Sly 3 Quality"]["Render Scale"] == "105"
        assert doc["Sly 3 Quality"]["Anisotropy"] == "8"
        assert doc["Sly 3 Quality"]["Lamp Budget"] == "32"
        assert doc["Graphics"]["Internal Resolution"] == "Native"
        assert doc["Graphics"]["Anti-Aliasing"] == "2x"
        assert doc.getfloat("Graphics", "Draw Distance") == 1.50
        before = doc["Sly 3 Previous Custom"]
        assert before["Internal Resolution"] == "480" and before.getfloat("Draw Distance") == 3.00
        assert before.getint("Upscaling Sharpness") == 40
        doc = render("custom-restart", advanced + ["down"] * 5, scale_label, expected=(50, 25, 0))
        assert doc["Sly 3 Quality"]["Render Scale"] == "105"
        materials = advanced + ["down"] * 10 + ["a"]
        filtering = "Filtering van textuurpakketten" if lang == "nl" else "Texture pack filtering"
        doc = render("custom-materials", materials + ["down"], filtering, "right", (50, 25, 0))
        assert doc["Sly 3 Quality"]["Anisotropy"] == "9"

        # The ordinary settings remain unchanged while the trial is staged.
        cancel = "Proef annuleren" if lang == "nl" else "Cancel trial"
        doc = render("trial", advanced + ["down"], cancel, "a", (50, 25, 0))
        assert doc["Sly 3 Graphics Trial"]["State"] == "Pending"
        doc = render("trial-edit", ["down", "down", "down", "a"] + ["down"] * 5,
                     scale_label, "right", (50, 25, 0))
        assert doc["Sly 3 Graphics Trial"]["Render Scale"] == "110"
        assert doc["Sly 3 Quality"]["Render Scale"] == "105"


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="safehouse-shader-ui-") as work:
        tree = Path(work).resolve()
        exercise(Path(sys.argv[1]).resolve(), tree, Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else tree / "shots")
    print("Shader settings and graphics presets passed in English and Dutch at 960x600, 100% and 150% scaling.")
