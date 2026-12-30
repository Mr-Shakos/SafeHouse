using System.IO;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace SlySdk.Native;

public partial class MainWindow
{
    // Only the following grammar and the deliberately small context below go to the
    // planner. Names, file identifiers, model data and code stay in the local editor.
    private const string AiWorldInstructions = """
        Use only capabilities present in world context. Exact action keys, numbers are finite. No paths or labels.
        customLevel uses grid[y][x], integers 0..63, y down, two metres per cell. '.' walkable, '~' water or void,
        'x' crate, 's' spawn. NPC starts and points are listed separately. Work in order.
        level.generate requires canGenerate and layout islands|canals|courtyard, seed 0..2147483647, guards 0..8, crates 0..24.
        level.paint requires x,y,tile land|crate and optional width,height (1..64, top-left origin). The first land sets spawn.
        level.spawn requires x,y. level.npc adds one kind guard|endo|ecto at x,y, optionally points [[x,y],...].
        level.route replaces an existing NPC patrol by integer id and points [[x,y],...]. Empty points means stationary.
        Use free land. Up to 16 NPCs. Patrols automatically detour, then walk back. Max 32 points including detours.
        level.environment requires environment and a values object with a subset of:
        water,sky,clouds,moon,fog (boolean), waterColor,horizon,zenith,moonColor,fogColor (RGB triples 0..1),
        waterOpacity,waterReflection,foam,skyMix,cloudCover,cloudDensity,fogOpacity,fogNoise (0..1),
        waveHeight 0..250, waveLength 30..5000, waveSpeed -5..5, waterFlow [x,y] -5000..5000,
        exposure,warmth -1..1, contrast 0.5..1.5, saturation,moonLight,fogDensity 0..2, moonYaw -180..180,
        moonElevation -5..90, moonSize 0.25..20, cloudSpeed -8..8, cloudHeight 500..100000,
        fogNear 0..99000, fogFar 1..150000 and greater than fogNear, fogHeight 10..100000, fogBase -500000..500000.
        Distances in cm. waterLevel -400..200 cm only on customLevel. environmentValues shows existing overrides.
        Preserve switches unless asked. sceneObjects are up to 12 placements for reference, not addressable by index.
        scene.transform and scene.duplicate target only the originally selected scene object. scene.place uses selectedAsset.
        model.create requires canCreateModel, parts array of 1..24 objects with shape box|wedge|cylinder|plane,
        position [x,y,z], size [x,y,z] positive, color "#RRGGBB", optional rotation [x,y,z] degrees. Y is up.
        Model and scene actions accept optional absolute x,y,z (-10000..10000), rotation (yaw degrees -3600..3600),
        scale (0.001..1000). They affect the Studio scene and assets only, without spawning in a game.
        """;

    // Local comparison token only. The caller also checks session and SameWorkingCopy.
    private object AiWorldSelection() => (current, selected, AiWorldAsset(), activeInstallation, activeWorld, nativeWorldSession);

    private BrowserItem? AiWorldAsset() =>
        current == "assets" && AssetTiles.SelectedItem is BrowserItem { FromProject:true, Usage:null, Actor:null } item &&
        !LinkedTile(item) && item.Value.EndsWith(".glb", StringComparison.OrdinalIgnoreCase) &&
        project?.Entries.ContainsKey(item.Value) == true && shapes.ContainsKey(item.Value) ? item : null;

    private bool AiWorldOriginal => current == "worlds" && !HasDesignedLevel && !IsGuestProject &&
        activeInstallation is { Region: "Europe" or "USA" } game &&
        activeWorld is { Record: >= 2 and < 40, Code: not ("dvd_menu" or "sampler_menu") } world &&
        game.Worlds.Contains(world) && project?.Regions.Contains(game.Region) == true && nativeWorldSession == null;

