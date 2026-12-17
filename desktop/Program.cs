using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace EmberDuel;

static class Program
{
    [STAThread]
    static void Main()
    {
        ApplicationConfiguration.Initialize();
        Application.Run(new MainForm());
    }
}

sealed class MainForm : Form
{
    private readonly WebView2 _web;
    private readonly GameHub _hub = new();

    public MainForm()
    {
        Text = "烬域 · 出刀对决";
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(1100, 720);
        Size = new Size(1280, 840);
        BackColor = Color.FromArgb(7, 6, 10);

        _web = new WebView2
        {
            Dock = DockStyle.Fill,
            DefaultBackgroundColor = Color.FromArgb(7, 6, 10),
        };
        Controls.Add(_web);
        Load += async (_, _) => await InitAsync();
        FormClosed += async (_, _) => await _hub.StopAsync();
    }

    private async Task InitAsync()
    {
        try
        {
            var userData = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "EmberDuel",
                "WebView2");
            Directory.CreateDirectory(userData);

            var env = await CoreWebView2Environment.CreateAsync(null, userData);
            await _web.EnsureCoreWebView2Async(env);

            var www = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "wwwroot"));
            _web.CoreWebView2.SetVirtualHostNameToFolderMapping(
                "ember.local",
                www,
                CoreWebView2HostResourceAccessKind.Allow);
            _web.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
            _web.CoreWebView2.Settings.AreDevToolsEnabled = false;

            _hub.OnMessageToUi += json =>
            {
                try
                {
                    BeginInvoke(() =>
                    {
                        _web.CoreWebView2?.PostWebMessageAsJson(json);
                    });
                }
                catch { /* ignore */ }
            };

            _web.CoreWebView2.WebMessageReceived += async (_, e) =>
            {
                try
                {
                    await HandleHostMessageAsync(e.TryGetWebMessageAsString());
                }
                catch (Exception ex)
                {
                    PostUi(new { t = "error", msg = ex.Message });
                }
            };

            _web.CoreWebView2.Navigate("https://ember.local/index.html");
        }
        catch (Exception ex)
        {
            MessageBox.Show(
                "无法启动游戏窗口。请安装 Microsoft Edge WebView2 运行时后再试。\n\n" + ex.Message,
                "烬域",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
            Close();
        }
    }

    private async Task HandleHostMessageAsync(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return;
        using var doc = JsonDocument.Parse(raw);
        var root = doc.RootElement;
        if (!root.TryGetProperty("cmd", out var cmdEl)) return;
        var cmd = cmdEl.GetString();

        switch (cmd)
        {
            case "hostStart":
            {
                var (ok, message, code, tip) = await _hub.StartAsync();
                PostUi(new { t = "host_result", ok, message, code, tip });
                break;
            }
            case "hostStop":
                await _hub.StopAsync();
                PostUi(new { t = "host_stopped" });
                break;
            case "sendGuest":
            {
                if (root.TryGetProperty("payload", out var payload))
                {
                    var json = payload.ValueKind == JsonValueKind.String
                        ? payload.GetString() ?? "{}"
                        : payload.GetRawText();
                    await _hub.SendToGuestAsync(json);
                }
                break;
            }
            case "decodeRoom":
            {
                var code = root.TryGetProperty("code", out var c) ? c.GetString() ?? "" : "";
                try
                {
                    var (ip, port) = RoomCode.Decode(code);
                    PostUi(new { t = "decode_result", ok = true, ip = ip.ToString(), port, ws = $"ws://{ip}:{port}/ember/" });
                }
                catch (Exception ex)
                {
                    PostUi(new { t = "decode_result", ok = false, msg = ex.Message });
                }
                break;
            }
        }
    }

    private void PostUi(object obj)
    {
        var json = JsonSerializer.Serialize(obj);
        _web.CoreWebView2?.PostWebMessageAsJson(json);
    }
}
