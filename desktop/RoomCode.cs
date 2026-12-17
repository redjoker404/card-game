using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;

namespace EmberDuel;

static class RoomCode
{
    // Crockford Base32 (no I L O U)
    private const string Alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

    public static string Encode(IPAddress ip, int port)
    {
        var bytes = ip.GetAddressBytes();
        if (bytes.Length != 4) throw new ArgumentException("仅支持 IPv4");
        Span<byte> raw = stackalloc byte[6];
        bytes.CopyTo(raw);
        raw[4] = (byte)((port >> 8) & 0xff);
        raw[5] = (byte)(port & 0xff);
        var encoded = EncodeBase32(raw);
        // XXXX-XXXX
        return encoded.Length >= 8
            ? $"{encoded[..4]}-{encoded[4..8]}"
            : encoded;
    }

    public static (IPAddress ip, int port) Decode(string code)
    {
        var clean = new string(code.Trim().ToUpperInvariant()
            .Where(c => Alphabet.Contains(c))
            .ToArray());
        if (clean.Length < 8) throw new ArgumentException("房间码无效");
        var raw = DecodeBase32(clean[..8]);
        if (raw.Length < 6) throw new ArgumentException("房间码无效");
        var ip = new IPAddress(raw.AsSpan(0, 4).ToArray());
        var port = (raw[4] << 8) | raw[5];
        if (port < 1024 || port > 65535) throw new ArgumentException("房间码无效");
        return (ip, port);
    }

    public static IPAddress? GetLanIPv4()
    {
        foreach (var ni in NetworkInterface.GetAllNetworkInterfaces())
        {
            if (ni.OperationalStatus != OperationalStatus.Up) continue;
            if (ni.NetworkInterfaceType is NetworkInterfaceType.Loopback or NetworkInterfaceType.Tunnel) continue;
            var props = ni.GetIPProperties();
            foreach (var uni in props.UnicastAddresses)
            {
                if (uni.Address.AddressFamily != AddressFamily.InterNetwork) continue;
                var b = uni.Address.GetAddressBytes();
                if (b[0] == 127) continue;
                // prefer private ranges
                if (b[0] == 10 || b[0] == 192 && b[1] == 168 || b[0] == 172 && b[1] >= 16 && b[1] <= 31)
                    return uni.Address;
            }
        }

        // fallback any non-loopback
        foreach (var ni in NetworkInterface.GetAllNetworkInterfaces())
        {
            if (ni.OperationalStatus != OperationalStatus.Up) continue;
            foreach (var uni in ni.GetIPProperties().UnicastAddresses)
            {
                if (uni.Address.AddressFamily == AddressFamily.InterNetwork && !IPAddress.IsLoopback(uni.Address))
                    return uni.Address;
            }
        }

        return null;
    }

    private static string EncodeBase32(ReadOnlySpan<byte> data)
    {
        var sb = new StringBuilder();
        int buffer = 0, bits = 0;
        foreach (var b in data)
        {
            buffer = (buffer << 8) | b;
            bits += 8;
            while (bits >= 5)
            {
                bits -= 5;
                sb.Append(Alphabet[(buffer >> bits) & 31]);
            }
        }
        if (bits > 0) sb.Append(Alphabet[(buffer << (5 - bits)) & 31]);
        return sb.ToString();
    }

    private static byte[] DecodeBase32(string text)
    {
        var output = new List<byte>();
        int buffer = 0, bits = 0;
        foreach (var c in text)
        {
            var idx = Alphabet.IndexOf(c);
            if (idx < 0) continue;
            buffer = (buffer << 5) | idx;
            bits += 5;
            if (bits >= 8)
            {
                bits -= 8;
                output.Add((byte)((buffer >> bits) & 0xff));
            }
        }
        return output.ToArray();
    }
}
