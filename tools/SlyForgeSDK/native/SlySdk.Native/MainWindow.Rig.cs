using System.IO;
using System.Security.Cryptography;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media.Media3D;
using Microsoft.Win32;

namespace SlySdk.Native;

public partial class MainWindow
{
    private GltfRig.Rig? rigPreview;

    private void ReadRigPreview(BrowserItem item)
    {
        rigPreview = null;
        if (!IsPalObj(item))
        {
            using var source = item.FromProject
                ? (Stream)new MemoryStream(project!.Entries[item.Value], writable: false) : File.OpenRead(item.Value);
            try { rigPreview = GltfRig.Read(source); }
            catch (Exception issue) when (issue is IOException or System.Text.Json.JsonException
                or ArgumentException or InvalidOperationException or IndexOutOfRangeException)
            {
                Log(issue.Message, true);
            }
        }
        UpdateRigPanel();
    }

    private void UpdateRigPanel()
    {
        var rig = current == "assets" ? rigPreview : null;
        RigFlag.Content = RigTitle.Text = T("Skelet", "Skeleton");
        RigFlag.Visibility = rig is null ? Visibility.Collapsed : Visibility.Visible;
        RigPanel.Visibility = rig is null ? Visibility.Collapsed : Visibility.Visible;
        RigInfo.Text = rig is null ? "" : T($"{rig.Joints.Length} joints · {rig.Skins} skins · {rig.Clips.Length} clips",
            $"{rig.Joints.Length} joints · {rig.Skins} skins · {rig.Clips.Length} clips");
        RigClips.Text = rig is null ? "" : string.Join(", ", rig.Clips);
        RigMoveLabel.Text = T("Lokale botpositie · X / Y / Z", "Local joint position · X / Y / Z");
        RigSaveJoint.Content = T("Pas botpositie toe", "Apply joint position");
        RigExportButton.Content = T("Exporteer model als GLB…", "Export model as GLB…");
        RigJoints.ItemsSource = rig?.Joints;
        ShowSelectedJoint();
        ShowRigLines(this, new RoutedEventArgs());
    }

    private void ShowRigLines(object sender, RoutedEventArgs e)
    {
        var points = new Point3DCollection();
        if (current == "assets" && RigFlag.IsChecked == true && rigPreview is { } rig)
            foreach (var joint in rig.Joints)
                if (joint.ParentPosition is { } parent && parent != joint.Position)
                {
                    points.Add(parent);
                    points.Add(joint.Position);
                }
        points.Freeze();
        RigLines.Points = points;
        var selection = new Point3DCollection();
        if (current == "assets" && RigFlag.IsChecked == true && RigJoints.SelectedItem is GltfRig.Joint selected)
        {
            var position = selected.Position;
            const double radius = .045;
            foreach (var axis in new[] { new Vector3D(radius, 0, 0), new Vector3D(0, radius, 0), new Vector3D(0, 0, radius) })
            {
                selection.Add(position - axis);
                selection.Add(position + axis);
            }
            if (selected.ParentPosition is { } parent && parent != position) { selection.Add(parent); selection.Add(position); }
        }
        selection.Freeze();
        RigSelectionLines.Points = selection;
    }

    private void SelectRigJoint(object sender, SelectionChangedEventArgs e)
    {
        if (RigJoints.SelectedItem is GltfRig.Joint) RigFlag.IsChecked = true;
        ShowSelectedJoint();
        ShowRigLines(this, new RoutedEventArgs());
    }

    private void ShowSelectedJoint()
    {
        var selected = RigJoints.SelectedItem as GltfRig.Joint;
        RigMoveFields.IsEnabled = selected is not null;
        if (selected is null) return;
        RigX.Text = Format(selected.LocalPosition.X);
        RigY.Text = Format(selected.LocalPosition.Y);
        RigZ.Text = Format(selected.LocalPosition.Z);
    }

