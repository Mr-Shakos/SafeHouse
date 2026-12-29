using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Threading;

namespace SlySdk.Native;

public partial class MainWindow
{
    // --smoke-project-steps <folder outside the checkout>. No import dialog,
    // Blender process, game or external package operation is started here.
    private async Task SmokeProjectSteps(string output)
    {
        Directory.CreateDirectory(output);
        var report = new List<string>();
        var run = Directory.CreateDirectory(Path.Combine(output, "steps-" + Guid.NewGuid().ToString("N")[..8])).FullName;
        var prior = activeInstallation;
        var panel = OverviewPane;
        try
        {
            foreach (var language in new[] { "nl", "en" })
            {
                var folder = Directory.CreateDirectory(Path.Combine(run, language)).FullName;
                var compact = language == "nl";
                Width = compact ? MinWidth : 1440;
                Height = compact ? MinHeight : 900;
                FontSize = compact ? 16 : 13;
                Run("language-" + language);
                activeInstallation = null;

                StartProject("Harbor", "SDK test", demo: false, includeSourceExamples: false);
                WriteProject(Path.Combine(folder, "Harbor.slyn"), export: false);
                await Check("blank", "import", "scene", "blender-studio", "runtime-lua", "blank-sdk");
                Require(panel.PlayHint.Text == ChooseGameFilesTip && panel.PlaytestAction.IsEnabled &&
                    Equals(panel.PlaytestAction.Content, ChooseGameFilesLabel) && panel.BuildTarget.Text.Contains(".slyn")
                    && !HasLuaMod && scene.Count == 0, "Blank project must offer game selection and remain source only.");
                Click("scene");
                Require(current == "scene", "Scene link did not open the project scene.");

                var asset = Path.Combine(folder, "Door.glb");
                File.WriteAllBytes(asset, BeginnerHarborDoor().BuildGlb());
                AddExternal(asset);
                await Check("model", "scene", "blender-studio", "import");
                Require(scene.Count == 1 && panel.BuildSource.Text.Contains("GLB") && panel.BuildTarget.Text.Contains(".slyn"),
                    "Import must not create a game binding.");
                StartProject("Script", "SDK test", demo: false, includeSourceExamples: false);
                Run("overview");
                Click("runtime-lua");
                Require(HasLuaMod && current == "scripts" && sourcePath == SafeHouseLuaMods.ProjectSource, "Lua link failed.");
                await Check("lua", "runtime-lua");
                Require(panel.BuildTarget.Text.Contains(".sly3mod") && panel.ExportAction.IsEnabled && panel.BuildIssue.Text.Length == 0,
                    "Saving Lua offline must remain possible.");

                StartProject("Level", "SDK test", demo: false, includeSourceExamples: false);
                var level = new LevelDesign();
                project!.Manifest["category"] = "world";
                project.Entries[LevelDesign.Entry] = level.Encode();
                await Check("incomplete-level", "level-design-edit");
                Require(!panel.ExportAction.IsEnabled && panel.BuildIssue.IsVisible && panel.BuildIssue.Text.Length > 0,
                    "Incomplete level export needs a visible reason.");
                level.Paint(new LevelCell(32, 32), '#');
                project.Entries[LevelDesign.Entry] = level.Encode();
                RefreshProjectOverview();
                Require(panel.ExportAction.IsEnabled && panel.BuildIssue.Text.Length == 0 && panel.BuildPayload.Text.Contains("LevelDesign.json"),
                    "Level did not recover after adding walkable ground and a spawn.");

                foreach (var shader in new[] { false, true })
                {
                    var name = shader ? "Lighting" : "Callbacks";
                    var starter = shader ? GuestShaders.Starter(name, "SDK test") : GuestWorkspace.CreateStarter(name, author: "SDK test");
                    Open(GuestWorkspace.CreateRecovered(starter, Path.Combine(folder, name, name + ".slyn")));
                    var action = shader ? "shader-studio" : "guestMain";
                    await Check(shader ? "shader" : "cpp", action);
                    Require(Equals(panel.ValidateAction.Tag, "buildGuest") && panel.ValidateAction.IsVisible &&
                        panel.PlaytestAction.IsVisible && panel.ExportAction.IsVisible && panel.ExportAction.IsEnabled &&
                        panel.BuildPayload.Text.Contains("GLSL") == shader, "Wrong build or shader status.");
                    Click(action);
                    Require(current == "scripts" && sourcePath == (shader ? GuestShaders.Fragment : GuestWorkspace.CppMain),
                        "The overview did not open the correct source.");
                }

                async Task Check(string name, params string[] expected)
                {
                    Run("overview");
                    panel.OverviewScroll.ScrollToTop();
                    await Dispatcher.Yield(DispatcherPriority.ApplicationIdle);
                    panel.UpdateLayout();
                    var links = panel.NextLinks.Inlines.OfType<Hyperlink>().Select(h => h.Tag as string).ToArray();
                    Require(panel.IsVisible && panel.NextStepPanel.IsVisible && expected.All(link => links.Contains(link))
                        && panel.NextHeading.Text.StartsWith(compact ? "Volgende stap" : "Next step", StringComparison.Ordinal),
                        "Missing contextual actions for " + name);
                    Require(panel.OverviewScroll.ScrollableWidth < 1 && panel.NextDetail.ActualWidth > 0,
                        "Horizontal overflow in " + name);
                    foreach (var button in panel.BuildActions.Children.OfType<Button>())
                    {
                        var edge = button.TranslatePoint(new Point(button.ActualWidth, button.ActualHeight), panel.BuildActions);
                        Require(button.ActualWidth > 0 && edge.X <= panel.BuildActions.ActualWidth + 1 &&
                            edge.Y <= panel.BuildActions.ActualHeight + 1, "Clipped action " + button.Tag);
                    }
                    report.Add($"{language} · {name} · {panel.NextHeading.Text} · {string.Join(", ", links)}");
                    await Capture(Path.Combine(output, $"steps-{language}-{name}.png"));
                }
            }
        }
        finally { activeInstallation = prior; }
        report.Add("PASS · contextual controls and source transitions only. No package or game was launched.");
        File.WriteAllLines(Path.Combine(output, "project-steps-pass.txt"), report);

        void Click(string command)
        {
            var link = panel.NextLinks.Inlines.OfType<Hyperlink>().Single(h => Equals(h.Tag, command));
            link.RaiseEvent(new RoutedEventArgs(Hyperlink.ClickEvent));
        }

        static void Require(bool ok, string issue)
        {
            if (!ok) throw new InvalidOperationException(issue);
        }
    }
}
