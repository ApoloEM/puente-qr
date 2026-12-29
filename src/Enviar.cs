using System.Linq;
using System.Collections.Generic;
using System.Net.NetworkInformation;
using System;
using System.IO;
using System.Drawing;
using System.Diagnostics;
using System.Globalization;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using System.Text;
using System.Web.Script.Serialization;
using System.Reflection;
[assembly:AssemblyTitle("Enviar al iPhone")]
[assembly:AssemblyDescription("Transferencia temporal en red local")]
[assembly:AssemblyVersion("2.0.0.0")]

sealed class MessageData
{
    public string kind { get; set; }
    public string host { get; set; }
    public string size { get; set; }
    public string[] qr { get; set; }
    public long deadline { get; set; }
    public int count { get; set; }
    public string folder { get; set; }
    public int pct { get; set; }
}
sealed partial class Enviar : Form
{
    // En las pruebas se inyectan perfiles y respuestas sin abrir una conexión.
    Func<List<Red>> readProfiles = Red.All;
    Func<IWin32Window, string, string, MessageBoxButtons, MessageBoxIcon, MessageBoxDefaultButton, DialogResult>
        confirmNetwork = MessageBox.Show;
    [DllImport("user32.dll")]
    static extern bool SetProcessDPIAware();
    readonly Color ink = Color.FromArgb(20, 39, 57), muted = Color.FromArgb(68, 88, 108),
                   green = Color.FromArgb(0, 107, 90), pale = Color.FromArgb(225, 245, 239);

