using System.IO;

namespace SlySdk.Native;

public partial class MainWindow
{
    // Keep the three entry points for F5 and the standard manifest required by GuestLibrary.
    internal const string BlankCpp = """
        #include <sly/sdk.h>

        int sly_mod_init() {
            return SLY_OK;
        }
        void sly_mod_update(float) {}
        void sly_mod_shutdown() {}
        """;

    private static ProjectArchive CreateEmptyGuest(string name, string author)
    {
        var mod = GuestWorkspace.CreateStarter(name, author: author);
        mod.Entries.Remove("src/message.cpp");
        mod.Entries.Remove("include/message.hpp");
        mod.SetText(GuestWorkspace.CppMain, BlankCpp + "\n");
        return mod;
    }

    private void OpenQuickStart(QuickGoal? suggested = null)
    {
        if (guestCancellation != null || playtestRunning || savingNativeWorld)
        {
            Log(T("Wacht tot de lopende actie klaar is om een project te maken.",
                  "Wait for the current operation to finish before starting a project."));
            return;
        }
        var picker = new QuickStartWindow(this, ShortcutTip, settings.Recent, ShaderStarterTitles.Where(title => ShaderSample(title) != null));
        if (suggested.HasValue) picker.ShowSetup(suggested.Value);
        if (picker.ShowDialog() != true) return;
        switch (picker.Goal)
        {
            case QuickGoal.Advanced: AdvancedProject(); return;
            case QuickGoal.Original: PickOriginalOverhead(); return;
            case QuickGoal.Model: Run("builder"); return;
            case QuickGoal.Rig: Run("rig-workshop"); return;
            case QuickGoal.Vehicle: OpenMobilityStudio(); return;
            case QuickGoal.Campaign: OpenCampaignStudio(createNew: true); return;
            case QuickGoal.Logic: Run("logic-studio"); return;
            case QuickGoal.Blender: Run("blender-studio"); return;
        }
        if (!StartQuickProject(picker)) return;
        Log(picker.Hint);
        if (picker.Goal == QuickGoal.World) EditDesignedLevel();
        if (picker.Goal == QuickGoal.Hud) OpenHudDesigner();
        if (picker.Goal == QuickGoal.Blank) Show("overview");
        if (picker.Goal == QuickGoal.Shader) OpenShaderWorkspace();
    }

    private ProjectArchive CreateShaderProject(string name, string author, QuickVariant kind)
    {
        if (kind is QuickVariant.Cinema or QuickVariant.StudioV2 or QuickVariant.LunaV2)
        {
            var title = kind switch
            {
                QuickVariant.StudioV2 => StudioLookTitle, QuickVariant.LunaV2 => LunaTitle, _ => CinematicTitle
            };
            var template = ReadShaderSample(ShaderSample(title) ?? throw new FileNotFoundException(title));
            template.Manifest["name"] = name;
            template.Manifest["author"] = author;
            return template;
        }
        var shader = GuestShaders.Starter(name, author);
        if (kind == QuickVariant.Neutral)
            shader.SetText(GuestShaders.Fragment, "vec3 sfShade(vec3 rgb, vec2 uv) {\n    return rgb;\n}\n");
        return shader;
    }

    private void OpenShaderWorkspace()
    {
        if (project != null && IsGuestProject && GuestShaders.Present(project))
        {
            var target = project.Entries.ContainsKey(GuestShaders.Fragment) ? GuestShaders.Fragment :
                GuestShaders.Stages.FirstOrDefault(project.Entries.ContainsKey) ?? GuestShaders.Pipeline;
            OpenText(target);
            if (ShaderEditing) RevealShaderCode();
            return;
        }
        OpenQuickStart(QuickGoal.Shader);
    }

    private bool StartQuickProject(QuickStartWindow picker)
    {
        var file = picker.FileName;
        CheckNewFolder();
        if (picker.Goal == QuickGoal.World && picker.Design != null)
            return CreateFromTemplate(file, picker.Design, picker.TemplateName);

        if (!ConfirmClose()) return false;
        CheckNewFolder();
        string author = Environment.UserName;
        switch (picker.Goal)
        {
            case QuickGoal.Code:
                var mod = picker.Bare
                    ? CreateEmptyGuest(Path.GetFileNameWithoutExtension(file), author)
                    : GuestWorkspace.CreateStarter(Path.GetFileNameWithoutExtension(file), author: author);
                Open(GuestWorkspace.CreateRecovered(mod, file));
                if (!picker.Bare && SameProject(projectPath, file)) OpenText("src/message.cpp");
                break;
            case QuickGoal.Hud:
                Open(CreateHudProject(file, author));
                break;
            case QuickGoal.Blank:
                StartProject(Path.GetFileNameWithoutExtension(file), author, demo:false, includeSourceExamples:false);
                WriteProject(file, export:false);
                break;
            case QuickGoal.Shader:
                var shader = CreateShaderProject(Path.GetFileNameWithoutExtension(file), author, picker.ShaderKind);
                Open(GuestWorkspace.CreateRecovered(shader, file));
                break;
            default: throw new InvalidOperationException();
        }
        return SameProject(projectPath, file);

        void CheckNewFolder()
        {
            ProjectDisk.CheckDestination(file);
            if (Path.Exists(Path.GetDirectoryName(file)))
                throw new IOException(T("De projectmap bestaat al. Kies een nieuwe naam.",
                    "The project folder already exists. Choose a new name."));
        }
    }
}
