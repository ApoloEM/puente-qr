using System;
using System.Text;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using Data = System.Runtime.InteropServices.ComTypes.IDataObject;
using System.IO;
using System.Linq;
using System.Collections.Generic;

// Servidor COM temporal fuera del Explorador. Recibe un único CF_HDROP con toda la selección.
[ComVisible(true), Guid("00000001-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface Factory
{
    [PreserveSig]
    int CreateInstance(IntPtr outer, ref Guid riid, out IntPtr result);
    [PreserveSig]
    int LockServer([MarshalAs(UnmanagedType.Bool)] bool locked);
}
[ComVisible(true), Guid("00000122-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface Target
{
    [PreserveSig]
    int DragEnter([MarshalAs(UnmanagedType.Interface)] Data data, uint keys, long pt, ref uint effect);
    [PreserveSig]
    int DragOver(uint keys, long pt, ref uint effect);
    [PreserveSig]
    int DragLeave();
    [PreserveSig]
    int Drop([MarshalAs(UnmanagedType.Interface)] Data data, uint keys, long pt, ref uint effect);
}
[ComVisible(true), ClassInterface(ClassInterfaceType.None)]
public sealed class FileTarget : Target
{
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    static extern uint DragQueryFile(IntPtr h, uint index, StringBuilder name, uint length);
    [DllImport("ole32.dll")]
    static extern void ReleaseStgMedium(ref STGMEDIUM m);
    public int DragEnter(Data data, uint keys, long point, ref uint effect)
    {
        effect &= 1;
        return 0;
    }
    public int DragOver(uint keys, long point, ref uint effect)
    {
        effect &= 1;
        return 0;
    }
    public int DragLeave()
    {
        return 0;
    }
    public int Drop(Data data, uint keys, long point, ref uint effect)
    {
        effect = 0;
        try
        {
            var format = new FORMATETC { cfFormat = 15, dwAspect = DVASPECT.DVASPECT_CONTENT, lindex = -1,
                                         tymed = TYMED.TYMED_HGLOBAL };
            STGMEDIUM m;
            data.GetData(ref format, out m);
            var list = new List<string>();
            try
            {
                uint count = DragQueryFile(m.unionmember, 0xffffffff, null, 0);
                if (count > 1000 || count == 0)
                    throw new ArgumentException();
                for (uint i = 0; i < count; i++)
                {
                    uint size = DragQueryFile(m.unionmember, i, null, 0);
                    var s = new StringBuilder((int)size + 1);
                    if (size == 0 || DragQueryFile(m.unionmember, i, s, size + 1) != size)
                        throw new ArgumentException();
                    list.Add(s.ToString());
                }
            }
            finally
            {
                ReleaseStgMedium(ref m);
            }
            Selection.Deliver(list.ToArray());
            effect = 1;
            return 0;
        }
        catch
        {
            Selection.Deliver(new string[0]);
            return 0;
        }
    }
}
[ComVisible(true), ClassInterface(ClassInterfaceType.None)]
public sealed class Selection : Factory
{
    static Guid clsid = new Guid("53E0F29F-C6B6-4CF6-94B4-5B4DAB80F360");
    [DllImport("ole32.dll")]
    static extern int CoRegisterClassObject(ref Guid id, [MarshalAs(UnmanagedType.IUnknown)] object factory,
                                            uint context, uint flags, out uint cookie);
    [DllImport("ole32.dll")]
    static extern int CoRevokeClassObject(uint cookie);
    static Timer timer;
    static volatile string[] pending;
    public int CreateInstance(IntPtr outer, ref Guid iid, out IntPtr result)
    {
        result = IntPtr.Zero;
        if (outer != IntPtr.Zero)
            return unchecked((int)0x80040110);
        IntPtr ptr = Marshal.GetIUnknownForObject(new FileTarget());
        try
        {
            return Marshal.QueryInterface(ptr, ref iid, out result);
        }
        finally
        {
            Marshal.Release(ptr);
        }
    }
    public int LockServer(bool locked)
    {
        return 0;
    }
    public static void Deliver(string[] paths)
    {
        pending = paths;
    }
    public static void Run()
    {
        Application.OleRequired();
        var factory = new Selection();
        uint cookie;
        Marshal.ThrowExceptionForHR(CoRegisterClassObject(ref clsid, factory, 4, 0, out cookie));
        try
        {
            using (var ctx = new ApplicationContext())
            {
                var limit = DateTime.UtcNow.AddSeconds(25);
                timer = new Timer { Interval = 80 };
                timer.Tick += delegate
                {
                    if (pending == null && DateTime.UtcNow < limit)
                        return;
                    timer.Stop();
                    if (pending == null)
                    {
                        ctx.ExitThread();
                        return;
                    }
                    if (pending.Length == 0 || !Enviar.Valid(pending))
                    {
                        Enviar.Invalid();
                        ctx.ExitThread();
                        return;
                    }
                    ctx.MainForm = new Enviar(pending);
                    ctx.MainForm.Show();
                };
                timer.Start();
                Application.Run(ctx);
                timer.Dispose();
            }
        }
        finally
        {
            CoRevokeClassObject(cookie);
            GC.KeepAlive(factory);
        }
    }
}