    private string AiWorldContext()
    {
        if (project == null || platformDeveloperMode || nativeWorldSession != null) return "{}";
        var context = new JsonObject();
        if (!IsGuestProject) context["canCreateModel"] = true;
        static object Pose(Placement p) => new { x=p.X, y=p.Y, z=p.Z, rotation=p.Rotation, scale=p.Scale };
        var target = current == "scene" && selected is { } item && scene.Contains(item) && !IsLinkedVehicleAsset(item.Asset)
            ? item : null;
        if (target != null) context["selectedObject"] = JsonSerializer.SerializeToNode(Pose(target.Place));
        if (scene.Count != 0)
            context["sceneObjects"] = JsonSerializer.SerializeToNode(scene
                .Where(o => o != target && !IsLinkedVehicleAsset(o.Asset))
                .Take(target == null ? 12 : 11).Select(o => Pose(o.Place)));
        if (AiWorldAsset() != null) context["selectedAsset"] = true;
        byte[]? environment = null;
        if (HasDesignedLevel)
        {
            var level = LevelDesign.Read(project.Entries[LevelDesign.Entry], settings.Language != "en");
            context["customLevel"] = true;
            context["canGenerate"] = level.Spawn == null;
            context["environment"] = "custom";
            environment = LevelAtmosphere.Read(project);
            context["base"] = level.Base;
            context["landCells"] = level.CountLand();
            if (level.Spawn is { } start)
            {
                context["spawn"] = new JsonArray(start.X,start.Y);
                var grid = level.Land.Select(row => row.Replace('.','~').Replace('#','.').Replace('X','x')).ToArray();
                var spawnRow = grid[start.Y].ToCharArray();
                spawnRow[start.X] = 's';
                grid[start.Y] = new string(spawnRow);
                context["grid"] = JsonSerializer.SerializeToNode(grid);
            }
            context["npcs"] = JsonSerializer.SerializeToNode(level.Npcs.Select(n => new {
                id=n.Id, kind=n.Kind, x=n.X, y=n.Y, points=n.Route.Select(p => new[] {p.X,p.Y}) }));
        }
        else if (AiWorldOriginal)
        {
            context["environment"] = JsonSerializer.SerializeToNode(new { region=activeInstallation!.Region, level=activeWorld!.Record });
            environment = SafeHouseNativeWorldProject.LoadAtmosphere(project,activeInstallation!,activeWorld!);
        }
        if (environment != null) context["environmentValues"] = AiWorldValues(environment,HasDesignedLevel);
        return context.ToJsonString();
    }

    // Rewrite validated numbers so the context cannot contain arbitrary original
    // JSON text, source IDs, game water bounds, asset metadata or future fields.
    private static JsonObject AiWorldValues(byte[] environment, bool generated)
    {
        using var document = JsonDocument.Parse(environment);
        var values = new JsonObject();
        foreach (var field in document.RootElement.EnumerateObject())
        {
            switch (field.Name)
            {
                case "waterCenter" when generated:
                    values["waterLevel"] = field.Value[2].GetDouble();
                    break;
                case "water" or "sky" or "clouds" or "moon" or "fog":
                    values[field.Name] = field.Value.GetBoolean();
                    break;
                case "waterColor" or "horizon" or "zenith" or "moonColor" or "fogColor" or "waterFlow":
                    values[field.Name] = JsonSerializer.SerializeToNode(field.Value.EnumerateArray().Select(v => v.GetDouble()));
                    break;
                case "waterOpacity" or "waterReflection" or "foam" or "skyMix" or "cloudCover" or "cloudDensity" or
                     "fogOpacity" or "fogNoise" or "waveHeight" or "waveLength" or "waveSpeed" or "exposure" or
                     "warmth" or "contrast" or "saturation" or "moonLight" or "fogDensity" or "moonYaw" or
                     "moonElevation" or "moonSize" or "cloudSpeed" or "cloudHeight" or "fogNear" or "fogFar" or
                     "fogHeight" or "fogBase":
                    values[field.Name] = field.Value.GetDouble();
                    break;
            }
        }
        return values;
    }

    private sealed class AiWorldIssue(string message) : InvalidOperationException(message) { }

    private void AiWorldRequire(bool valid,string nl,string en)
    {
        if (!valid) throw new AiWorldIssue(T(nl,en));
    }

