using System.Globalization;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media.Imaging;
using Microsoft.Win32;

namespace SlySdk.Native;

public partial class MainWindow
{
    private IReadOnlyList<SafeHouseInstallations.Installation> installedGames = [];
    private SafeHouseInstallations.Installation? activeInstallation;
    private SafeHouseInstallations.World? activeWorld;
    private bool updatingInstallations;
    private SafeHouseWorldBridge.World? openWorld;
    private int worldLoadVersion;
    private bool showingWorldMap = true;
    private CancellationTokenSource? worldRender;
    private Task worldIndexTask = Task.CompletedTask;
    private Task worldPreviewTask = Task.CompletedTask;
    private readonly Dictionary<(string Installation, int Record), BitmapSource> previewImages = [];
    private SafeHouseWorldPreviewCache previewCache = new(Path.Combine(Local, "World previews"));

    private void RefreshInstallations()
    {
        installedGames = SafeHouseInstallations.Discover(settings.GameManifest, settings.GameExecutable);
        activeInstallation = installedGames.FirstOrDefault();
        activeWorld = null;
        indexedTextureDirectory = null;
        UpdateInstallationControls();
        UpdateTree();
        if (current == "worlds") { ResetWorldSelection(); RefreshBrowser(); SelectDefaultWorld(); }
    }

    private string GameLabel(SafeHouseInstallations.Installation game) => game.Region == "Europe" ? "Sly 3 PAL" : "Sly 3 USA";
    private IReadOnlyList<SafeHouseInstallations.World> GetWorlds() => activeInstallation?.Worlds ?? [];

    private void UpdateInstallationControls()
    {
        updatingInstallations = true;
        var choices = installedGames.Select(game => new GameInstallChoice(game, GameLabel(game),
            $"{game.Worlds.Count} {T("werelden", "worlds")}" +
            (game.RuntimePath is null ? T(" · runtime ontbreekt", " · runtime missing") : ""), game.DataDirectory)).ToArray();
        GameInstallRows.ItemsSource = choices;
        GameInstallRows.SelectedItem = choices.FirstOrDefault(choice => choice.Game == activeInstallation);
        updatingInstallations = false;
        GameInstallationTitle.Text = T("SafeHouse-installatie", "SafeHouse installation");
        RefreshInstallationsButton.Content = T("Opnieuw zoeken", "Detect again");
        BrowseInstallationButton.Content = T("Kies installatiemap…", "Choose installation folder…");
        GameInstallHint.Text = activeInstallation is null
            ? T("Geen Sly 3-installatie gevonden. Kies de uitgepakte installatiemap van SafeHouse.",
                "No Sly 3 installation found. Choose the extracted SafeHouse installation folder.")
            : T($"Actief · {GameLabel(activeInstallation)}", $"Active · {GameLabel(activeInstallation)}");
        UpdatePlaytestControls();
        GameStatus.Text = activeInstallation is { } selected
            ? $"SafeHouse · {GameLabel(selected)}"
            : T("SafeHouse · Geen installatie gevonden", "SafeHouse · No installation found");
        UpdateAssetStatus();
        BottomTarget.Text = activeInstallation is { } target
            ? T($"Game · {GameLabel(target)}", $"Game · {GameLabel(target)}")
            : T("Game · Nog te koppelen", "Game · Not connected");
        HubWorlds.Content = T("▦  Werelden", "▦  Worlds");
        WorldMapTab.Content = T("Kaartweergave", "Map preview");
        WorldObjectsTab.Content = T("Objecten", "Objects");
        WorldRefreshPreview.Content = T("Vernieuw preview", "Refresh preview");
        WorldGroupsTitle.Text = T("Wereldgroepen", "World groups");
        WorldObjectsTitle.Text = T("Objecten", "Objects");
        WorldObjectPlaceholder.Text = T("Doorzoek de wereld…", "Search the whole world…");
        WorldObjectQuery.ToolTip = T("Zoek op klasse, groep of object-ID", "Search by class, group, or object ID");
        WorldSearchEmpty.Text = T("Geen objecten gevonden.", "No matching objects.");
        System.Windows.Automation.AutomationProperties.SetName(WorldObjectQuery, (string)WorldObjectQuery.ToolTip);
    }

