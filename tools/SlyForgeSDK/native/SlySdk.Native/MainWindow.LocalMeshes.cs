using System.IO;
using System.Windows;
using Microsoft.Win32;

namespace SlySdk.Native;

public partial class MainWindow
{
    private string? indexedMeshDirectory, previewedObj;
    private IReadOnlyList<LocalPalMeshes.Entry> palMeshFiles = [];
    private IReadOnlyList<GltfModels.Part> objPreview = [];

    private bool BrowsingPalMeshes => current == "assets" && AssetSource.SelectedIndex == 1;
    private bool PagedAssetSource => BrowsingGameTextures || BrowsingPalMeshes;
    private static bool IsPalObj(BrowserItem item) => !item.FromProject && Path.GetExtension(item.Value)
        .Equals(".obj", StringComparison.OrdinalIgnoreCase);
    private static bool IsGltf(BrowserItem item) => Path.GetExtension(item.Value).Equals(".gltf", StringComparison.OrdinalIgnoreCase);

    private string? FindPalMeshDirectory()
    {
        if (Directory.Exists(settings.PalMeshDirectory)) return settings.PalMeshDirectory;
        var known = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments),
            "ps4", "Sly3Recomp", "assets", "meshes");
        return Directory.Exists(known) ? known : null;
    }

    private void IndexPalMeshes()
    {
        var directory = FindPalMeshDirectory();
        if (indexedMeshDirectory == directory) return;
        try { palMeshFiles = directory is null ? [] : LocalPalMeshes.Index(directory); }
        catch (Exception issue) when (issue is IOException or UnauthorizedAccessException)
        {
            palMeshFiles = [];
            Log(issue.Message, true);
        }
        indexedMeshDirectory = directory;
    }

    private void ChoosePalMeshes()
    {
        var dialog = new OpenFolderDialog
        {
            Title = T("Kies de map met PAL-meshexports", "Choose the folder with PAL mesh exports"),
            InitialDirectory = FindPalMeshDirectory() ?? Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments)
        };
        if (dialog.ShowDialog(this) != true) return;
        var files = LocalPalMeshes.Index(dialog.FolderName);
        if (files.Count == 0) throw new InvalidDataException(T("Deze map bevat geen OBJ-meshexports.", "This folder contains no OBJ mesh exports."));
        settings.PalMeshDirectory = indexedMeshDirectory = dialog.FolderName;
        palMeshFiles = files;
        WriteSettings();
        gameTexturePage = 0;
        if (AssetSource.SelectedIndex == 1) RefreshBrowser();
        else AssetSource.SelectedIndex = 1;
    }

    private IReadOnlyList<GltfModels.Part> ReadPalObj(string file)
    {
        if (previewedObj == file) return objPreview;
        var parts = LocalPalMeshes.Read(file);
        previewedObj = file;
        objPreview = parts;
        return objPreview;
    }

    private byte[] ReadPortableModel(BrowserItem model)
    {
        if (model.FromProject) return project!.Entries[model.Value];
        if (IsPalObj(model)) return GltfStaticMeshExport.Write(ReadAsset(model), model.Label);
        var source = File.ReadAllBytes(model.Value);
        return IsGltf(model) ? GltfMaterialEdit.EmbedGltf(source,
            file => GltfModels.ReadSidecar(Path.GetDirectoryName(model.Value)!, file)) : source;
    }
}