    private static void AiWorldKeys(JsonElement obj, params string[] allowed)
    {
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var field in obj.EnumerateObject())
            if (!seen.Add(field.Name) || !allowed.Contains(field.Name, StringComparer.Ordinal)) throw new JsonException();
    }

    private static int AiWorldInteger(JsonElement number, int min, int max)
    {
        if (number.ValueKind != JsonValueKind.Number || !number.TryGetInt32(out int n) || n < min || n > max)
            throw new JsonException();
        return n;
    }

    private static double AiWorldNumber(JsonElement number,double min,double max)
    {
        if (number.ValueKind != JsonValueKind.Number || !number.TryGetDouble(out double n) ||
            !double.IsFinite(n) || n < min || n > max) throw new JsonException();
        return n;
    }

    // Reject the whole plan on ANY thrown error. Only mutate a detached draft.
    private bool TryStageAiWorldAction(ProjectArchive draft, JsonElement action, out string review)
    {
        review = "";
        if (action.ValueKind != JsonValueKind.Object || !action.TryGetProperty("op", out var key) ||
            key.ValueKind != JsonValueKind.String || key.GetString() is not { } op ||
            op is not ("level.paint" or "level.generate" or "level.spawn" or "level.npc" or "level.route" or
                "level.environment" or "scene.transform" or "scene.duplicate" or "scene.place" or "model.create")) return false;
        AiWorldRequire(project != null && !ReferenceEquals(draft,project) && !platformDeveloperMode && nativeWorldSession == null,
            "Open een project en sluit de live 3D-editor voor deze bewerking.",
            "Open a project and close the live 3D editor for this edit.");
        try
        {
            review = op switch
            {
                "level.environment" => AiWorldEnvironment(draft,action),
                "scene.transform" or "scene.duplicate" or "scene.place" or "model.create" => AiWorldScene(draft,action,op),
                _ => AiWorldLevel(draft,action,op)
            };
            return true;
        }
        catch (AiWorldIssue) { throw; }
        catch (Exception ex) when (ex is InvalidDataException or InvalidOperationException or JsonException or
            ArgumentException or FormatException or OverflowException or KeyNotFoundException)
        {
            throw new AiWorldIssue(T($"Controleer de velden en grenzen van {op}. Het voorstel is niet toegepast.",
                $"Check the fields and limits for {op}. The proposal was not applied."));
        }
    }

    private static string AiWorldCell(LevelCell cell) => $"({cell.X}, {cell.Y})";
    private string AiWorldPatrol(IEnumerable<LevelCell> points) =>
        points.Any() ? string.Join(" → ",points.Select(AiWorldCell)) : T("stilstaand","stationary");

    private string AiWorldLevel(ProjectArchive draft,JsonElement action,string op)
    {
        AiWorldRequire(!GuestWorkspace.IsGuest(draft) && draft.Category=="world" && draft.Entries.ContainsKey(LevelDesign.Entry),
            "Open een eigen level in Levelontwerp.", "Open a custom Level Design project.");
        bool nl = settings.Language != "en";
        var level = LevelDesign.Read(draft.Entries[LevelDesign.Entry], nl);
        int Number(string name, int min, int max) => AiWorldInteger(action.GetProperty(name), min,max);
        LevelCell Point() => new(Number("x",0,63),Number("y",0,63));
        string result;

        if (op == "level.generate")
        {
            AiWorldKeys(action,"op","layout","seed","guards","crates");
            AiWorldRequire(level.Spawn == null, "Genereren kan alleen op een leeg rooster.",
                "Generation requires an empty grid.");
            var layout = action.GetProperty("layout").GetString() switch {
                "islands" => LevelLayout.Islands, "canals" => LevelLayout.Canals, "courtyard" => LevelLayout.Courtyard,
                _ => throw new JsonException()
            };
            int seed=Number("seed",0,int.MaxValue), guards=Number("guards",0,LevelDesignGenerator.MaxGuards),
                crates=Number("crates",0,LevelDesignGenerator.MaxCrates);
            level = LevelDesignGenerator.Create(layout,seed,guards,crates);
            int count = level.Land.Sum(row => row.Count(c => c == 'X'));
            string label = layout switch {
                LevelLayout.Islands => T("Eilanden","Islands"), LevelLayout.Canals => T("Grachten","Canals"),
                _ => T("Binnenplaats","Courtyard")
            };
            var spawn = AiWorldCell(level.Spawn!.Value);
            result = T($"{label} · start {spawn} · {level.CountLand()} landvakken · {level.Npcs.Count} patrouilles · {count} kisten · invoer {seed}",
                $"{label} · spawn {spawn} · {level.CountLand()} land tiles · {level.Npcs.Count} patrols · {count} crates · seed {seed}");
        }
        else if (op == "level.paint")
        {
            AiWorldKeys(action,"op","x","y","width","height","tile");
            var start = Point();
            int w = action.TryGetProperty("width",out var width) ? AiWorldInteger(width,1,64) : 1;
            int h = action.TryGetProperty("height",out var height) ? AiWorldInteger(height,1,64) : 1;
            if (start.X+w > 64 || start.Y+h > 64) throw new JsonException();
            char tile = action.GetProperty("tile").GetString() switch { "land" => '#', "crate" => 'X', _ => throw new JsonException() };
            int changed = 0;
            bool first = level.Spawn == null;
            for (int y=start.Y; y<start.Y+h; ++y)
            for (int x=start.X; x<start.X+w; ++x)
            {
                if (level.Land[y][x] == tile) continue;
                AiWorldRequire(level.Land[y][x] != 'X' && level.Paint(new(x,y),tile),
                    $"Vak ({x}, {y}) is bezet, ligt buiten het land of blokkeert een patrouille.",
                    $"Tile ({x}, {y}) is occupied, off land or blocks a patrol.");
                changed++;
            }
            string area = $"{w} × {h} · {AiWorldCell(start)}";
            result = tile == '#' ? T($"{changed} landvakken toegevoegd", $"Added {changed} land tiles")
                : T($"{changed} kisten geplaatst", $"Placed {changed} crates");
            result += " · " + area;
            if (first) result += T($" · start {AiWorldCell(start)}", $" · spawn {AiWorldCell(start)}");
        }
        else if (op == "level.spawn")
        {
            AiWorldKeys(action,"op","x","y");
            var cell = Point();
            AiWorldRequire(level.IsLand(cell.X,cell.Y) && !level.Npcs.Any(n => n.X == cell.X && n.Y == cell.Y),
                "Het startpunt moet op vrij land liggen.", "The spawn must be on free land.");
            var prior = level.Spawn is { } old ? AiWorldCell(old) : "—";
            result = T("Startpunt","Spawn") + $" · {prior} → {AiWorldCell(cell)}";
            level.Spawn = cell;
        }
        else
        {
            LevelNpc npc;
            if (op == "level.npc")
            {
                AiWorldKeys(action,"op","kind","x","y","points");
                var cell = Point();
                string kind = action.GetProperty("kind").GetString() ?? throw new JsonException();
                if (kind is not ("guard" or "endo" or "ecto")) throw new JsonException();
                AiWorldRequire(level.Npcs.Count < LevelDesign.MaxNpcs && level.IsLand(cell.X,cell.Y) &&
                    level.Spawn != cell && level.Npcs.All(n => n.X != cell.X || n.Y != cell.Y),
                    "Kies vrij land voor de bewaker. Er passen maximaal 16 bewakers op de kaart.",
                    "Choose free land for the guard. The map allows up to 16 guards.");
                int id = 1;
                while (level.Npcs.Any(n => n.Id == id)) ++id;
                npc = new LevelNpc { Id=id, Kind=kind, X=cell.X, Y=cell.Y };
                level.Npcs.Add(npc);
                result = T("Nieuwe NPC","New NPC") + $" #{id} · {kind} · {AiWorldCell(cell)}";
            }
            else
            {
                AiWorldKeys(action,"op","id","points");
                int id = Number("id",1,int.MaxValue);
                npc = level.Npcs.SingleOrDefault(n => n.Id == id) ??
                    throw new AiWorldIssue(T($"NPC #{id} bestaat niet.", $"NPC #{id} does not exist."));
                result = T($"Patrouille #{id} vervangen", $"Replace patrol #{id}") + " · " + AiWorldPatrol(npc.Route) + "\n";
                npc.Route.Clear();
                if (!action.TryGetProperty("points",out _)) throw new JsonException();
            }
            var from = new LevelCell(npc.X,npc.Y);
            if (action.TryGetProperty("points",out var points))
            {
                if (points.GetArrayLength() > LevelDesign.MaxRoute) throw new JsonException();
                foreach (var point in points.EnumerateArray())
                {
                    if (point.GetArrayLength() != 2) throw new JsonException();
                    var to = new LevelCell(AiWorldInteger(point[0],0,63),AiWorldInteger(point[1],0,63));
                    var leg = LevelNpcPaths.Plan(level,from,to) ?? throw new AiWorldIssue(T(
                        $"Geen wandelpad van {AiWorldCell(from)} naar {AiWorldCell(to)}.",
                        $"No walking path from {AiWorldCell(from)} to {AiWorldCell(to)}."));
                    AiWorldRequire(npc.Route.Count + leg.Count <= LevelDesign.MaxRoute,
                        "De patrouille heeft meer dan 32 punten met de omwegen.",
                        "The patrol needs more than 32 points including detours.");
                    npc.Route.AddRange(leg);
                    from = to;
                }
            }
            result += T(" · Nieuwe route "," · New route ") + AiWorldPatrol(npc.Route);
        }
        var encoded = level.Encode();
        LevelDesign.Read(encoded,nl,playable:true);
        draft.Entries[LevelDesign.Entry] = encoded;
        return result;
    }

    private string AiWorldEnvironment(ProjectArchive draft,JsonElement action)
    {
        AiWorldKeys(action,"op","values");
        var values = action.GetProperty("values");
        bool generated = !GuestWorkspace.IsGuest(draft) && draft.Category=="world" && draft.Entries.ContainsKey(LevelDesign.Entry);
        AiWorldRequire(generated || AiWorldOriginal,
            "Kies een eigen ontwerp of selecteer een origineel level in de juiste spelregio zonder live 3D-sessie.",
            "Choose a custom design or select an original level in the matching game region without a live 3D session.");
        var world = generated ? LevelAtmosphere.World : activeWorld!;
        var prior = generated ? LevelAtmosphere.Read(draft) :
            SafeHouseNativeWorldProject.LoadAtmosphere(draft,activeInstallation!,world);
        var profile = generated
            ? LevelAtmosphere.Draft(prior, LevelDesign.Read(draft.Entries[LevelDesign.Entry], settings.Language != "en").Base == "water")
            : prior != null ? JsonNode.Parse(prior)!.AsObject() : new JsonObject { ["version"]=1, ["world"]=world.Record };
        var seen = new HashSet<string>(StringComparer.Ordinal);
        var changes = new List<string>();
        string Display(JsonNode? value) => value switch {
            null => T("standaard","default"),
            JsonValue v when v.TryGetValue<bool>(out var on) => on ? T("aan","on") : T("uit","off"),
            _ => value.ToJsonString()
        };
        foreach (var field in values.EnumerateObject())
        {
            if (!seen.Add(field.Name)) throw new JsonException();
            var label = field.Name switch {
                "water" => "Water",
                "waterLevel" when generated => T("Waterhoogte (cm)","Water level (cm)"),
                "waterColor" => T("Waterkleur","Water colour"),
                "waterOpacity" => T("Dekking van water","Water opacity"),
                "waterReflection" => T("Waterreflectie","Water reflection"),
                "waterFlow" => T("Stroming (cm/s)","Flow (cm/s)"),
                "waveHeight" => T("Golfhoogte (cm)","Wave height (cm)"),
                "waveLength" => T("Golflengte (cm)","Wavelength (cm)"),
                "waveSpeed" => T("Golfsnelheid","Wave speed"),
                "foam" => T("Schuim","Foam"),
                "exposure" => T("Belichting","Exposure"),
                "contrast" => "Contrast",
                "saturation" => T("Verzadiging","Saturation"),
                "warmth" => T("Warmte","Warmth"),
                "moon" => T("Maanlicht","Moonlight"),
                "moonLight" => T("Lichtsterkte van de maan","Moonlight intensity"),
                "moonYaw" => T("Maanrichting (°)","Moon direction (°)"),
                "moonElevation" => T("Maanshoogte (°)","Moon elevation (°)"),
                "moonSize" => T("Maangrootte (°)","Moon size (°)"),
                "moonColor" => T("Maankleur","Moon colour"),
                "sky" => T("Eigen lucht","Custom sky"),
                "skyMix" => T("Luchtmenging","Sky blend"),
                "horizon" => "Horizon",
                "zenith" => T("Bovenlucht","Zenith"),
                "clouds" => T("Wolken","Clouds"),
                "cloudCover" => T("Bewolking","Cloud cover"),
                "cloudDensity" => T("Wolkendichtheid","Cloud density"),
                "cloudSpeed" => T("Wolkensnelheid","Cloud speed"),
                "cloudHeight" => T("Wolkenhoogte (cm)","Cloud altitude (cm)"),
                "fog" => T("Mist","Fog"),
                "fogNear" => T("Mistbegin (cm)","Fog start (cm)"),
                "fogFar" => T("Misteinde (cm)","Fog end (cm)"),
                "fogDensity" => T("Mistdichtheid","Fog density"),
                "fogOpacity" => T("Dekking van mist","Fog opacity"),
                "fogHeight" => T("Misthoogte (cm)","Fog height (cm)"),
                "fogBase" => T("Basishoogte van mist (cm)","Fog base (cm)"),
                "fogNoise" => T("Mistvariatie","Fog variation"),
                "fogColor" => T("Mistkleur","Fog colour"),
                _ => throw new JsonException()
            };
            JsonNode? before, after;
            if (field.Name == "waterLevel")
            {
                var centre = profile["waterCenter"]?.AsArray() ?? new JsonArray(0d,0d,0d);
                if (profile["waterCenter"] == null) profile["waterCenter"] = centre;
                before = centre[2];
                after = AiWorldNumber(field.Value,-400,200);
                centre[2] = after;
            }
            else
            {
                before = profile[field.Name];
                after = field.Value.ValueKind switch {
                    JsonValueKind.True or JsonValueKind.False => JsonValue.Create(field.Value.GetBoolean()),
                    JsonValueKind.Number => JsonValue.Create(AiWorldNumber(field.Value,-500000,500000)),
                    JsonValueKind.Array when field.Value.GetArrayLength() is 2 or 3 =>
                        JsonSerializer.SerializeToNode(field.Value.EnumerateArray().Select(v => AiWorldNumber(v,-5000,5000))),
                    _ => throw new JsonException()
                };
                profile[field.Name] = after;
            }
            if (!JsonNode.DeepEquals(before,after)) changes.Add($"{label} · {Display(before)} → {Display(after)}");
        }
        if (seen.Count == 0) throw new JsonException();
        var target = generated ? T("Eigen level","Custom level") :
            $"{activeInstallation!.Region} · level {world.Record}";
        if (changes.Count == 0) return target + T(" · geen wijziging"," · unchanged");
        // The native validators check the field-specific ranges, vector dimensions,
        // fog ordering and world number. Never replace linked water object IDs.
        var encoded = JsonSerializer.SerializeToUtf8Bytes(profile);
        try
        {
            if (generated) LevelAtmosphere.Store(draft,encoded);
            else SafeHouseNativeWorldProject.CaptureAtmosphere(draft,activeInstallation!,world,encoded);
        }
        catch (InvalidDataException)
        {
            throw new AiWorldIssue(T("Ongeldig omgevingsprofiel. Controleer de kleurwaarden, grenzen en afstanden van de mist.",
                "Invalid environment profile. Check colour values, limits and fog distances."));
        }
        return target + "\n" + string.Join("\n",changes);
    }

    private Placement AiWorldPlacement(JsonElement action, Placement original)
    {
        double Read(string key,double previous,double min,double max) =>
            action.TryGetProperty(key,out var v) ? AiWorldNumber(v,min,max) : previous;
        return new Placement(Read("x",original.X,-10000,10000), Read("y",original.Y,-10000,10000),
            Read("z",original.Z,-10000,10000), Read("rotation",original.Rotation,-3600,3600),
            Read("scale",original.Scale,.001,1000));
    }

    private static string AiWorldPose(Placement p) =>
        FormattableString.Invariant($"({p.X}, {p.Y}, {p.Z}) · {p.Rotation}° · ×{p.Scale}");

    private string AiWorldScene(ProjectArchive draft,JsonElement action,string op)
    {
        var items = ReadProjectScene(draft);
        var initial = new Placement(0,0,0,0,1);
        string review;
        if (op == "model.create")
        {
            AiWorldKeys(action,"op","parts","x","y","z","rotation","scale");
            AiWorldRequire(!GuestWorkspace.IsGuest(draft),"Maak het model in een klassiek Studio-project.",
                "Create the model in a classic Studio project.");
            var model = AiWorldModel(draft,action.GetProperty("parts"),out string details);
            model.Place = AiWorldPlacement(action,initial);
            items.Add(model);
            review = T("Nieuw bewerkbaar model in de scène","New editable model in the scene") +
                $" · {AiWorldPose(model.Place)}\n{details}";
        }
        else
        {
            AiWorldKeys(action,"op","x","y","z","rotation","scale");
            if (op == "scene.place")
            {
                var asset = AiWorldAsset() ?? throw new AiWorldIssue(T(
                    "Selecteer een bestaand GLB-model uit de projectassets.", "Select an existing GLB model in the project assets."));
                var next = AiWorldPlacement(action,initial);
                items.Add(new SceneItem(Guid.NewGuid().ToString("N"),asset.Label,asset.Value,next));
                review = T("Plaats het geselecteerde projectmodel in de scène","Place the selected project model in the scene")
                    + " · " + AiWorldPose(next);
            }
            else
            {
                if (current != "scene" || selected == null || !scene.Contains(selected) || IsLinkedVehicleAsset(selected.Asset))
                    throw new AiWorldIssue(T("Selecteer één bewerkbaar scèneobject.", "Select an editable scene object."));
                var item = items.Single(i => i.Id == selected.Id);
                var next = AiWorldPlacement(action,item.Place);
                if (op == "scene.duplicate")
                {
                    items.Add(new SceneItem(Guid.NewGuid().ToString("N"),item.Name + T(" · kopie"," · copy"),item.Asset,next));
                    review = T("Kopie van het geselecteerde scèneobject","Copy of the selected scene object") + " · " + AiWorldPose(next);
                }
                else
                {
                    review = T("Geselecteerd scèneobject","Selected scene object") + $" · {AiWorldPose(item.Place)} → {AiWorldPose(next)}";
                    item.Place = next;
                }
            }
        }
        ValidateProjectScene(draft,items);
        draft.SetText(ScenePath, JsonSerializer.Serialize(items,new JsonSerializerOptions { WriteIndented=true }));
        return review;
    }

    private SceneItem AiWorldModel(ProjectArchive draft,JsonElement parts,out string review)
    {
        AiWorldRequire(parts.GetArrayLength() is >= 1 and <= 24,"Kies 1 tot 24 onderdelen voor het model.",
            "Choose 1 to 24 parts for the model.");
        var geometry = AiParts(parts,out review);
        return AiSceneModel(draft,geometry);
    }

    private ModelBuilderPart[] AiParts(JsonElement parts,out string review)
    {
        if(parts.GetArrayLength() is <1 or >24) throw AiInvalid();
        static ModelBuilderPoint Vector(JsonElement values,double min,double max)
        {
            if (values.GetArrayLength() != 3) throw new JsonException();
            return new(AiWorldNumber(values[0],min,max),AiWorldNumber(values[1],min,max),AiWorldNumber(values[2],min,max));
        }
        static string XYZ(ModelBuilderPoint p) => FormattableString.Invariant($"({p.X}, {p.Y}, {p.Z})");
        var geometry = new List<ModelBuilderPart>();
        var summary = new List<string>();
        foreach (var part in parts.EnumerateArray())
        {
            AiWorldKeys(part,"shape","position","size","rotation","color");
            var (shape,name) = part.GetProperty("shape").GetString() switch {
                "box" => (ModelBuilderShape.Box,T("Blok","Box")), "wedge" => (ModelBuilderShape.Wedge,T("Wig","Wedge")),
                "cylinder" => (ModelBuilderShape.Cylinder,T("Cilinder","Cylinder")),
                "plane" => (ModelBuilderShape.Plane,T("Vlak","Plane")), _ => throw new JsonException()
            };
            var position = Vector(part.GetProperty("position"),-10000,10000);
            var size = Vector(part.GetProperty("size"),.001,1000);
            var rotation = part.TryGetProperty("rotation",out var angles) ? Vector(angles,-3600,3600) : default;
            string hex = part.GetProperty("color").GetString() ?? throw new JsonException();
            if (hex.Length != 7 || hex[0] != '#' || !hex.Skip(1).All(char.IsAsciiHexDigit)) throw new JsonException();
            string label = $"{name} {geometry.Count+1}";
            geometry.Add(ModelBuilderDocument.Primitive(shape,label,0) with {
                Translation=position, Scale=size, Rotation=rotation, Hex=hex.ToUpperInvariant()
            });
            summary.Add($"{label} · {hex} · {XYZ(position)} · ×{XYZ(size)} · {XYZ(rotation)}°");
        }

        review = string.Join("\n",summary);
        return geometry.ToArray();
    }

    private SceneItem AiSceneModel(ProjectArchive draft, ModelBuilderPart[] geometry)
    {
        // Reserve both keys as a pair, including existing sources whose GLB is missing.
        var occupied = draft.Entries.Keys.ToHashSet(StringComparer.OrdinalIgnoreCase);
        int n = 0;
        string asset;
        do { asset = $"assets/models/Studio-model-{++n}.glb"; }
        while (occupied.Contains(asset) || occupied.Contains(ModelBuilderSourcePath(asset)));
        var model = new ModelBuilderDocument($"Studio model {n}",geometry.ToArray());
        var glb = model.BuildGlb();
        var source = (model with { ArtifactSha256=ArtifactHash(glb) }).Encode();
        draft.Entries.Add(asset,glb);
        draft.Entries.Add(ModelBuilderSourcePath(asset),source);
        return new SceneItem(Guid.NewGuid().ToString("N"),model.Name,asset,new Placement(0,0,0,0,1));
    }

    // Preserve object identity because the existing scene history stores direct
    // SceneItem references. Validate both stacks before touching any live state.
    private sealed record AiSceneBatch(ProjectArchive Owner, int Session, SceneItem[] Existing,
        SceneItem[] Added, Placement[] Before, Placement[] After, SceneItem? Selection,
        SceneChange[] Changes, SceneChange[] Undo, SceneChange[] Redo, string[] NewModels);

    private AiWorldIssue AiSceneConflict() => new(T(
        "De scène of de bewerkingsgeschiedenis is gewijzigd. Controleer het voorstel opnieuw.",
        "The scene or edit history changed. Review the proposal again."));

    private AiSceneBatch? PrepareAiScene(ProjectArchive before, ProjectArchive draft)
    {
        if (LevelAtmosphere.Same(before.Entries.GetValueOrDefault(ScenePath),draft.Entries.GetValueOrDefault(ScenePath))) return null;
        if (project == null || !draft.Entries.ContainsKey(ScenePath)) throw AiSceneConflict();
        var original = before.Entries.ContainsKey(ScenePath) ? ReadProjectScene(before) : new List<SceneItem>();
        var next = ReadProjectScene(draft);
        if (scene.Count != original.Count || next.Count < original.Count) throw AiSceneConflict();
        var changes = new List<SceneChange>();
        for (int i=0; i<original.Count; ++i)
        {
            var a = original[i];
            var b = next[i];
            var live = scene[i];
            if (live.Id != a.Id || live.Asset != a.Asset || live.Name != a.Name || live.Place != a.Place ||
                b.Id != a.Id || b.Asset != a.Asset || b.Name != a.Name) throw AiSceneConflict();
            if (a.Place != b.Place) changes.Add(new SceneChange(live,-1,a.Place,b.Place));
        }
        for (int i=original.Count; i<next.Count; ++i)
            changes.Add(new SceneChange(next[i],i,null,next[i].Place));
        if (changes.Count == 0) return null;
        var added = next.Skip(original.Count).ToArray();
        return new AiSceneBatch(project,projectSession,scene.ToArray(),added,
            original.Select(i => i.Place).ToArray(),next.Select(i => i.Place).ToArray(),selected,
            changes.ToArray(),undo.ToArray(),redo.ToArray(),
            added.Select(i => i.Asset).Where(asset => !before.Entries.ContainsKey(asset)).Distinct().ToArray());
    }

    // Called synchronously by the reviewed commit or its rollback. The caller
    // publishes entries, schedules recovery and refreshes the UI once per plan.
    private void ApplyAiScene(AiSceneBatch? batch,bool forward)
    {
        if (batch == null) return;
        var expected = forward ? batch.Before : batch.After;
        IEnumerable<SceneChange> expectedUndo = forward ? batch.Undo : batch.Changes.Reverse().Concat(batch.Undo);
        if (project != batch.Owner || projectSession != batch.Session || scene.Count != expected.Length ||
            !undo.SequenceEqual(expectedUndo, ReferenceEqualityComparer.Instance) ||
            (forward ? !redo.SequenceEqual(batch.Redo, ReferenceEqualityComparer.Instance) : redo.Count != 0))
            throw AiSceneConflict();
        for (int i=0; i<scene.Count; ++i)
        {
            var item = i < batch.Existing.Length ? batch.Existing[i] : batch.Added[i-batch.Existing.Length];
            if (scene[i] != item || item.Place != expected[i]) throw AiSceneConflict();
        }
        scene.EnsureCapacity(batch.After.Length);
        undo.EnsureCapacity(batch.Undo.Length + batch.Changes.Length);
        redo.EnsureCapacity(batch.Redo.Length);
        if (forward)
        {
            scene.AddRange(batch.Added);
            foreach (var change in batch.Changes) undo.Push(change);
            redo.Clear();
            selected = batch.Changes[^1].Item;
        }
        else
        {
            scene.RemoveRange(batch.Existing.Length,batch.Added.Length);
            foreach (var change in batch.Changes) undo.Pop();
            foreach (var change in batch.Redo.Reverse()) redo.Push(change);
            selected = batch.Selection;
        }
        var target = forward ? batch.After : batch.Before;
        for (int i=0; i<target.Length; ++i) scene[i].Place = target[i];
        foreach (string asset in batch.NewModels)
        {
            shapes.Remove(asset);
            thumbnails.Remove(asset);
        }
    }
}