    private void ApplyRigJoint()
    {
        if (AssetTiles.SelectedItem is not BrowserItem model || RigJoints.SelectedItem is not GltfRig.Joint joint) return;
        var position = new Point3D(Number(RigX.Text), Number(RigY.Text), Number(RigZ.Text));
        if (!float.IsFinite((float)position.X) || !float.IsFinite((float)position.Y) || !float.IsFinite((float)position.Z))
            throw new InvalidDataException(T("Deze botpositie valt buiten het GLB-bereik.", "This joint position exceeds the GLB range."));
        var modifiedModel = GltfMaterialEdit.MoveJoint(ReadPortableModel(model), joint.Node, position);
        StoreModelEdit(model, modifiedModel);
        RigFlag.IsChecked = true;
        RigJoints.SelectedItem = rigPreview?.Joints.FirstOrDefault(bone => bone.Node == joint.Node);
        RigJoints.ScrollIntoView(RigJoints.SelectedItem);
        ShowRigLines(this, new RoutedEventArgs());
        Log(T($"Botpositie opgeslagen in projectmodel · {joint.Label}", $"Joint position saved to project model · {joint.Label}"));
    }

    private void ExportRigModel()
    {
        if (AssetTiles.SelectedItem is not BrowserItem model) return;
        var picker = new SaveFileDialog { Filter = "Binary glTF|*.glb", DefaultExt = ".glb", FileName = SafeName(model.Label) + ".glb" };
        if (picker.ShowDialog(this) != true) return;
        File.WriteAllBytes(picker.FileName, ReadPortableModel(model));
        Log(T($"GLB geëxporteerd · {picker.FileName}", $"GLB exported · {picker.FileName}"));
    }

    private async Task SmokeRig(string output)
    {
        StartProject("Rig edit demonstration", "SlyForge SDK", false);
        Show("assets");
        Run("characters");
        var source = AssetTiles.Items.Cast<BrowserItem>().FirstOrDefault(model => model.Label == "Sly Cooper")
            ?? throw new InvalidOperationException("The local Sly Cooper asset is needed for the rig smoke check.");
        var originalHash = SHA256.HashData(File.ReadAllBytes(source.Value));
        AssetTiles.SelectedItem = source;
        if (rigPreview is not { Skins: > 0, Clips.Length: 2 } rig)
            throw new InvalidOperationException("The Sly preview did not expose its original skins and two clips.");
        var joint = rig.Joints.Single(joint => joint.Label.EndsWith("PAL_XF_73", StringComparison.Ordinal));
        RigJoints.SelectedItem = joint;
        if (!RigFlag.IsChecked.GetValueOrDefault() || RigSelectionLines.Points.Count < 6)
            throw new InvalidOperationException("Selecting a rig joint did not highlight it.");
        RigX.Text = Format(joint.LocalPosition.X + .25);
        ApplyRigJoint();
        if (AssetTiles.SelectedItem is not BrowserItem { FromProject: true } copy || rigPreview is not { } moved
            || Math.Abs(moved.Joints.Single(item => item.Node == joint.Node).LocalPosition.X - (joint.LocalPosition.X + .25)) > .002)
            throw new InvalidOperationException("The joint position was not persisted to a project GLB.");
        var saved = Path.Combine(output, "rig-edit.slyn");
        WriteProject(saved, false);
        Open(saved);
        if (!SHA256.HashData(File.ReadAllBytes(source.Value)).AsSpan().SequenceEqual(originalHash)
            || !project!.Entries.ContainsKey(copy.Value)) throw new InvalidOperationException("The original source or project roundtrip changed unexpectedly.");
        Show("assets");
        AssetTiles.SelectedItem = AssetTiles.Items.Cast<BrowserItem>().Single(item => item.Value == copy.Value);
        RigJoints.SelectedItem = rigPreview?.Joints.FirstOrDefault(bone => bone.Node == joint.Node);
        await Capture(Path.Combine(output, "sly-cooper-rig-edit.png"));
        File.WriteAllText(Path.Combine(output, "smoke-pass.txt"), "PASS · Sly Cooper rig · selected joint highlight · joint XYZ saved · .slyn roundtrip · original glTF unchanged");
    }
}
