using System.Diagnostics;
using System.IO;
using System.Text.Json.Nodes;
using System.Windows.Controls;

namespace SlySdk.Native;

public partial class MainWindow
{
    private bool playtestRunning;

    private void UpdatePlaytestControls()
    {
        UpdateExportControl();
        GameToolbarLabel.Text = playtestRunning ? T("Test loopt", "Playtest running") : "Playtest (F5)";
        GameToolbarButton.IsEnabled = !playtestRunning;
        ToolTipService.SetShowOnDisabled(GameToolbarButton, true);
        GameToolbarButton.ToolTip = playtestRunning
            ? T("Sluit het gamevenster om een nieuwe test te starten.", "Close the game window to start a new playtest.")
            : activeInstallation is { } game && File.Exists(game.RuntimePath)
                ? $"{GameLabel(game)} · {PlaytestTarget(activeWorld)}\n{PlaytestChanges(game)}"
                : T("Koppel een SafeHouse-installatie op het startscherm.", "Connect a SafeHouse installation on the welcome screen.");
    }

    private string PlaytestChanges(SafeHouseInstallations.Installation game)
    {
        var worlds = worldEdits.Count(edit => edit.Region == game.Region);
        return worlds > 0 || textureMappings.Count > 0
            ? T($"{worlds} wereldwijzigingen · {textureMappings.Count} texturevervangingen",
                $"{worlds} world edits · {textureMappings.Count} texture replacements")
            : T("Start het originele spel in een apart testprofiel.", "Start the original game in a separate test profile.");
    }

    private void UpdateExportControl()
    {
        bool nativeMod = worldEdits.Count > 0 || textureMappings.Count > 0;
        ExportActionLabel.Text = nativeMod ? T("Exporteer SafeHouse-mod…", "Export SafeHouse mod…")
            : T("Deel projectpakket…", "Share project package…");
        ExportActionButton.IsEnabled = project is not null;
        ExportActionButton.ToolTip = nativeMod
            ? T("Bouw de speelbare wijzigingen voor je actieve SafeHouse-installatie.", "Build playable changes for your active SafeHouse installation.")
            : T("Deel de bewerkbare SDK-bron, inclusief scène, modellen en scripts.", "Share editable SDK sources, including your scene, models and scripts.");
    }

    private string PlaytestTarget(SafeHouseInstallations.World? world) =>
        world?.Code ?? T("Start van de game", "Game boot");

    private async void StartPlaytest()
    {
        if (playtestRunning) return;
        if (activeInstallation is not { } game || !File.Exists(game.RuntimePath))
        {
            Log(T("Playtest vereist een SafeHouse-runtime. Koppel de installatie op het startscherm.",
                "Playtest requires a SafeHouse runtime. Connect the installation on the welcome screen."), true);
            return;
        }

        var world = activeWorld;
        DirectoryInfo? session = null;
        playtestRunning = true;
        UpdatePlaytestControls();
        try
        {
            var replacements = new Dictionary<string, byte[]>(StringComparer.OrdinalIgnoreCase);
            JsonObject? manifest = null;
            var drafts = worldEdits.Where(draft => draft.Region == game.Region).ToArray();
            if (project is { } archive && (textureMappings.Count > 0 || worldEdits.Count > 0))
            {
                if (!archive.Regions.Contains(game.Region, StringComparer.OrdinalIgnoreCase))
                    throw new InvalidOperationException(T(
                        $"Dit modproject is voor {string.Join(", ", archive.Regions)}. Kies die installatie op het startscherm.",
                        $"This mod project targets {string.Join(", ", archive.Regions)}. Select that installation on the welcome screen."));

                manifest = (JsonObject)archive.Manifest.DeepClone();
                replacements = GetTextureReplacements(archive);
            }

            session = Directory.CreateTempSubdirectory("sly-sdk-playtest-");
            string? worldArchive = null;
            if (drafts.Length > 0)
            {
                worldArchive = Path.Combine(session.FullName, "world-playtest.sly3mod");
                Log(T("Wereldmod bouwen voor Playtest…", "Building world mod for Playtest…"));
                await SafeHouseWorldMods.Build(game, drafts, manifest!, replacements, worldArchive);
            }
            var start = await Task.Run(() => SafeHousePlaytest.Prepare(game, world, session, manifest, replacements, worldArchive));
            using var process = Process.Start(start) ?? throw new InvalidOperationException(T(
                "De SafeHouse-runtime kon niet starten.", "The SafeHouse runtime could not start."));
            Log(drafts.Length > 0 ? T(
                $"Playtest gestart · {GameLabel(game)} · {PlaytestTarget(world)} · {drafts.Length} wereldwijzigingen · {replacements.Count} textures",
                $"Playtest started · {GameLabel(game)} · {PlaytestTarget(world)} · {drafts.Length} world edits · {replacements.Count} textures")
                : replacements.Count == 0
                ? T($"Playtest gestart · {GameLabel(game)} · {PlaytestTarget(world)} · originele gamebestanden",
                    $"Playtest started · {GameLabel(game)} · {PlaytestTarget(world)} · original game files")
                : T($"Playtest gestart · {GameLabel(game)} · {PlaytestTarget(world)} · {replacements.Count} texturevervangingen",
                    $"Playtest started · {GameLabel(game)} · {PlaytestTarget(world)} · {replacements.Count} texture replacements"));
            var output = ReadLastPlaytestLine(process.StandardOutput);
            var error = ReadLastPlaytestLine(process.StandardError);
            await Task.WhenAll(process.WaitForExitAsync(), output, error);
            var exitCode = process.ExitCode;
            if (exitCode == 0)
                Log(T("Playtest afgesloten.", "Playtest closed."));
            else
            {
                var details = await error ?? await output;
                Log(T($"Playtest gestopt met code {exitCode}.", $"Playtest stopped with code {exitCode}.")
                    + (details is null ? "" : $" · {details}"), true);
            }
        }
        catch (Exception issue)
        {
            Log(issue.Message, true);
        }
        finally
        {
            if (session is not null)
                await Task.Run(() => SafeHousePlaytest.RemoveSession(session));
            playtestRunning = false;
            UpdatePlaytestControls();
        }
    }

    private static async Task<string?> ReadLastPlaytestLine(StreamReader reader)
    {
        string? last = null;
        while (await reader.ReadLineAsync().ConfigureAwait(false) is { } line)
            if (!string.IsNullOrWhiteSpace(line)) last = line.Trim();
        return last;
    }
}