    private void SelectGameInstallation(object sender, SelectionChangedEventArgs e)
    {
        if (!ready || updatingInstallations || GameInstallRows.SelectedItem is not GameInstallChoice choice) return;
        Try(() => UseInstallation(choice.Game));
    }

    private void UseInstallation(SafeHouseInstallations.Installation installation)
    {
        activeInstallation = installation;
        activeWorld = null;
        settings.GameManifest = installation.ManifestPath;
        settings.GameExecutable = installation.RuntimePath;
        WriteSettings();
        UpdateInstallationControls();
        UpdateTree();
        if (current == "worlds") { ResetWorldSelection(); RefreshBrowser(); SelectDefaultWorld(); }
        Log(T($"{GameLabel(installation)} gekoppeld · {installation.Worlds.Count} werelden",
            $"{GameLabel(installation)} connected · {installation.Worlds.Count} worlds"));
    }

    private void BrowseInstallation()
    {
        var dialog = new OpenFolderDialog { Title = T("Kies een uitgepakte Sly 3-installatiemap", "Choose an extracted Sly 3 installation folder") };
        if (dialog.ShowDialog(this) != true) return;
        var installation = SafeHouseInstallations.Parse(Path.Combine(dialog.FolderName, "extraction_manifest.json"));
        if (installation.RuntimePath is null)
        {
            var runtime = OpenFile(T("Kies de Sly 3-runtime uit SafeHouse", "Choose the SafeHouse Sly 3 runtime"), "SafeHouse Sly 3|Sly3-Release.exe");
            if (runtime is not null)
            {
                installation = SafeHouseInstallations.Parse(installation.ManifestPath, runtime);
                if (installation.RuntimePath is null)
                    throw new InvalidDataException(T("Selecteer Sly3-Release.exe uit SafeHouse.", "Select Sly3-Release.exe from SafeHouse."));
            }
        }
        installedGames = installedGames.Where(game => game.Region != installation.Region).Append(installation).ToArray();
        UseInstallation(installation);
    }

    private void SelectDefaultWorld(SafeHouseInstallations.World? previous = null)
    {
        var firstMap = previous ?? GetWorlds().FirstOrDefault(world => world.Code == "v_ext")
            ?? GetWorlds().FirstOrDefault(world => world.Code != "dvd_menu") ?? GetWorlds().FirstOrDefault();
        if (firstMap is null) return;
        BrowserRows.SelectedItem = BrowserRows.Items.Cast<BrowserItem>().FirstOrDefault(item =>
            item.Value == firstMap.Record.ToString(CultureInfo.InvariantCulture));
        if (BrowserRows.SelectedItem is { } selected) BrowserRows.ScrollIntoView(selected);
    }

    private void ResetWorldSelection()
    {
        BrowserRows.SelectedItem = null;
        ClearOpenWorld();
        DisplayWorld(null);
    }

    private void DisplayWorld(SafeHouseInstallations.World? world)
    {
        if (world != activeWorld) ClearOpenWorld();
        activeWorld = world;
        UpdatePlaytestControls();
        UpdateWorldEditControls();
        WorldTitle.Text = world?.Code == "dvd_menu" ? T("DVD-menu · dvd_menu", "DVD menu · dvd_menu") : world?.Code ?? T("Werelden", "Worlds");
        WorldDetails.Text = world is { } item && activeInstallation is { } installation
            ? $"{GameLabel(installation)} · {T("wereld", "world")} {item.Record}"
            : activeInstallation is null
                ? T("Kies een SafeHouse-installatie om de originele werelden te zien.", "Choose a SafeHouse installation to see its original worlds.")
                : T("Selecteer een wereld uit de lijst.", "Select a world from the list.");
        WorldObjectsTab.IsEnabled = world is not null;
        WorldRefreshPreview.IsEnabled = world is { Code: not "dvd_menu" } && worldRender is null;
        InspectorName.Text = world?.Code ?? "";
        InspectorDetails.Text = world is null ? "" : WorldDetails.Text;
        if (openWorld is { } opened) SetWorldSummary(opened);
    }

