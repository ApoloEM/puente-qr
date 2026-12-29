# Retira solo las integraciones de esta cuenta. No toca Descargas.
[CmdletBinding(SupportsShouldProcess)]
param()
$ErrorActionPreference = 'Stop'
$local = [Environment]::GetFolderPath('LocalApplicationData')
$app = Join-Path $local 'Programs\EnviarAlIPhone\EnviarAlIPhone.exe'
$exe = '"' + $app + '"'
$clsid = '{53E0F29F-C6B6-4CF6-94B4-5B4DAB80F360}'
$keys = @(
    @('Software\Classes\*\shell\ApoloEM.EnviarAlIPhone', 'command', ($exe + ' "%1"')),
    @('Software\Classes\Directory\Background\shell\ApoloEM.RecibirDelIPhone', 'command', ($exe + ' --recibir')),
    @('Software\Classes\DesktopBackground\Shell\ApoloEM.RecibirDelIPhone', 'command', ($exe + ' --recibir')),
    @(("Software\Classes\CLSID\" + $clsid), 'LocalServer32', $exe)
)
$hkcu = [Microsoft.Win32.Registry]::CurrentUser
$owned = @()
foreach ($entry in $keys) {
    $path = $entry[0]
    $key = $hkcu.OpenSubKey($path)
    if (!$key) { continue }
    try {
        $command = $key.OpenSubKey($entry[1])
        if (!$command) { throw "No se reconoce la clave $path" }
        try {
            if ($command.GetValue('') -ne $entry[2]) { throw "La clave apunta a otra aplicacion: $path" }
        } finally { $command.Dispose() }
        $owned += $path
    } finally { $key.Dispose() }
}
$lnk = Join-Path ([Environment]::GetFolderPath('Programs')) 'Recibir del iPhone.lnk'
if (Test-Path -LiteralPath $lnk) {
    $shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
    if ($shortcut.TargetPath -ne $app -or $shortcut.Arguments -ne '--recibir') {
        throw 'El acceso directo pertenece a otra aplicacion.'
    }
    if ($PSCmdlet.ShouldProcess($lnk, 'Quitar acceso directo')) { Remove-Item -LiteralPath $lnk }
}
foreach ($path in $owned) {
    if ($PSCmdlet.ShouldProcess("HKCU\$path", 'Quitar registro de Puente QR')) {
        $hkcu.DeleteSubKeyTree($path)
    }
}
if (!$WhatIfPreference) {
    if (!('ApoloEM.MenuNotify' -as [type])) {
        Add-Type -Namespace ApoloEM -Name MenuNotify -MemberDefinition '[System.Runtime.InteropServices.DllImport("shell32.dll")] public static extern void SHChangeNotify(int e, uint f, System.IntPtr a, System.IntPtr b);'
    }
    [ApoloEM.MenuNotify]::SHChangeNotify(0x08000000,0,[IntPtr]::Zero,[IntPtr]::Zero)
    'Integraciones retiradas. Se conservan los archivos del programa, la configuracion y las descargas.'
}
