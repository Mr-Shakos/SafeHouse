using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;

namespace SlySdk.Native;

internal sealed partial class StudioAssistant
{
    private StudioMcpSession? bridge;
    private StudioAiRequest? shared;
    private TaskCompletionSource<bool>? pendingApproval;
    private readonly Dictionary<string,string> proposals = new(StringComparer.Ordinal);
    private string? currentProposal;
    private int linkEpoch;

    private void ToggleBridge(object sender,RoutedEventArgs e) => Safe(() =>
    {
        if (bridge != null)
        {
            EndBridge();
            Tell(T("Verbinding gestopt.","Connection stopped."));
        }
        else
        {
            _ = host.AssistantContext();
            int generation = ++linkEpoch;
            bridge = new StudioMcpSession(
                (peer, token) => ApproveAccess(generation,peer,token),
                (name,args,token) => Dispatcher.InvokeAsync(() => InvokeTool(generation,name,args,token),
                    DispatcherPriority.Normal,token).Task);
            PickFormat(this,null!);
            WatchBridge(bridge,generation);
            Tell(T("Wacht op de eerste aanvraag vanuit je app.","Waiting for a request from your app."));
        }
        Render();
    });
    private async void WatchBridge(StudioMcpSession link,int generation)
    {
        try { await link.Completion; } catch { }
        if (closed || generation != linkEpoch) return;
        EndBridge();
        Tell(T("De tijdelijke verbinding is gesloten.","The temporary connection closed."),true);
        Render();
    }
    private void PickFormat(object sender,SelectionChangedEventArgs e)
    {
        if (bridge == null) return;
        Config.Text = Format.SelectedIndex switch
        {
            0 => bridge.ClaudePowerShell,
            1 => bridge.CodexPowerShell,
            2 => bridge.DesktopJson,
            _ => bridge.CodexToml
        };
    }
    private void CopyConfiguration(object sender,RoutedEventArgs e) => Safe(() =>
    {
        if (bridge == null) return;
        Clipboard.SetText(Config.Text);
        Tell(T("Gekopieerd. Alleen geldig voor deze koppeling.","Copied. Valid for this connection only."));
    });
    private void EndBridge()
    {
        ++linkEpoch;
        pendingApproval?.TrySetResult(false);
        pendingApproval=null;
        if (JoinNotice != null) JoinNotice.Visibility=Visibility.Collapsed;
        bridge?.Dispose();
        bridge=null;
        shared=null;
        proposals.Clear();
        currentProposal=null;
        if (Config != null) Config.Clear();
    }
    private void Decide(object sender,RoutedEventArgs e) =>
        pendingApproval?.TrySetResult(sender==AllowClient);

    private async Task<bool> ApproveAccess(int generation,StudioMcpPeer peer,CancellationToken token)
    {
        var answer=new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        await Dispatcher.InvokeAsync(() =>
        {
            if (token.IsCancellationRequested || closed || generation!=linkEpoch || pendingApproval!=null ||
                bridge == null || AppsTab.IsChecked != true || Busy)
            { answer.TrySetResult(false); return; }
            pendingApproval=answer;
            JoinText.Text=T(
                $"Appnaam (niet geverifieerd)  {peer.ClientName} · PID {peer.BridgePid}\n",
                $"App name (unverified)  {peer.ClientName} · PID {peer.BridgePid}\n") +
                (peer.SingleRequest
                    ? T($"Eenmalige aanvraag voor {peer.Tool}.", $"One request for {peer.Tool}.")
                    : T("Dit programma kan tijdens deze verbinding context lezen, wijzigingen voorstellen en hun status opvragen.",
                        "While connected this program can read context, propose changes and ask about their status.")) +
                T(" Sta dit alleen toe als je de app net zelf hebt gestart.",
                  " Only allow this if you started the app yourself.");
            JoinNotice.Visibility=Visibility.Visible;
            Render();
            JoinNotice.BringIntoView();
        },DispatcherPriority.Normal,token);
        try { return await answer.Task.WaitAsync(token).ConfigureAwait(false); }
        finally
        {
            if (!Dispatcher.HasShutdownStarted) await Dispatcher.InvokeAsync(()=>
            {
                if (closed || pendingApproval!=answer) return;
                pendingApproval=null;
                JoinNotice.Visibility=Visibility.Collapsed;
                Render();
            });
        }
    }

    private void SetStatus(string status)
    {
        if (currentProposal != null && proposals.ContainsKey(currentProposal)) proposals[currentProposal]=status;
    }

    private JsonElement InvokeTool(int generation,string name,JsonElement args,CancellationToken token)
    {
        token.ThrowIfCancellationRequested();
        if (closed || generation != linkEpoch || bridge == null || AppsTab.IsChecked != true)
            throw new StudioMcpToolException("Studio connection closed.");
        if (name == "proposal_status")
        {
            string id = args.GetProperty("id").GetString()!;
            return JsonSerializer.SerializeToElement(new {status=proposals.GetValueOrDefault(id,"unknown")});
        }
        if (Busy || Reviewing) throw new StudioMcpToolException("A proposal is being reviewed in Studio. Wait for the creator.");
        try
        {
            if (name == "get_context")
            {
                shared = host.AssistantContext();
                Tell(T("Deelbare projectcontext opgevraagd.","The app requested project context."));
                return JsonSerializer.SerializeToElement(new {instructions=shared.Instructions,
                    context=JsonSerializer.Deserialize<JsonElement>(shared.Context)});
            }
            if (name == "plan_changes" && shared != null)
            {
                var preview = shared.Preview(args.GetProperty("plan").GetRawText());
                token.ThrowIfCancellationRequested();
                shared=null;
                Present(preview,"",T("Gekoppelde app","Linked app"));
                string id=Guid.NewGuid().ToString("N");
                currentProposal=id;
                if (proposals.Count >= 48) proposals.Remove(proposals.Keys.First());
                string status=Reviewing ? "pending" : "answered";
                proposals[id]=status;
                return JsonSerializer.SerializeToElement(new {id,status});
            }
            throw new StudioMcpToolException("Call get_context to obtain a current revision before sending a proposal.");
        }
        catch (StudioAiException issue)
        {
            Tell(issue.Message,true);
            throw new StudioMcpToolException("The proposal is invalid or stale. Request fresh context before retrying.");
        }
    }
}