    private void ClearOpenWorld()
    {
        worldLoadVersion++;
        CancelWorldRender();
        openWorld = null;
        WorldPreviewImage.Source = null;
        WorldPreviewStatus.Text = "";
        WorldPreviewHint.Text = T("Kies een level in de wereldlijst.", "Select a level in the world list.");
        WorldRefreshPreview.IsEnabled = false;
        WorldContents.Visibility = Visibility.Collapsed;
        WorldGroups.ItemsSource = null;
        WorldObjects.ItemsSource = null;
        WorldObjectQuery.Clear();
    }

    private void OpenWorldSelection(SafeHouseInstallations.World? world)
    {
        if (world == activeWorld) return;
        DisplayWorld(world);
        ShowWorldTab(map: true);
        if (world is null) return;
        worldIndexTask = LoadSelectedWorld();
        worldPreviewTask = LoadWorldPreview(force: false);
    }

    private void ShowWorldTab(bool map)
    {
        showingWorldMap = map;
        WorldMapPane.Visibility = map ? Visibility.Visible : Visibility.Collapsed;
        WorldContents.Visibility = !map && openWorld is not null ? Visibility.Visible : Visibility.Collapsed;
        WorldMapTab.Style = (Style)FindResource(map ? "Primary" : typeof(Button));
        WorldObjectsTab.Style = (Style)FindResource(!map ? "Primary" : typeof(Button));
    }

    private void RefreshWorldPreview() => worldPreviewTask = LoadWorldPreview(force: true);

    private void CancelWorldRender()
    {
        var pending = worldRender;
        worldRender = null;
        pending?.Cancel();
    }

    private async Task LoadWorldPreview(bool force, bool withEdits = false)
    {
        CancelWorldRender();
        if (activeInstallation is not { } installation || activeWorld is not { } world) return;
        if (world.Code == "dvd_menu")
        {
            WorldPreviewHint.Text = T("Dit is het DVD-menu. Kies een speelbaar level of bekijk de menu-objecten.", "This is the DVD menu. Choose a playable level or inspect its menu objects.");
            return;
        }

        var previewTime = Stopwatch.StartNew();
        var cacheKey = previewCache.Key(installation, world);
        var key = (cacheKey, world.Record);
        if (!withEdits && !force && previewImages.TryGetValue(key, out var saved))
        {
            ShowWorldPreview(saved);
            return;
        }
        if (!File.Exists(installation.RuntimePath))
        {
            WorldPreviewHint.Text = T("Koppel een compatibele SafeHouse-runtime voor de kaartweergave.", "Connect a compatible SafeHouse runtime for the map preview.");
            return;
        }

        using var request = new CancellationTokenSource();
        worldRender = request;
        WorldRefreshPreview.IsEnabled = false;
        UpdateWorldEditControls();
        WorldPreviewHint.Text = T("SafeHouse rendert het level…", "SafeHouse is rendering the level…");
        DirectoryInfo? staging = null;
        try
        {
            if (!force && !withEdits && await Task.Run(() => previewCache.Read(cacheKey), request.Token) is { } cached)
            {
                if (request != worldRender || current != "worlds") return;
                RememberPreview(key, cached);
                ShowWorldPreview(cached);
                WorldPreviewStatus.Text = T($"Origineel level · geladen uit cache ({previewTime.Elapsed.TotalMilliseconds:0} ms)",
                    $"Original level · loaded from cache ({previewTime.Elapsed.TotalMilliseconds:0} ms)");
                return;
            }
            await Task.Delay(150, request.Token);
            string? package = null;
            if (withEdits && project is { } archive)
            {
                var drafts = worldEdits.Where(draft => draft.Region == installation.Region && draft.Record == world.Record).ToArray();
                if (drafts.Length == 0) return;
                var replacements = GetTextureReplacements(archive);
                staging = Directory.CreateTempSubdirectory("sly-sdk-playtest-");
                var path = Path.Combine(staging.FullName, "preview.sly3mod");
                package = Path.Combine(staging.FullName, "Package");
                await SafeHouseWorldMods.Build(installation, drafts, archive.Manifest, replacements, path, request.Token);
                ZipFile.ExtractToDirectory(path, package);
            }
            var image = await SafeHouseWorldPreview.Render(installation, world, request.Token, package);
            if (request != worldRender || current != "worlds") return;
            if (package is null)
            {
                RememberPreview(key, image);
                _ = Task.Run(() => previewCache.Write(cacheKey, image));
            }
            ShowWorldPreview(image);
            if (package is not null) WorldPreviewStatus.Text = T("Wereld met mod · SafeHouse-render", "World with mod · SafeHouse render");
            Log(T($"Kaart gerenderd · {world.Code} · {previewTime.Elapsed.TotalSeconds:0.0} s",
                $"Map rendered · {world.Code} · {previewTime.Elapsed.TotalSeconds:0.0} s"));
        }
        catch (OperationCanceledException) when (request.IsCancellationRequested) { }
        catch (Exception issue)
        {
            if (request != worldRender || current != "worlds") return;
            WorldPreviewHint.Text = T("De kaartweergave is niet geladen.", "The map preview could not load.");
            WorldPreviewStatus.Text = issue.Message;
            Log(issue.Message, true);
        }
        finally
        {
            if (staging is not null) SafeHousePlaytest.RemoveSession(staging);
            if (request == worldRender)
            {
                worldRender = null;
                WorldRefreshPreview.IsEnabled = true;
                UpdateWorldEditControls();
            }
        }
    }

