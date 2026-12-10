using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Text.Json.Nodes;

namespace SlySdk.Native;

internal static class SafeHousePlaytest
{
    internal static ProcessStartInfo Prepare(
        SafeHouseInstallations.Installation installation, SafeHouseInstallations.World? world, DirectoryInfo session,
        JsonObject? manifest, IReadOnlyDictionary<string, byte[]> replacements, string? worldArchive = null)
    {
        var executable = installation.RuntimePath ?? throw new InvalidOperationException("SafeHouse runtime missing.");
        var profile = Path.Combine(session.FullName, "Profile");
        var mods = Path.Combine(profile, "Mods");
        Directory.CreateDirectory(mods);

        var start = new ProcessStartInfo(executable)
        {
            UseShellExecute = false,
            CreateNoWindow = true,
            WorkingDirectory = Path.GetDirectoryName(executable)!,
            RedirectStandardOutput = true,
            RedirectStandardError = true
        };
        Add("--data-dir", installation.DataDirectory);
        Add("--user-dir", profile);
        Add("--mods", mods);
        if (world is { } selected)
            Add("--world", selected.Record.ToString(CultureInfo.InvariantCulture));

        // Avoid inherited mod overrides from a SafeHouse session that launched the SDK.
        start.Environment.Remove("SLY3_MOD_PACKAGE");
        start.Environment.Remove("SLY2_MODS");
        if (worldArchive is not null || replacements.Count > 0)
        {
            var archive = worldArchive ?? Path.Combine(session.FullName, "playtest.sly3mod");
            var package = Path.Combine(session.FullName, "Package");
            if (worldArchive is null) SafeHouseTexturePack.Save(archive, manifest!, replacements);
            ZipFile.ExtractToDirectory(archive, package);
            File.Delete(archive);
            Add("--mod-package", package);
        }
        else
            start.ArgumentList.Add("--no-mod-packages");

        return start;

        void Add(string option, string value)
        {
            start.ArgumentList.Add(option);
            start.ArgumentList.Add(value);
        }
    }

    internal static void RemoveSession(DirectoryInfo session)
    {
        var temp = Path.TrimEndingDirectorySeparator(Path.GetFullPath(Path.GetTempPath()));
        if (!string.Equals(session.Parent?.FullName, temp, StringComparison.OrdinalIgnoreCase)
            || !session.Name.StartsWith("sly-sdk-playtest-", StringComparison.Ordinal)) return;
        try { session.Delete(recursive: true); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }
}
