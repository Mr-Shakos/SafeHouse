using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace SlySdk.Native;

public partial class MainWindow
{
    // Use the ordinary menu action and a private destination. No file chooser,
    // package activation, game, user profile, or source from the current user.
    // Only --shader-host also asks the installed shader validator to check GLSL.
    private async Task SmokeCinematicExample(string output)
    {
        if (!IsSmokeTest()) throw new InvalidOperationException();
        static void Need(bool condition, string detail)
        {
            if (!condition) throw new InvalidDataException("Cinematic v2 · " + detail);
        }
        // Surface shading runs while drawing the actual mesh. Its stored ordinal is stable,
        // and it cannot trap the neighbouring screen passes in the ordering control.
        string[] mixed = ["world", "material", "atmosphere", "bloom", "look"];
        Need(NeighbourScreenPass(mixed, 0, 1) == 2 && NeighbourScreenPass(mixed, 2, -1) == 0 &&
             NeighbourScreenPass(mixed, 1, 1) < 0 && NeighbourScreenPass(mixed, 1, -1) < 0 &&
             NeighbourScreenPass(mixed, 3, 1) < 0 && NeighbourScreenPass(mixed, 4, -1) < 0 &&
             NeighbourScreenPass(mixed, 0, -1) < 0 && NeighbourScreenPass(mixed, 5, 1) < 0,
            "surface pass and final grade stay fixed");
        output = Path.GetFullPath(output);
        var sample = ShaderSample(CinematicTitle) ?? throw new FileNotFoundException("Missing Cinematic v2.slyn in Studio Samples.");
        var digest = ProjectArchive.FileHash(sample);
        var original = ReadShaderSample(sample);
        var keys = GuestShaders.Stages.Concat(new[] { GuestShaders.Pipeline, GuestWorkspace.Manifest, GuestWorkspace.CppMain }).ToArray();
        var guid = original.Manifest["projectGuid"]?.ToString();
        Need(!string.IsNullOrEmpty(guid), "sample identity");
        var ids = new HashSet<string> { guid! };
        string prior = GuestWorkspace.CreateRecovered(GuestShaders.Starter("Starter", "Studio"),
            Path.Combine(output, "previous", "Starter.slyn"));
        Open(prior);
        Need(ShaderEditing && !HasPipeline(project), "v1 starting project");
        var source = project!;
        await SmokeShaderViews(output, prior);
        const string note = "\n// before opening the sample · vóór de kopie\n";
        CodeEditor.Document.Insert(CodeEditor.Document.TextLength, note);

        void Choose(string? folder, string id = CinematicMenuId)
        {
            var menu = ShaderExampleChoices(() => folder);
            var pick = menu.Items.OfType<MenuItem>().Single(item => AutomationProperties.GetAutomationId(item) == id);
            Need(pick.IsEnabled && menu.Items[3] is Separator, "separate editable project action");
            pick.RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
        }

        Choose(null);
        Need(source == project && modified && source.ReadText(GuestShaders.Fragment).EndsWith(note, StringComparison.Ordinal),
            "cancel preserves unsaved GLSL and active project");
        Save(false);
        var priorHash = ProjectArchive.FileHash(prior);
        Need(!modified && ProjectArchive.Load(prior).ReadText(GuestShaders.Fragment).EndsWith(note, StringComparison.Ordinal),
            "previous project retained");
        try { ShaderStarterDestination(Path.GetDirectoryName(prior)!, CinematicTitle); throw new InvalidOperationException("Nested checkout allowed."); }
        catch (IOException) { }

        foreach (var language in new[] { "nl", "en" })
        {
            Run("language-" + language);
            bool nl = language == "nl";
            Width = nl ? MinWidth : 1440;
            Height = nl ? MinHeight : 910;
            FontSize = nl ? 16 : 13;
            await System.Windows.Threading.Dispatcher.Yield(System.Windows.Threading.DispatcherPriority.ApplicationIdle);
            var menu = ShaderExampleChoices();
            menu.IsOpen = true;
            try
            {
                await System.Windows.Threading.Dispatcher.Yield(System.Windows.Threading.DispatcherPriority.ApplicationIdle);
                menu.UpdateLayout();
                var titles = new[] { StudioLookTitle, LunaTitle, nl ? "Filmisch v2" : CinematicTitle };
                for (int i = 0; i < titles.Length; ++i)
                {
                    var item = (MenuItem)menu.Items[i];
                    Need(item.IsVisible && item.ActualWidth >= 170 && item.ActualHeight >= 16 &&
                        item.Header.ToString()!.StartsWith(titles[i], StringComparison.Ordinal),
                        "localised entry for " + titles[i]);
                }
                CaptureCinematicMenu(menu, Path.Combine(output, $"cinematic-menu-{language}.png"));
            }
            finally { menu.IsOpen = false; }

            string folder = Path.Combine(output, "copy-" + language);
            Directory.CreateDirectory(folder);
            string expected = ShaderStarterDestination(folder, CinematicTitle);
            Choose(folder);
            await System.Windows.Threading.Dispatcher.Yield(System.Windows.Threading.DispatcherPriority.ApplicationIdle);
            Need(projectPath == expected && ShaderEditing && sourcePath == GuestShaders.Fragment &&
                !CodeEditor.IsReadOnly && HasPipeline(project) && PipelinePanel.IsExpanded && !playtestRunning,
                "editable copy and pipeline");
            var copy = project!;
            var actualId = copy.Manifest["projectGuid"]?.ToString();
            Need(!string.IsNullOrEmpty(actualId) && ids.Add(actualId), "independent project identity");
            Need(keys.All(k => original.Entries[k].SequenceEqual(copy.Entries[k])), "source and technique match sample");
            string pristine = copy.ReadText(GuestShaders.Fragment);
            CaptureValueForm(this, output, $"cinematic-{language}.png");
            CodeEditor.Document.Insert(CodeEditor.Document.TextLength, note);
            Need(copy.ReadText(GuestShaders.Fragment) == pristine + note, "editable GLSL");
            UndoShader(ShaderUndo, new RoutedEventArgs());
            Need(copy.ReadText(GuestShaders.Fragment) == pristine, "undo edit");
            if (modified) Save(false);
            string untouched = ProjectArchive.FileHash(expected);
            try { Choose(folder); throw new InvalidOperationException("Existing copy replaced."); }
            catch (IOException) { }
            Need(project?.Manifest["projectGuid"]?.ToString() == actualId && ProjectArchive.FileHash(expected) == untouched,
                "no replacement");
        }
        foreach (var (title, id, variant) in new[] {
            (StudioLookTitle, StudioLookMenuId, QuickVariant.StudioV2),
            (LunaTitle, LunaMenuId, QuickVariant.LunaV2) })
        {
            var template = ShaderSample(title) ?? throw new FileNotFoundException(title);
            var fingerprint = ProjectArchive.FileHash(template);
            var snapshot = ReadShaderSample(template);
            var copy = CreateShaderProject("My shader", "Studio", variant);
            Need(copy.Manifest["name"]?.ToString() == "My shader" &&
                keys.All(k => snapshot.Entries[k].SequenceEqual(copy.Entries[k])), "Quick start " + title);
            var expected = ShaderStarterDestination(output, title);
            Choose(output, id);
            await System.Windows.Threading.Dispatcher.Yield(System.Windows.Threading.DispatcherPriority.ApplicationIdle);
            Need(SameProject(projectPath, expected) && ShaderEditing &&
                sourcePath == GuestShaders.Fragment && !CodeEditor.IsReadOnly && HasPipeline(project) &&
                keys.All(k => snapshot.Entries[k].SequenceEqual(project!.Entries[k])) &&
                project!.Manifest["projectGuid"]?.ToString() is { Length: > 0 } unique &&
                unique != snapshot.Manifest["projectGuid"]?.ToString() && ids.Add(unique) &&
                ProjectArchive.FileHash(template) == fingerprint, "editable independent copy of " + title);
            CaptureValueForm(this, output, $"sample-{variant}.png");
            if (variant == QuickVariant.StudioV2) await SmokeStudioProfiles(output, expected, snapshot);
            else Need(studioProfileButton?.IsVisible != true, "unrelated sample has no Studio Look performance controls");
        }
        Need(ProjectArchive.FileHash(prior) == priorHash && ProjectArchive.FileHash(sample) == digest, "inputs unchanged");
        File.WriteAllText(Path.Combine(output, "cinematic-pass.json"), JsonSerializer.Serialize(new
        {
            digest, copies = ids.Count - 1, preservedSources = keys, languages = new[] { "nl", "en" },
            cancelPreservedEdit = true, refusedOverwrite = true, launched = false
        }));
    }

    private static void CaptureCinematicMenu(ContextMenu menu, string path)
    {
        var dpi = VisualTreeHelper.GetDpi(menu);
        var bmp = new RenderTargetBitmap((int)Math.Ceiling(menu.ActualWidth * dpi.DpiScaleX),
            (int)Math.Ceiling(menu.ActualHeight * dpi.DpiScaleY), dpi.PixelsPerInchX, dpi.PixelsPerInchY, PixelFormats.Pbgra32);
        bmp.Render(menu);
        var encoder = new PngBitmapEncoder();
        encoder.Frames.Add(BitmapFrame.Create(bmp));
        using var output = File.Create(path);
        encoder.Save(output);
    }
}