    private void ShowWorldPreview(BitmapSource image)
    {
        WorldPreviewImage.Source = image;
        WorldPreviewHint.Text = "";
        WorldPreviewStatus.Text = T("Origineel level · SafeHouse-render", "Original level · SafeHouse render");
        WorldRefreshPreview.IsEnabled = true;
    }

    private void RememberPreview((string Installation, int Record) key, BitmapSource image)
    {
        if (!previewImages.ContainsKey(key) && previewImages.Count >= 8) previewImages.Remove(previewImages.Keys.First());
        previewImages[key] = image;
    }

    private async Task LoadSelectedWorld()
    {
        if (activeInstallation is not { } installation || activeWorld is not { } selected) return;
        var version = ++worldLoadVersion;
        var timer = Stopwatch.StartNew();
        WorldDetails.Text = T("Originele wereldindex wordt geladen…", "Loading the original world index…");
        try
        {
            var result = await Task.Run(() => SafeHouseWorldBridge.ReadWorld(installation.DataDirectory, selected.Record));
            if (version != worldLoadVersion || current != "worlds") return;
            openWorld = result;
            if (!showingWorldMap) WorldContents.Visibility = Visibility.Visible;
            WorldGroups.ItemsSource = result.Groups;
            WorldGroups.SelectedItem = result.Groups.FirstOrDefault(group => group.Level && group.ObjectCount > 0)
                ?? result.Groups.FirstOrDefault(group => group.ObjectCount > 0);
            SetWorldSummary(result);
            Log(T($"Wereldobjecten geladen · {result.Code} · {timer.Elapsed.TotalMilliseconds:0} ms",
                $"World object index loaded · {result.Code} · {timer.Elapsed.TotalMilliseconds:0} ms"));
        }
        catch (DllNotFoundException)
        {
            if (version != worldLoadVersion || current != "worlds") return;
            WorldDetails.Text = T("De SafeHouse-editorbridge ontbreekt in deze SDK-build.", "This SDK build is missing the SafeHouse editor bridge.");
            Log(WorldDetails.Text, true);
        }
        catch (Exception issue)
        {
            if (version != worldLoadVersion || current != "worlds") return;
            WorldDetails.Text = issue.Message;
            Log(issue.Message, true);
        }
    }

