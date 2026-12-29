using System.Diagnostics;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

namespace SlySdk.Native;

public partial class MainWindow
{
    // Run under --smoke-studio-assistant in a fresh test directory. No real
    // account, prompt, existing project, profile, game, or external app is used.
    private async Task SmokeAssistant(string output)
    {
        if (!IsSmokeTest()) throw new InvalidOperationException();
        output = Path.GetFullPath(output);
        // The last line must survive an external timeout. Never log the prompt,
        // protocol payloads, local paths or account information.
        using var progress = new StreamWriter(new FileStream(Path.Combine(output, "assistant-progress.txt"),
            FileMode.CreateNew, FileAccess.Write, FileShare.Read), new UTF8Encoding(false)) { AutoFlush = true };
        var clock = Stopwatch.StartNew();
        string phase = "setup";
        void Step(string name) => progress.WriteLine($"{clock.ElapsedMilliseconds,7} ms {phase} {name}");
        List<string> checks = [];
        void Check(bool success, string name)
        {
            if (!success)
            {
                Step("FAIL " + name);
                throw new InvalidDataException("Assistant · "+name);
            }
            checks.Add(name);
            if (!name.StartsWith("control ", StringComparison.Ordinal)) Step("PASS " + name);
        }
        static void Press(Button b) => b.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        static async Task Pump() => await Dispatcher.Yield(DispatcherPriority.ApplicationIdle);
        static void Refused(Action run)
        {
            try { run(); }
            catch (StudioAiException) { return; }
            throw new InvalidDataException("Invalid proposal accepted.");
        }
        async Task Photo(StudioAssistant wnd,string label)
        {
            Step("capture " + label);
            await Pump();
            wnd.UpdateLayout();
            var view = (FrameworkElement)wnd.Content;
            var dpi = VisualTreeHelper.GetDpi(view);
            var shot = new RenderTargetBitmap((int)Math.Ceiling(view.ActualWidth*dpi.DpiScaleX),
                (int)Math.Ceiling(view.ActualHeight*dpi.DpiScaleY),dpi.PixelsPerInchX,dpi.PixelsPerInchY,PixelFormats.Pbgra32);
            shot.Render(view);
            var enc = new PngBitmapEncoder();
            enc.Frames.Add(BitmapFrame.Create(shot));
            using var file = new FileStream(Path.Combine(output,label+".png"),FileMode.CreateNew);
            enc.Save(file);
            Check(wnd.BodyScroll.ScrollableWidth < 1 && wnd.BodyScroll.ViewportHeight > 30, "layout "+label);
            foreach (var b in new[]{wnd.Connect, wnd.Apply,wnd.Discard,wnd.RunExample,wnd.ContextButton,wnd.Revert,
                wnd.CopyConfig,wnd.Prev,wnd.Play,wnd.Next,wnd.Bridge,wnd.UsePrompt})
                Check(!b.IsVisible || b.ActualWidth >= b.DesiredSize.Width - b.Margin.Left - b.Margin.Right - 1,"control "+label+" "+b.Name);
        }
        static string Ask(StudioAiRequest c,string actions) =>
            "{\"revision\":\""+c.Revision+"\",\"summary\":\"Test\",\"actions\":"+actions+"}";
        StudioAssistant WindowForSmoke(string id)
        {
            var client = new ChatGptPlanClient(settings.Language != "en",Path.Combine(output,id),
                new DenyAssistantInternet(), _=>throw new InvalidOperationException("No browser in smoke."));
            assistant = new StudioAssistant(this,settings.Language != "en",client);
            assistant.Show();
            assistant.Closed += (_,_) => assistant = null;
            return assistant;
        }

        Step("locate Cinematic v2.slyn");
        string source = ShaderSample(CinematicTitle) ?? throw new FileNotFoundException(
            "Missing Cinematic v2.slyn in Samples/shader-studio or GuestSDK/samples/shader-studio.");
        var hash = ProjectArchive.FileHash(source);
        Step("validate Cinematic v2.slyn");
        var fixture = ReadShaderSample(source);
        var guids = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        Check(Guid.TryParse(fixture.Manifest["projectGuid"]?.ToString(), out var sampleId)
            && guids.Add(sampleId.ToString("D")), "valid sample identity");
        foreach (var language in new[]{"nl","en"})
        {
            phase = language;
            Step("start level");
            Run("language-"+language);
            var id=language+"-";
            modified=false;
            string file=Path.Combine(output,id+"custom.slyn");
            Check(CreateDesignedLevel(file,true),"created local level");
            var wnd=WindowForSmoke(id+"offline");
            await Pump();
            Check(!wnd.Composer.IsVisible && wnd.Connect.IsVisible, "no account");
            await Photo(wnd,id+"home");
            var original=CaptureProject();
            var c=AssistantContext();
            Check(!c.Context.Contains(output,StringComparison.OrdinalIgnoreCase) && !c.Context.Contains("private-source"),
                "no filenames");
            Refused(()=>c.Preview(Ask(c,"[{\"op\":\"level.paint\",\"x\":1,\"x\":4,\"y\":1,\"tile\":\"land\"}]")));
            Refused(()=>c.Preview(Ask(c,"[{\"op\":\"level.paint\",\"x\":0,\"y\":1,\"tile\":\"land\"},{\"op\":\"shell\"}]")));
            Refused(()=>c.Preview(Ask(c,"[{\"op\":\"level.npc\",\"kind\":\"ecto\",\"x\":9,\"y\":9}]")));
            Refused(()=>c.Preview(Ask(c,"[{\"op\":\"level.generate\",\"layout\":\"canals\",\"seed\":42,\"guards\":17,\"crates\":1}]")));
            Check(SameWorkingCopy(original,CaptureProject()), "invalid proposals atomic");
            var plan=c.Preview(c.Walkthrough!);
            Check(plan.Steps.Count==3 && SameWorkingCopy(original,CaptureProject()),"three real frames");
            Press(wnd.OpenExample);
            await Pump();
            Check(wnd.Apply.IsVisible && wnd.Steps.Children.Count==3,"review shown");
            for (int i=0;i<3;i++)
            {
                Press((Button)wnd.Steps.Children[i]);
                await Photo(wnd,id+"stage-"+(i+1));
            }
            wnd.Width=354;
            wnd.Height=506;
            await Photo(wnd,id+"narrow");
            wnd.Width=496;
            wnd.Height=745;
            Press(wnd.Apply);
            var level=LevelDesign.Read(project!.Entries[LevelDesign.Entry],language=="nl",playable:true);
            Check(level.Npcs.Count==1 && level.CountLand()==144 && level.Npcs[0].Route.Count>=3 && modified,
                "island + guard + linked path");
            Refused(plan.Apply);
            var state=AssistantContext();
            Check(state.Context.Contains("\"grid\"") && state.Context.Contains("\"points\""),"updated grid/route context");
            var env=state.Preview(state.Walkthrough!);
            Check(env.Steps.Count==2,"local environment proposal");
            ChangeHistory(false);
            Check(SameWorkingCopy(original,CaptureProject()),"one-step undo");
            Refused(env.Apply);
            ChangeHistory(true);
            Check(SameWorkingCopy(plan.Steps[^1].Frame,CaptureProject()),"one-step redo");
            Press(wnd.Revert);
            Check(SameWorkingCopy(original,CaptureProject()),"revert proposal");
            var generated=AssistantContext();
            var next=generated.Preview(Ask(generated,"[{\"op\":\"level.generate\",\"layout\":\"islands\",\"seed\":42,\"guards\":3,\"crates\":8}]"));
            next.Apply();
            Check(LevelDesign.Read(project!.Entries[LevelDesign.Entry],language=="nl",playable:true).Npcs.Count==3,
                "generate + guards");
            UndoAssistantChange();
            Check(SameWorkingCopy(original,CaptureProject()),"undo generator");
            modified=false;
            StartProject("Studio scene", "QA", false, includeSourceExamples:false);
            Show("scene");
            await Pump();
            Refused(plan.Apply);
            var blank=CaptureProject();
            var sceneRequest=AssistantContext();
            Check(sceneRequest.Walkthrough!=null,"scene model available");
            Press(wnd.RunExample);
            await Pump();
            Check(wnd.Steps.Children.Count==1,"one model");
            Press(wnd.Next);
            await Photo(wnd,id+"model");
            Press(wnd.Apply);
            Check(selected!=null && selected.Asset.EndsWith(".glb",StringComparison.OrdinalIgnoreCase)
                && project!.Entries.ContainsKey(selected.Asset), "new GLB");
            Press(wnd.Revert);
            Check(SameWorkingCopy(blank,CaptureProject()),"undo model");
            modified=false;
            // Opening a standalone guest .slyn asks the user to select a parent.
            // Publish a complete, uniquely identified checkout per language first.
            Step("create shader checkout");
            var shaderRoot = Path.Combine(output, id + "shader");
            var shaderFile = GuestWorkspace.CreateRecovered(fixture, Path.Combine(shaderRoot, id + "shader.slyn"));
            Check(File.Exists(Path.Combine(shaderRoot, GuestWorkspace.Marker)), "shader checkout marker");
            Step("open shader checkout");
            Open(shaderFile);
            Check(projectPath == shaderFile && guestWorkspace?.Root == shaderRoot &&
                Guid.TryParse(project?.Manifest["projectGuid"]?.ToString(), out var copyId)
                && guids.Add(copyId.ToString("D")), "independent shader checkout");
            Step("open shader fragment");
            OpenText(GuestShaders.Fragment);
            await Pump();
            Check(ShaderEditing && HasPipeline(project) && sourcePath == GuestShaders.Fragment &&
                !CodeEditor.IsReadOnly, "editable Cinematic v2 fragment");
            Step("review shader actions");
            var prior=CaptureProject();
            var req=AssistantContext();
            Check(!req.Context.Contains("sfShade") && !req.Context.Contains("src/") && !req.Context.Contains("shaderFile"),"no shader source");
            Refused(()=>req.Preview(Ask(req,"[{\"op\":\"shader.pipeline\",\"values\":{\"airRayBlue\":3}}]")));
            Refused(()=>req.Preview(Ask(req,"[{\"op\":\"shader.pipeline\",\"passes\":[\"water\",\"water\"]}]")));
            Refused(()=>req.Preview(Ask(req,"[{\"op\":\"shader.point\",\"row\":[1,4,0,0,0,6,255,255,255,50]}]")));
            Refused(()=>req.Preview(Ask(req,"[{\"op\":\"shader.look\",\"values\":{\"intensity\":0.61}}]")));
            var edits=req.Preview(Ask(req,"[{\"op\":\"shader.look\",\"values\":{\"intensity\":0.60}},{\"op\":\"shader.point\",\"row\":[214,4,0,0,0,80,255,202,144,50]}]"));
            edits.Apply();
            Check(SameWorkingCopy(edits.Steps[^1].Frame,CaptureProject()),"look and point");
            UndoAssistantChange();
            Check(SameWorkingCopy(prior,CaptureProject()),"shader undo");
            Press(wnd.RunExample);
            await Pump();
            Check(wnd.Steps.Children.Count==2,"shader steps");
            Press((Button)wnd.Steps.Children[1]);
            await Photo(wnd,id+"shader");
            Press(wnd.Apply);
            Check(!SameWorkingCopy(prior,CaptureProject()),"applied shader");
            Press(wnd.Revert);
            Check(SameWorkingCopy(prior,CaptureProject()),"shader restored");
            wnd.AppsTab.IsChecked=true;
            await Pump();
            await Photo(wnd,id+"apps");
            if (language=="nl") await SmokeAssistantBridge(wnd,output,Step);
            Step("close assistant");
            wnd.Close();
            await Pump();
            Check(assistant==null,"close");
            modified=false;
        }
        phase = "finish";
        Check(ProjectArchive.FileHash(source)==hash,"no change to sample");
        File.WriteAllLines(Path.Combine(output,"assistant-ok.txt"),checks);
    }

