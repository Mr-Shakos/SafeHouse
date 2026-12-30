namespace SlySdk.Native;

// Inspect saved level data without copying it, reading files from disk or sharing paths.
// This is a size and edition check. The packager still validates each payload and manifest.
internal sealed record GuestLevelBudget(int Pal, int Usa, long Bytes, int LargestObject,
    int LargestTable, bool Truncated, bool MissingEditions)
{
    internal int Count => Pal + Usa;
    internal bool TooMany => Count > GuestLevelParts.MaxCount;
    internal bool TooLarge => Bytes > GuestLevelParts.MaxTotalBytes;
    internal bool OversizedObject => LargestObject > GuestLevelParts.MaxBytes;
    internal bool OversizedTable => LargestTable > GuestLevelParts.TableBytes;
    internal bool Fits => !TooMany && !TooLarge && !OversizedObject && !OversizedTable && !Truncated;

    internal static GuestLevelBudget Read(ProjectArchive archive)
    {
        int pal = 0, usa = 0, objects = 0, tables = 0;
        long total = 0;
        bool truncated = false;
        foreach (var (key, bytes) in archive.Entries)
        {
            if (!key.StartsWith(GuestLevelParts.Root, StringComparison.Ordinal)) continue;
            var parts = key.Split('/', 5);
            if (parts.Length != 5 || parts[2] is not ("Europe" or "USA") || !GuestLevelParts.IsLevelFile(parts[4])) continue;
            if (parts[2] == "Europe") pal++;
            else usa++;
            if (GuestLevelParts.IsObjectFile(parts[4])) objects = Math.Max(objects, bytes.Length);
            else tables = Math.Max(tables, bytes.Length);
            total += bytes.Length;
            truncated |= bytes.Length < 2;
        }
        return new(pal, usa, total, objects, tables, truncated,
            pal != 0 && usa != 0 && GuestLevelParts.MissingLevels(archive).Length != 0);
    }

    internal object Report(bool pending, object? transfers = null) => new
    {
        scope = "saved_level_parts", pendingLevelEdits = pending, parts = Count, pal = Pal, usa = Usa,
        maxParts = GuestLevelParts.MaxCount, bytes = Bytes, maxBytes = GuestLevelParts.MaxTotalBytes,
        largestObjectsBytes = LargestObject, maxObjectsBytes = GuestLevelParts.MaxBytes,
        largestGroupsBytes = LargestTable, maxGroupsBytes = GuestLevelParts.TableBytes,
        withinSizeLimits = Fits, truncated = Truncated, missingRegionalLevels = MissingEditions,
        reviewableTransfers = transfers ?? Array.Empty<object>()
    };
}

public partial class MainWindow
{
    internal object? AssistantLevelBudget()
    {
        if (AssistantScope != this || project == null || !GuestWorkspace.IsGuest(project)) return null;
        var used = GuestLevelBudget.Read(project);
        return used.Report(nativeWorldSession is { Ready: true, RuntimeDirty: true },
            AssistantMoveReviews(used).Select(x => new { world=x.Level.Code, from=EditionLabel(x.Source), to=EditionLabel(x.Target) }).ToArray());
    }

    private string LevelBudgetSummary(GuestLevelBudget used)
    {
        // A single extra byte already blocks export. Round up so an oversize part
        // never looks as if it fits exactly.
        static string Size(long bytes, int unit) => (Math.Ceiling(bytes * 100d / unit) / 100d).ToString("0.##");
        var summary = T("Opgeslagen levelbestanden", "Saved level files") +
            $" · {used.Count}/{GuestLevelParts.MaxCount} (PAL {used.Pal} · USA {used.Usa})" +
            $" · {Size(used.Bytes,1048576)}/{GuestLevelParts.MaxTotalMiB} MiB";
        return summary + "\n" + T("Grootste Objects.bin", "Largest Objects.bin") +
            $" · {Size(used.LargestObject,1048576)}/{GuestLevelParts.MaxBytes / 1048576} MiB" +
            (used.LargestTable == 0 ? "" : $" · Groups.bin {Size(used.LargestTable,1024)}/{GuestLevelParts.TableBytes / 1024} KiB");
    }

    private string LevelBudgetAdvice(GuestLevelBudget used)
    {
        if (used.Truncated) return T("Een levelbestand is onvolledig. Heropen het level in de kaarteditor en bewaar het opnieuw.",
            "A level file is incomplete. Reopen the level in the map editor and save it again.");
        if (used.OversizedObject || used.OversizedTable)
            return (used.OversizedObject ? "Objects.bin" : "Groups.bin") +
                T(" is te groot. Controleer de originele groep en verminder nieuwe plaatsingen in die groep.",
                  " is too large. Check the original group and reduce new placements in that group.");
        return T("Verdeel de levels over meerdere mods. Houd PAL en USA voor elk level samen.",
            "Split the levels across mods. Keep PAL and USA for each level together.");
    }
}