    readonly string[] files;
    readonly bool receive;
    readonly string settings =
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "EnviarAlIPhone");
    readonly string destination;
    string phone, homePhone, homeId, lastFolder;
    Red network;
    bool hotspot;
    int saved;
    [DllImport("shell32.dll")]
    static extern int SHGetKnownFolderPath(ref Guid id, uint flags, IntPtr token, out IntPtr path);
    static string InboxPath()
    {
        var id = new Guid("374DE290-123F-4565-9164-39C4925E467B");
        IntPtr p;
        Marshal.ThrowExceptionForHR(SHGetKnownFolderPath(ref id, 0, IntPtr.Zero, out p));
        try
        {
            return Path.Combine(Marshal.PtrToStringUni(p), "Desde mi iPhone");
        }
        finally
        {
            Marshal.FreeCoTaskMem(p);
        }
    }
    readonly JavaScriptSerializer json = new JavaScriptSerializer();
    Process worker;
    Label title, sub, status, time, peer, hint;
    PictureBox qr;
    Button change, finish, retry, open;
    Label mode, info;
    DateTime expires;
    readonly Timer clock = new Timer { Interval = 400 };
    readonly ToolTip help = new ToolTip();
    readonly float scale;
    int U(int n)
    {
        return (int)Math.Round(n * scale);
    }
    T Put<T>(T control, int x, int y, int w, int h)
        where T : Control
    {
        control.SetBounds(U(x), U(y), U(w), U(h));
        Controls.Add(control);
        return control;
    }
    Label Word(string text, int y, int h, float sz, Color color, bool bold)
    {
        return Put(new Label { Text = text, Font = new Font(bold ? "Segoe UI Semibold" : "Segoe UI", sz),
                               ForeColor = color, TextAlign = ContentAlignment.MiddleCenter, UseMnemonic = false,
                               AutoEllipsis = true },
                   14, y, 376, h);
    }
    Button ActionButton(string text, int x, int y, int w, int h, Color bg, Color fg, EventHandler handler)
    {
        var b = Put(new Button { Text = text, FlatStyle = FlatStyle.Flat, BackColor = bg, ForeColor = fg,
                                 Cursor = Cursors.Hand, Font = new Font("Segoe UI Semibold", 10.5f) },
                    x, y, w, h);
        b.FlatAppearance.BorderSize = 0;
        b.Click += handler;
        return b;
    }

    public Enviar(string[] selected)
    {
        files = selected;
        receive = files.Length == 0;
        if (receive)
            destination = InboxPath();
        using (var g = CreateGraphics()) scale = Math.Min(2.5f, g.DpiX / 96f);
        AutoScaleMode = AutoScaleMode.None;
        Text = receive ? "Recibir del iPhone" : "Enviar al iPhone";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.White;
        FormBorderStyle = FormBorderStyle.FixedSingle;
        MaximizeBox = false;
        ClientSize = new Size(U(404), U(622));
        if (Height > Screen.PrimaryScreen.WorkingArea.Height)
        {
            AutoScroll = true;
            Height = Screen.PrimaryScreen.WorkingArea.Height - 10;
        }
        mode = Word(receive ? "iPhone   →   PC" : "PC   →   iPhone", 10, 24, 10, green, true);
        title = Word("Escanea con tu iPhone", 34, 36, 17, ink, true);
        var caption = receive             ? "Descargas  ›  Desde mi iPhone"
                      : files.Length == 1 ? Path.GetFileName(files[0])
                                          : files.Length + " archivos · ZIP o descarga individual";
        var name = Word(caption, 73, 25, 10.5f, ink, true);
        help.SetToolTip(name, receive ? destination
                                      : String.Join("\n", files.Take(14).Select(f => Path.GetFileName(f)).ToArray()));
        sub = Word("Comprobando la red…", 99, 23, 9.5f, muted, false);
        qr = Put(new PictureBox { SizeMode = PictureBoxSizeMode.CenterImage,
                                  AccessibleName = "Código QR de la transferencia" },
                 52, 120, 300, 300);
        status = Word("", 416, 30, 10.5f, green, true);
        time = Word("", 447, 25, 10, muted, false);
        hint = Word("", 474, 26, 9, muted, false);
        peer = Word("", 508, 31, 10, ink, false);
        peer.SetBounds(U(23), U(508), U(212), U(35));
        peer.TextAlign = ContentAlignment.MiddleLeft;
        change = ActionButton("Cambiar IP", 242, 506, 139, 38, pale, green, delegate { EditPhone(); });
        finish = ActionButton("Detener y cerrar", 23, 560, 358, 42, green, Color.White, delegate { Close(); });
        open = ActionButton("Abrir carpeta", 23, 560, 165, 42, pale, green, delegate { ShowFiles(); });
        open.Visible = false;
        retry = ActionButton("Revisar red", 77, 324, 250, 44, green, Color.White, delegate { BeginTransfer(); });
        retry.Visible = false;
        retry.BringToFront();
        info = Word("", 159, 135, 11, muted, false);
        info.Visible = false;
        info.BringToFront();
        CancelButton = finish;
        clock.Tick += delegate
        {
            TickClock();
        };
        FormClosing += delegate
        {
            NetworkChange.NetworkAddressChanged -= OnNetworkChanged;
            Stop();
        };
        Shown += delegate
        {
            try
            {
                homePhone = File.ReadAllText(Path.Combine(settings, "iphone.txt")).Trim();
            }
            catch
            {
                homePhone = "";
            }
            try
            {
                homeId = File.ReadAllText(Path.Combine(settings, "casa.txt")).Trim();
            }
            catch
            {
                homeId = "";
            }
            phone = homePhone;
            NetworkChange.NetworkAddressChanged += OnNetworkChanged;
            BeginTransfer();
        };
    }
    void ShowFiles()
    {
        if (lastFolder != null && Directory.Exists(lastFolder))
        {
            Process.Start(new ProcessStartInfo(
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe"),
                "\"" + lastFolder + "\"") { UseShellExecute = false });
        }
        else
            MessageBox.Show(this, "La carpeta ya no está disponible.", Text);
    }
    void OnNetworkChanged(object sender, EventArgs e)
    {
        try
        {
            BeginInvoke(new Action(CheckProfile));
        }
        catch (InvalidOperationException)
        {
        }
    }
    DateTime nextCheck;
    void CheckProfile()
    {
        if (worker == null || network == null)
            return;
        nextCheck = DateTime.UtcNow.AddSeconds(3);
        try
        {
            if (readProfiles().Any(x => x.Id == network.Id && x.Address == network.Address && x.Gateway == network.Gateway))
                return;
        }
        catch
        {
        }
        BlockNetwork();
    }
    void BlockNetwork()
    {
        change.Visible = false;
        Failed("Transferencia en pausa", "No reconozco tu red de casa.\n\nEn la escuela, activa Compartir Internet " +
                                         "en tu iPhone. Conecta la PC a su Wi-Fi y pulsa Revisar red.");
        retry.Text = "Revisar red";
        status.Text = "No hay un servidor activo.";
        time.Text = "No uses el Wi-Fi público para el QR.";
        hint.Text = "";
        peer.Text = "";
    }
    bool ChooseNetwork()
    {
        List<Red> available;
        try
        {
            available = readProfiles();
        }
        catch
        {
            BlockNetwork();
            return false;
        }
        network = available.FirstOrDefault(x => x.Id == homeId);
        hotspot = false;
        if (network != null)
        {
            phone = homePhone;
            change.Visible = true;
            hint.Text = "Red de casa · HTTP local sin TLS";
            peer.Text = "iPhone   " + phone;
            if (!network.Matches(phone) || phone == network.Gateway)
            {
                Failed("Revisa la IP del iPhone", "En el iPhone, abre Ajustes → Wi-Fi → ⓘ y busca Dirección " +
                                                  "IP.\n\nPulsa Cambiar IP para actualizarla.");
                return false;
            }
            return true;
        }
        var hot = available.FirstOrDefault(x => x.Wifi && x.Gateway == "172.20.10.1" && x.Matches(x.Gateway));
        if (hot != null &&
            confirmNetwork(
                this,
                "Red actual: " + hot.Name +
                    ("\n\n¿Conectaste esta PC a Compartir Internet de tu propio iPhone?\n\nConfirma solo si es tu " +
                     "punto de acceso con contraseña. No uses el Wi-Fi escolar ni una red de invitados."),
                "Confirmar punto de acceso", MessageBoxButtons.YesNo, MessageBoxIcon.Question,
                MessageBoxDefaultButton.Button2) == DialogResult.Yes)
        {
            network = hot;
            hotspot = true;
            phone = hot.Gateway;
            change.Visible = false;
            hint.Text = "Punto de acceso del iPhone · HTTP local sin TLS";
            peer.Text = "iPhone   " + phone;
            return true;
        }
        BlockNetwork();
        return false;
    }
    void EditPhone()
    {
        using (var dialog =
                   new Form { Text = "IP del iPhone", Icon = Icon, FormBorderStyle = FormBorderStyle.FixedDialog,
                              StartPosition = FormStartPosition.CenterParent, MaximizeBox = false, MinimizeBox = false,
                              BackColor = Color.White, Font = new Font("Segoe UI", 10),
                              ClientSize = new Size(U(375), U(215)), AutoScaleMode = AutoScaleMode.None })
        {
            var desc = new Label {
                Text = "En el iPhone, abre Ajustes → Wi-Fi → ⓘ junto a tu red. Copia la dirección IPv4 del teléfono.",
                ForeColor = ink
            };
            desc.SetBounds(U(20), U(14), U(336), U(64));
            var input = new TextBox { Text = phone, MaxLength = 15, Font = new Font("Segoe UI", 13) };
            input.SetBounds(U(20), U(85), U(335), U(34));
            var ok = new Button { Text = "Crear QR", BackColor = green, ForeColor = Color.White,
                                  FlatStyle = FlatStyle.Flat };
            ok.SetBounds(U(195), U(153), U(160), U(40));
            var cancel = new Button { Text = "Cancelar", DialogResult = DialogResult.Cancel, FlatStyle = FlatStyle.Flat,
                                      ForeColor = muted };
            cancel.SetBounds(U(20), U(153), U(160), U(40));
            dialog.Controls.AddRange(new Control[] { desc, input, ok, cancel });
            dialog.AcceptButton = ok;
            dialog.CancelButton = cancel;
            ok.Click += delegate
            {
                System.Net.IPAddress address;
                string s = input.Text.Trim();
                if (!System.Net.IPAddress.TryParse(s, out address) || address.ToString() != s ||
                    address.AddressFamily != System.Net.Sockets.AddressFamily.InterNetwork)
                {
                    MessageBox.Show(dialog, "Escribe cuatro números separados por puntos.", "Revisa la IP");
                    return;
                }
                homePhone = s;
                dialog.DialogResult = DialogResult.OK;
            };
            if (dialog.ShowDialog(this) == DialogResult.OK)
                BeginTransfer();
            else if (String.IsNullOrEmpty(phone))
                Close();
        }
    }
    void BeginTransfer()
    {
        Stop();
        qr.Visible = true;
        retry.Visible = false;
        info.Visible = false;
        title.Text = "Escanea con tu iPhone";
        sub.Text = "Preparando la transferencia…";
        status.Text = "";
        time.Text = "";
        finish.Text = "Detener y cerrar";
        if (!ChooseNetwork())
            return;
        nextCheck = DateTime.UtcNow.AddSeconds(3);
        try
        {
            var exe =
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe");
            var psi =
                new ProcessStartInfo(exe, "transfer.cjs") { WorkingDirectory = AppDomain.CurrentDomain.BaseDirectory,
                                                            UseShellExecute = false,
                                                            CreateNoWindow = true,
                                                            RedirectStandardInput = true,
                                                            RedirectStandardOutput = true,
                                                            RedirectStandardError = true,
                                                            StandardOutputEncoding = Encoding.UTF8 };
            psi.EnvironmentVariables.Remove("NODE_OPTIONS");
            psi.EnvironmentVariables.Remove("NODE_PATH");
            var p = new Process { StartInfo = psi };
            worker = p;
            p.OutputDataReceived += delegate(object sender, DataReceivedEventArgs e)
            {
                try
                {
                    BeginInvoke(new Action(delegate {
                        if (worker != p)
                            return;
                        try
                        {
                            if (e.Data == null)
                                Failed("El servidor se cerró.", "Vuelve a generar el QR.");
                            else
                                HandleMessage(json.Deserialize<MessageData>(e.Data));
                        }
                        catch
                        {
                            Failed("No se pudo generar el QR.", "Inténtalo de nuevo.");
                        }
                    }));
                }
                catch (InvalidOperationException)
                {
                }
            };
            p.Start();
            p.BeginOutputReadLine();
            p.BeginErrorReadLine();
            byte[] bytes = Encoding.UTF8.GetBytes(json.Serialize(new {
                files = files, phone = phone, host = network.Address, destination = destination
            }) + "\n");
            p.StandardInput.BaseStream.Write(bytes, 0, bytes.Length);
            p.StandardInput.BaseStream.Flush();
        }
        catch
        {
            Failed("No se pudo iniciar Node.js.", "Comprueba la instalación de Node.js en la PC.");
        }
    }
    void TickClock()
    {
        if (DateTime.UtcNow >= nextCheck)
        {
            CheckProfile();
            if (worker == null)
                return;
        }
        double seconds = Math.Ceiling((expires - DateTime.UtcNow).TotalSeconds);
        time.Text = seconds <= 0 ? "Cerrando el enlace…"
                                 : "El QR vence en " + TimeSpan.FromSeconds(seconds).ToString(@"mm\:ss");
    }

    void HandleMessage(MessageData msg)
    {
        switch (msg.kind)
        {
        case "ready":
            if (!hotspot)
                try
                {
                    Directory.CreateDirectory(settings);
                    var filename = Path.Combine(settings, "iphone.txt");
                    if (!File.Exists(filename) || File.ReadAllText(filename).Trim() != homePhone)
                        File.WriteAllText(filename, homePhone);
                }
                catch
                {
                    hint.Text = "La IP se usará solo en este envío.";
                }
            int n = msg.qr.Length, unit = qr.Width / (n + 8);
            var bmp = new Bitmap((n + 8) * unit, (n + 8) * unit);
            using (var g = Graphics.FromImage(bmp))
            {
                g.Clear(Color.White);
                for (int y = 0; y < n; y++)
                    for (int x = 0; x < n; x++)
                        if (msg.qr[y][x] == '1')
                            g.FillRectangle(Brushes.Black, (x + 4) * unit, (y + 4) * unit, unit, unit);
            }
            qr.Image = bmp;
            sub.Text = (receive ? "Hasta 200 archivos" : msg.size) + "   ·   PC " + msg.host;
            status.Text = "Abre la cámara y toca el enlace.";
            expires = new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddMilliseconds(msg.deadline);
            TickClock();
            clock.Start();
            break;

        case "network":
            BlockNetwork();
            break;
        case "file":
            Failed("Revisa la selección", "Un archivo no está disponible. Confirma que esté guardado en la PC.");
            break;
        case "changed":
            Failed("El archivo cambió", "Genera otro QR para enviar la nueva versión.");
            break;
        case "opened":
            status.Text = receive ? "Elige los archivos en tu iPhone." : "Enlace abierto en el iPhone.";
            break;
        case "preview":
            status.Text = "Vista previa enviada. Guárdala en Fotos.";
            break;
        case "sent":
            status.Text = "Envío listo. Revisa Descargas en Safari.";
            break;
        case "partial":
            status.Text = "Se envió una parte del archivo.";
            break;
        case "interrupted":
            status.Text = "Se interrumpió. Reintenta en Safari.";
            break;
        case "progress":
            status.Text = "Enviando…   " + msg.pct + " %";
            break;
        case "receiving":
            status.Text = "Recibiendo archivo " + msg.count + "   ·   " + msg.pct + " %";
            break;
        case "saved":
            if (!receive || String.IsNullOrEmpty(msg.folder) ||
                !String.Equals(Path.GetDirectoryName(msg.folder), destination, StringComparison.OrdinalIgnoreCase))
                break;
            saved = msg.count;
            lastFolder = msg.folder;
            status.Text = saved == 1 ? "1 archivo recibido" : saved + " archivos recibidos";
            finish.SetBounds(U(202), U(560), U(179), U(42));
            open.Visible = true;
            open.BringToFront();
            break;
        case "storage":
            status.Text = "No se pudo guardar. Revisa Descargas.";
            break;
        case "closing":
            time.Text = "QR vencido. Terminando el envío…";
            break;
        case "expired":
            Failed("El QR venció", "Se cerró la conexión a los 10 minutos." +
                                       (receive && saved > 0 ? "\n\nTus archivos recibidos siguen en Descargas." : ""));
            break;
        }
    }
    void Failed(string text, string detail)
    {
        Stop();
        qr.Visible = false;
        retry.Visible = true;
        retry.Text = "Generar otro QR";
        info.Text = detail;
        info.Visible = true;
        title.Text = text;
        sub.Text = "";
        status.Text = "";
        time.Text = "";
        finish.Text = "Cerrar";
    }
    void Stop()
    {
        clock.Stop();
        if (qr.Image != null)
        {
            var old = qr.Image;
            qr.Image = null;
            old.Dispose();
        }
        var p = worker;
        worker = null;
        if (p == null)
            return;
        try
        {
            p.StandardInput.Close();
        }
        catch
        {
        }
        try
        {
            if (!p.WaitForExit(600))
                p.Kill();
        }
        catch
        {
        }
        p.Dispose();
    }

    public static bool Valid(string[] files)
    {
        return files.Length > 0 && files.Length <= 1000 && files.All(f => Path.IsPathRooted(f) && File.Exists(f));
    }
    public static void Invalid()
    {
        MessageBox.Show("Elige entre 1 y 1000 archivos disponibles en la PC. No se admiten carpetas.",
                        "Enviar al iPhone");
    }
    [STAThread]
    static void Main(string[] args)
    {
        SetProcessDPIAware();
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        if (args.Length == 1 && args[0].Equals("-Embedding", StringComparison.OrdinalIgnoreCase))
        {
            Selection.Run();
            return;
        }
        if (args.Length == 1 && args[0] == "--recibir")
        {
            Application.Run(new Enviar(new string[0]));
            return;
        }
        if (!Valid(args))
        {
            Invalid();
            return;
        }
        Application.Run(new Enviar(args.Select(Path.GetFullPath).ToArray()));
    }
}
