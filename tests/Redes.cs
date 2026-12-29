using System;
using System.Collections.Generic;
using System.Windows.Forms;
static class Pruebas
{
    public static List<Red> active = new List<Red>();
    public static bool approved;
    public static int prompts;
    public static DialogResult Confirm(MessageBoxDefaultButton choice)
    {
        prompts++;
        if (choice != MessageBoxDefaultButton.Button2)
            throw new Exception("Debe rechazar por defecto");
        return approved ? DialogResult.Yes : DialogResult.No;
    }
    [STAThread]
    public static void Main()
    {
        Enviar.TestPolicy();
    }
}
sealed partial class Enviar
{
    public static void TestPolicy()
    {
        using (var window = new Enviar(new string[] { "ejemplo.png" }))
        {
            window.readProfiles = () => Pruebas.active;
            window.confirmNetwork = (w, t, c, b, i, d) => Pruebas.Confirm(d);
            window.homeId = "hogar";
            window.homePhone = "192.168.42.20";
            var red = new Red { Id = "hogar", Wifi = true, Gateway = "192.168.42.1", Address = "192.168.42.10",
                                Mask = System.Net.IPAddress.Parse("255.255.255.0") };
            Pruebas.active.Add(red);
            if (!window.ChooseNetwork() || window.hotspot || window.phone != window.homePhone)
                throw new Exception("Casa");
            red.Id = "campus";
            if (window.ChooseNetwork() || Pruebas.prompts != 0)
                throw new Exception("Campus misma subnet");
            red.Address = "10.1.2.3";
            red.Gateway = "10.1.2.1";
            if (window.ChooseNetwork() || Pruebas.prompts != 0)
                throw new Exception("Campus");
            red.Address = "172.20.10.2";
            red.Gateway = "172.20.10.1";
            red.Mask = System.Net.IPAddress.Parse("255.255.255.240");
            if (window.ChooseNetwork() || Pruebas.prompts != 1)
                throw new Exception("Negativa");
            Pruebas.approved = true;
            if (!window.ChooseNetwork() || Pruebas.prompts != 2 || !window.hotspot || window.phone != red.Gateway)
                throw new Exception("Hotspot");
            if (window.homePhone != "192.168.42.20")
                throw new Exception("IP mezclada");
            red.Wifi = false;
            if (window.ChooseNetwork())
                throw new Exception("No es wifi");
            Pruebas.active.Clear();
            if (window.ChooseNetwork() || window.worker != null)
                throw new Exception("Sin red");
            Console.WriteLine(
                "OK: casa, Wi-Fi desconocido, misma subred, hotspot rechazado y confirmado, sin Wi-Fi y sin red.");
        }
    }
}