    private void SetWorldSummary(SafeHouseWorldBridge.World world)
    {
        var count = world.Groups.Sum(group => group.ObjectCount);
        WorldTitle.Text = world.Code == "dvd_menu" ? T("DVD-menu · dvd_menu", "DVD menu · dvd_menu")
            : string.IsNullOrWhiteSpace(world.Name) || world.Name == world.Code ? world.Code : $"{world.Name} · {world.Code}";
        var region = activeInstallation is { } game ? GameLabel(game) + " · " : "";
        WorldDetails.Text = region + T($"{world.Groups.Length:N0} groepen · {count:N0} objectrecords",
            $"{world.Groups.Length:N0} groups · {count:N0} object records");
        UpdatePlaytestControls();
        UpdateWorldInspector();
    }

    private void SelectWorldGroup(object sender, SelectionChangedEventArgs e)
    {
        if (!ready) return;
        ShowWorldObjects();
        UpdateWorldInspector();
    }

    private void FilterWorldObjects(object sender, TextChangedEventArgs e) { if (ready) ShowWorldObjects(); }

    private void ShowWorldObjects()
    {
        if (openWorld is null)
        {
            WorldObjects.ItemsSource = null;
            WorldSearchEmpty.Visibility = Visibility.Collapsed;
            return;
        }
        var query = WorldObjectQuery.Text.Trim();
        IEnumerable<WorldObjectRow> rows;
        if (query.Length == 0)
            rows = WorldGroups.SelectedItem is SafeHouseWorldBridge.Group group
                ? group.Objects.Select(item => new WorldObjectRow(group, item))
                : [];
        else
            rows = openWorld.Groups.SelectMany(group => group.Objects.Select(item => new WorldObjectRow(group, item)))
                .Where(row => row.Name.Contains(query, StringComparison.OrdinalIgnoreCase)
                    || row.Group.DisplayName.Contains(query, StringComparison.OrdinalIgnoreCase)
                    || row.Object.Oid.ToString(CultureInfo.InvariantCulture).Contains(query, StringComparison.Ordinal));
        var matches = rows.ToArray();
        WorldObjects.ItemsSource = matches;
        WorldSearchEmpty.Visibility = matches.Length == 0 && query.Length > 0 ? Visibility.Visible : Visibility.Collapsed;
    }

    private void SelectWorldObject(object sender, SelectionChangedEventArgs e) { if (ready) UpdateWorldInspector(); }

    private void UpdateWorldInspector()
    {
        UpdateWorldEditControls();
        if (current != "worlds" || openWorld is null) return;
        if (WorldObjects.SelectedItem is WorldObjectRow row)
        {
            var item = row.Object;
            InspectorName.Text = $"{row.Name} · {item.Oid}";
            InspectorDetails.Text = $"{row.Group.DisplayName}\nOID {item.Oid} · 0x{item.ClassId:X2}\nOffset {item.Offset:N0} · {item.Size:N0} bytes";
            return;
        }
        if (WorldGroups.SelectedItem is SafeHouseWorldBridge.Group group)
        {
            InspectorName.Text = group.DisplayName;
            InspectorDetails.Text = T($"{group.ObjectCount:N0} objectrecords", $"{group.ObjectCount:N0} object records");
            if (group.ScriptsPart.Length > 0) InspectorDetails.Text += "\n" + Path.GetFileName(group.ScriptsPart);
            return;
        }
        InspectorName.Text = openWorld.Code;
        InspectorDetails.Text = WorldDetails.Text;
    }

    private sealed record GameInstallChoice(SafeHouseInstallations.Installation Game, string Label, string Subtitle, string Path);
    private sealed record WorldObjectRow(SafeHouseWorldBridge.Group Group, SafeHouseWorldBridge.WorldObject Object)
    {
        public string Name => string.IsNullOrWhiteSpace(Object.ClassName) ? $"0x{Object.ClassId:X2}" : Object.ClassName;
    }
}
