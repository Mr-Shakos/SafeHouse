using System.IO;
using System.IO.Compression;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace SlySdk.Native;

internal static class SafeHouseWorldMods
{
    internal sealed record Draft(string Region, int Record, SafeHouseWorldEditing.Move Move);

    internal static async Task Build(SafeHouseInstallations.Installation game, IReadOnlyList<Draft> drafts,
        JsonObject metadata, IReadOnlyDictionary<string, byte[]> replacements, string destination,
        CancellationToken cancellationToken = default)
    {
        if (drafts.Count == 0 || drafts.Any(draft => !string.Equals(draft.Region, game.Region, StringComparison.OrdinalIgnoreCase)))
            throw new InvalidDataException("A world mod must contain edits for the active installation.");
        var sourceManifest = (JsonObject)metadata.DeepClone();
        sourceManifest["regions"] = new JsonArray(game.Region);
        var session = Directory.CreateTempSubdirectory("sly-sdk-playtest-");
        var staging = destination + $".{Guid.NewGuid():N}.building";
        try
        {
            var manifest = SafeHouseTexturePack.CreateManifest(sourceManifest);
            var worldSources = new JsonArray();
            var patches = new List<(string Source, string Prefix)>();
            foreach (var group in drafts.GroupBy(draft => draft.Record))
            {
                var world = game.Worlds.SingleOrDefault(world => world.Record == group.Key)
                    ?? throw new InvalidDataException($"World {group.Key} is missing in {game.Region}.");
                var path = Path.Combine(session.FullName, $"world-{world.Record}.zip");
                await SafeHouseWorldEditing.BuildOverlay(game, world, group.Select(draft => draft.Move).ToArray(), path, cancellationToken)
                    .ConfigureAwait(false);
                using (var original = ZipFile.OpenRead(path))
                using (var details = original.GetEntry("mod.json")!.Open())
                {
                    var nativeManifest = JsonNode.Parse(details)!.AsObject();
                    var format = nativeManifest["files_format"]?.GetValue<int>()
                        ?? throw new InvalidDataException("SafeHouse did not identify its native world format.");
                    if (manifest["files_format"] is JsonNode previous && previous.GetValue<int>() != format)
                        throw new InvalidDataException("The selected worlds use different native formats.");
                    manifest["files_format"] = format;
                    foreach (var source in nativeManifest["worlds"]!.AsArray()) worldSources.Add(source?.DeepClone());
                }
                patches.Add((path, $"files/Worlds/{world.Code}/"));
            }
            manifest["worlds"] = worldSources;
            if (replacements.Count > 0)
            {
                var path = Path.Combine(session.FullName, "textures.zip");
                SafeHouseTexturePack.Save(path, sourceManifest, replacements);
                patches.Add((path, "files/Textures/"));
            }

            using (var stream = new FileStream(staging, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            using (var package = new ZipArchive(stream, ZipArchiveMode.Create))
            {
                using (var info = new StreamWriter(package.CreateEntry("mod.json").Open(), new UTF8Encoding(false)))
                    info.Write(manifest.ToJsonString(new JsonSerializerOptions { WriteIndented = true }));
                var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                foreach (var (source, prefix) in patches)
                {
                    using var input = ZipFile.OpenRead(source);
                    foreach (var file in input.Entries)
                    {
                        if (file.FullName.Equals("mod.json", StringComparison.OrdinalIgnoreCase)) continue;
                        if (!file.FullName.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)
                            || file.FullName.Contains('\\') || file.FullName.Contains(':')
                            || file.FullName.Split('/').Any(piece => piece is "." or ".." or "")
                            || !names.Add(file.FullName))
                            throw new InvalidDataException($"Unexpected or duplicate SafeHouse mod file: {file.FullName}");
                        using var data = file.Open();
                        using var target = package.CreateEntry(file.FullName, CompressionLevel.Fastest).Open();
                        await data.CopyToAsync(target, cancellationToken).ConfigureAwait(false);
                    }
                }
            }
            cancellationToken.ThrowIfCancellationRequested();
            File.Move(staging, destination, overwrite: true);
        }
        finally
        {
            File.Delete(staging);
            SafeHousePlaytest.RemoveSession(session);
        }
    }
}
