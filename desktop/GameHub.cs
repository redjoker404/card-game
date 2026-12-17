using System.Collections.Concurrent;
using System.Net;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;

namespace EmberDuel;

sealed class GameHub : IAsyncDisposable
{
    private readonly ConcurrentDictionary<Guid, WebSocket> _clients = new();
    private HttpListener? _listener;
    private CancellationTokenSource? _cts;
    private Guid? _guestId;

    public string? RoomCodeValue { get; private set; }
    public string? HostIp { get; private set; }
    public int Port { get; private set; }
    public bool IsRunning => _listener?.IsListening == true;

    public event Action<string>? OnMessageToUi;

    public async Task<(bool ok, string message, string? code, string? tip)> StartAsync()
    {
        await StopAsync();

        var ip = RoomCode.GetLanIPv4();
        if (ip is null)
            return (false, "未找到可用局域网 IP，请先连接 Wi‑Fi / 以太网。", null, null);

        Port = Random.Shared.Next(18000, 24000);
        HostIp = ip.ToString();
        RoomCodeValue = RoomCode.Encode(ip, Port);

        _listener = new HttpListener();
        // Bind to specific LAN IP — avoids admin URL ACL for http://+:
        var prefix = $"http://{HostIp}:{Port}/ember/";
        _listener.Prefixes.Add(prefix);
        // Also accept localhost for same-machine test
        _listener.Prefixes.Add($"http://127.0.0.1:{Port}/ember/");

        try
        {
            _listener.Start();
        }
        catch (Exception ex)
        {
            return (false, $"无法开房（端口 {Port}）：{ex.Message}\n可尝试以管理员运行，或检查防火墙。", null, null);
        }

        _cts = new CancellationTokenSource();
        _ = AcceptLoopAsync(_cts.Token);

        var tip = $"把房间码发给对方。双方需在同一局域网（同一 Wi‑Fi）。\n本机地址：{HostIp}:{Port}";
        return (true, "房间已创建，等待加入…", RoomCodeValue, tip);
    }

    public async Task StopAsync()
    {
        try { _cts?.Cancel(); } catch { /* ignore */ }
        _cts = null;

        foreach (var kv in _clients)
        {
            try
            {
                if (kv.Value.State == WebSocketState.Open)
                    await kv.Value.CloseAsync(WebSocketCloseStatus.NormalClosure, "host closed", CancellationToken.None);
            }
            catch { /* ignore */ }
            kv.Value.Dispose();
        }
        _clients.Clear();
        _guestId = null;

        try
        {
            _listener?.Stop();
            _listener?.Close();
        }
        catch { /* ignore */ }
        _listener = null;
        RoomCodeValue = null;
    }

    public async Task SendToGuestAsync(string json)
    {
        if (_guestId is null) return;
        if (!_clients.TryGetValue(_guestId.Value, out var ws)) return;
        if (ws.State != WebSocketState.Open) return;
        var bytes = Encoding.UTF8.GetBytes(json);
        await ws.SendAsync(bytes, WebSocketMessageType.Text, true, CancellationToken.None);
    }

    private async Task AcceptLoopAsync(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested && _listener is { IsListening: true })
        {
            HttpListenerContext ctx;
            try
            {
                ctx = await _listener.GetContextAsync().WaitAsync(ct);
            }
            catch
            {
                break;
            }

            if (!ctx.Request.IsWebSocketRequest)
            {
                ctx.Response.StatusCode = 400;
                ctx.Response.Close();
                continue;
            }

            _ = HandleClientAsync(ctx, ct);
        }
    }

    private async Task HandleClientAsync(HttpListenerContext ctx, CancellationToken ct)
    {
        WebSocket ws;
        try
        {
            var wsCtx = await ctx.AcceptWebSocketAsync(null);
            ws = wsCtx.WebSocket;
        }
        catch
        {
            return;
        }

        // Only one guest
        if (_guestId is not null)
        {
            var busy = Encoding.UTF8.GetBytes("""{"t":"error","msg":"房间已满"}""");
            try
            {
                await ws.SendAsync(busy, WebSocketMessageType.Text, true, CancellationToken.None);
                await ws.CloseAsync(WebSocketCloseStatus.PolicyViolation, "full", CancellationToken.None);
            }
            catch { /* ignore */ }
            ws.Dispose();
            return;
        }

        var id = Guid.NewGuid();
        _clients[id] = ws;
        _guestId = id;
        PostToUi(JsonSerializer.Serialize(new { t = "peer_joined" }));

        var buffer = new byte[1024 * 64];
        try
        {
            while (ws.State == WebSocketState.Open && !ct.IsCancellationRequested)
            {
                using var ms = new MemoryStream();
                WebSocketReceiveResult result;
                do
                {
                    result = await ws.ReceiveAsync(buffer, ct);
                    if (result.MessageType == WebSocketMessageType.Close)
                    {
                        await ws.CloseAsync(WebSocketCloseStatus.NormalClosure, "", CancellationToken.None);
                        PostToUi(JsonSerializer.Serialize(new { t = "peer_left" }));
                        return;
                    }
                    ms.Write(buffer, 0, result.Count);
                } while (!result.EndOfMessage);

                var text = Encoding.UTF8.GetString(ms.ToArray());
                PostToUi(JsonSerializer.Serialize(new { t = "from_guest", payload = text }));
            }
        }
        catch
        {
            PostToUi(JsonSerializer.Serialize(new { t = "peer_left" }));
        }
        finally
        {
            _clients.TryRemove(id, out _);
            if (_guestId == id) _guestId = null;
            ws.Dispose();
        }
    }

    private void PostToUi(string json) => OnMessageToUi?.Invoke(json);

    public ValueTask DisposeAsync() => new(StopAsync());
}
