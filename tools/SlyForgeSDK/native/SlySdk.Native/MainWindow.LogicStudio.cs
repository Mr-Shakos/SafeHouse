using System.IO;
using System.IO.Compression;
using System.Windows;

namespace SlySdk.Native;

public partial class MainWindow
{
    // Called before ProjectDisk.Open can offer to unpack a guest project.
    // Read just the ZIP directory here. LogicProject.Read still validates
    // the whole archive, schema and editable content before opening it.
    private bool TryOpenLogicProject(string file)
    {
        if (!Path.GetExtension(file).Equals(".slyn", StringComparison.OrdinalIgnoreCase)) return false;
        using (var stream = File.OpenRead(file))
        {
            if (stream.Length > 512L*1024*1024) return false;
            using var zip = new ZipArchive(stream, ZipArchiveMode.Read);
            if (!zip.Entries.Any(e => e.FullName == LogicDocument.Entry ||
                e.FullName.EndsWith("/" + LogicDocument.Entry, StringComparison.Ordinal))) return false;
        }
        OpenLogicStudio(Path.GetFullPath(file));
        return true;
    }

    private void OpenLogicStudio(string? requested = null)
    {
        if (guestCancellation != null || playtestRunning)
        {
            LogBuild(T("Wacht tot de build of speltest klaar is.", "Wait for the build or playtest to finish."), OutputLevel.Warning);
            return;
        }
        var game = activeInstallation == null ? null : SafeHouseInstallations.GuestRuntime(activeInstallation);
        var view = CreateLogicStudio(game, settings.Language != "en");
        view.Saved = path =>
        {
            RegisterRecent(path, view.CurrentFile?.Archive.Name ?? view.Document.Name);
            RecentProjects.ItemsSource = settings.Recent.ToArray();
        };
        if (requested != null) view.LoadFile(requested);
        view.ShowDialog();
        if (view.VehicleProject is { } vehicle) OpenLogicVehicle(vehicle);
    }

    private LogicStudioWindow CreateLogicStudio(SafeHouseInstallations.Installation? game, bool nl,
        LogicTestSession? smoke = null)
    {
        var edition = game == null || !File.Exists(game.RuntimePath) ? null : game.Region == "Europe" ? "PAL" : game.Region;
        LogicStudioWindow? view = null;
        view = new LogicStudioWindow(this, nl, edition,
            (doc, path, report) => RunVisualProject(view!, game, new(doc.Name, nl ? "Mod geëxporteerd" : "Mod exported",
                true, (temp, _, log, token) => LogicProject.Build(temp, doc, nl, log, token),
                smoke == null ? null : GuestWorkspace.Hash(doc.Encode())), path, report, smoke),
            () => BuildLogicModel(view!, nl), file =>
            {
                if (SameProject(projectPath, file))
                    throw new IOException(T("Dit project is ook open in Studio. Sla een kopie op.",
                        "This project is also open in Studio. Save a copy."));
            });
        return view;
    }

    private (string Name, byte[] Glb)? BuildLogicModel(Window owner, bool nl)
    {
        var window = new ModelBuilderWindow(ModelBuilderDocument.Blank(!nl), !nl, ReadEditPng, false)
        {
            Owner = owner, Icon = Icon, FontSize = FontSize, FontFamily = FontFamily,
            ReadLibrary = ReadModelBuilderLibrary, ReadSlyReference = LoadModelBuilderSlyReference,
            ReadModTextures = ModPngLibrary
        };
        window.PlaceInScene.Visibility = Visibility.Collapsed;
        window.SaveModel.Content = nl ? "Toevoegen aan Logica" : "Add to Logic";
        window.SaveModel.ToolTip = nl ? "Plaats het model als een nieuw object." : "Place the model as a new object.";
        if (window.ShowDialog() != true || window.SavedGlb is not { } glb || window.SavedDocument is not { } model)
            return null;
        return (model.Name, glb);
    }
}
