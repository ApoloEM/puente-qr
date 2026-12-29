using System;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Collections.Generic;
using System.Runtime.InteropServices;

// Sólo lectura. El identificador de perfil evita enviar por error en otra red.
[ComImport, Guid("DCB00000-570F-4A9B-8D69-199FDBA5723B"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
interface NetworkManager
{
    void Skip1();
    void Skip2();
    ConnectionList Connections();
}
[ComImport, Guid("DCB00006-570F-4A9B-8D69-199FDBA5723B"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
interface ConnectionList
{
    void Skip1();
    [PreserveSig]
    int Next(uint count, out Connection item, out uint fetched);
}
[ComImport, Guid("DCB00005-570F-4A9B-8D69-199FDBA5723B"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
interface Connection
{
    Profile GetNetwork();
    void Skip2();
    void Skip3();
    void Skip4();
    void Skip5();
    Guid GetAdapterId();
}
[ComImport, Guid("DCB00002-570F-4A9B-8D69-199FDBA5723B"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
interface Profile
{
    [return:MarshalAs(UnmanagedType.BStr)]
    string GetName();
    void Skip2();
    void Skip3();
    void Skip4();
    Guid GetNetworkId();
}
public sealed class Red
{
    public string Id, Address, Gateway, Name;
    public IPAddress Mask;
    public bool Wifi;
    public bool Matches(string peer)
    {
        IPAddress p;
        if (!IPAddress.TryParse(peer, out p) || p.AddressFamily != AddressFamily.InterNetwork || p.ToString() != peer ||
            peer == Address)
            return false;
        var a = IPAddress.Parse(Address).GetAddressBytes();
        var b = p.GetAddressBytes();
        var m = Mask.GetAddressBytes();
        for (int i = 0; i < 4; i++)
            if ((a[i] & m[i]) != (b[i] & m[i]))
                return false;
        return true;
    }
    public static List<Red> All()
    {
        var answer = new List<Red>();
        var mgr = (NetworkManager)Activator.CreateInstance(
            Type.GetTypeFromCLSID(new Guid("DCB00C01-570F-4A9B-8D69-199FDBA5723B")));
        var links = mgr.Connections();
        var adapters = NetworkInterface.GetAllNetworkInterfaces();
        uint n;
        Connection conn;
        while (links.Next(1, out conn, out n) == 0 && n == 1)
        {
            var profile = conn.GetNetwork();
            var adapter = adapters.FirstOrDefault(
                a => a.OperationalStatus == OperationalStatus.Up &&
                     a.Id.Equals(conn.GetAdapterId().ToString("B"), StringComparison.OrdinalIgnoreCase));
            if (adapter == null)
                continue;
            var ip = adapter.GetIPProperties();
            var gateway = ip.GatewayAddresses.Select(g => g.Address)
                              .FirstOrDefault(g => g.AddressFamily == AddressFamily.InterNetwork);
            if (gateway == null)
                continue;
            foreach (var u in ip.UnicastAddresses.Where(a => a.Address.AddressFamily == AddressFamily.InterNetwork))
            {
                var b = u.Address.GetAddressBytes();
                if (!(b[0] == 10 || b[0] == 192 && b[1] == 168 || b[0] == 172 && b[1] >= 16 && b[1] <= 31))
                    continue;
                answer.Add(new Red { Id = profile.GetNetworkId().ToString("D"), Address = u.Address.ToString(),
                                     Mask = u.IPv4Mask, Gateway = gateway.ToString(), Name = profile.GetName(),
                                     Wifi = adapter.NetworkInterfaceType == NetworkInterfaceType.Wireless80211 });
            }
        }
        return answer;
    }
}