    private sealed class DenyAssistantInternet : System.Net.Http.HttpMessageHandler
    {
        protected override Task<System.Net.Http.HttpResponseMessage> SendAsync(
            System.Net.Http.HttpRequestMessage request,CancellationToken token) => throw new InvalidOperationException("Network disabled.");
    }

    private async Task SmokeAssistantBridge(StudioAssistant wnd,string output,Action<string> step)
    {
        if (!IsSmokeTest() || project == null) throw new InvalidOperationException();
        static void Press(Button b) => b.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        step("bridge setup");
        Press(wnd.Bridge);
        wnd.Format.SelectedIndex = 2;
        using var cfg=JsonDocument.Parse(wnd.Config.Text);
        var server=cfg.RootElement.GetProperty("mcpServers").EnumerateObject().Single().Value;
        var start=new ProcessStartInfo(Environment.ProcessPath!) { UseShellExecute=false,CreateNoWindow=true,
            RedirectStandardInput=true,RedirectStandardOutput=true,StandardInputEncoding=new UTF8Encoding(false),
            StandardOutputEncoding=new UTF8Encoding(false),WorkingDirectory=output };
        start.ArgumentList.Add("--studio-mcp");
        start.ArgumentList.Add(server.GetProperty("args")[1].GetString()!);
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(60));
        using var child=Process.Start(start) ?? throw new InvalidOperationException();
        try
        {
            void Send(object message) {child.StandardInput.WriteLine(JsonSerializer.Serialize(message));child.StandardInput.Flush();}
            async Task<JsonElement> Receive(int id)
            {
                step("bridge wait for reply " + id);
                string response=await child.StandardOutput.ReadLineAsync(timeout.Token) ?? throw new EndOfStreamException();
                var doc=JsonSerializer.Deserialize<JsonElement>(response);
                if(doc.GetProperty("id").GetInt32()!=id || !doc.TryGetProperty("result",out var result))
                    throw new InvalidDataException("MCP reply "+id);
                return result;
            }
            Task<JsonElement> Call(int id,string tool,object input, bool error=false)
            {
                Send(new{jsonrpc="2.0",id,method="tools/call",@params=new{name=tool,arguments=input}});
                return Answer(id,error);
            }
            async Task<JsonElement> Answer(int id,bool error)
            {
                var response=await Receive(id);
                bool actual=response.TryGetProperty("isError",out var flag) && flag.GetBoolean();
                if (actual!=error) throw new InvalidDataException("MCP interaction "+id);
                return actual ? default :
                    JsonSerializer.Deserialize<JsonElement>(response.GetProperty("content")[0].GetProperty("text").GetString()!);
            }
            async Task Approval(bool consent)
            {
                step(consent ? "bridge wait for consent" : "bridge wait for refusal");
                while(!wnd.JoinNotice.IsVisible) await Task.Delay(28,timeout.Token);
                Press(consent ? wnd.AllowClient : wnd.RejectClient);
                while(wnd.JoinNotice.IsVisible) await Task.Delay(28,timeout.Token);
            }
            Send(new{jsonrpc="2.0",id=0,method="initialize",@params=new{protocolVersion="2025-11-25",
                capabilities=new{},clientInfo=new{name="Offline Fixture",version="1.0"}}});
            await Receive(0);
            Send(new{jsonrpc="2.0",method="notifications/initialized"});
            var denied=Call(1,"get_context",new{},true);
            await Approval(false);
            await denied;
            var granted=Call(2,"get_context",new{});
            await Approval(true);
            var context=(await granted).GetProperty("context");
            var snapshot=CaptureProject();
            var proposal=new {revision=context.GetProperty("revision").GetString(),summary="Offline",
                actions=new[]{new {op="shader.look",values=new{intensity=0.40}}}};
            var review=await Call(3,"plan_changes",new{plan=proposal});
            var proposalId=review.GetProperty("id").GetString();
            if (review.GetProperty("status").GetString()!="pending" || !wnd.Apply.IsVisible ||
                !SameWorkingCopy(snapshot,CaptureProject())) throw new InvalidDataException("MCP premature application");
            Press(wnd.Apply);
            var status=await Call(4,"proposal_status",new{id=proposalId});
            if (status.GetProperty("status").GetString()!="applied" ||
                SameWorkingCopy(snapshot,CaptureProject())) throw new InvalidDataException("MCP review");
            Press(wnd.Revert);
            status=await Call(5,"proposal_status",new{id=proposalId});
            if(status.GetProperty("status").GetString()!="undone" ||
               !SameWorkingCopy(snapshot,CaptureProject())) throw new InvalidDataException("MCP undo");
            Press(wnd.Bridge);
            await Call(6,"get_context",new{},true);
            step("bridge wait for exit");
            child.StandardInput.Close();
            await child.WaitForExitAsync(timeout.Token);
            if(child.ExitCode!=0) throw new InvalidDataException("MCP bridge exit");
            File.WriteAllText(Path.Combine(output,"mcp-live-ui.txt"),"denied → accepted → context → pending → applied → undone → revoked\n");
        }
        finally
        {
            if (!child.HasExited) { child.StandardInput.Close(); await child.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(15)); }
        }
    }
}
