param([string]$IP,[switch]$RegistrarCasa)
$ErrorActionPreference='Stop'
if(-not [Environment]::Is64BitProcess){throw 'Abre PowerShell de 64 bits.'}
$local=[Environment]::GetFolderPath('LocalApplicationData')
$to=Join-Path $local 'Programs\EnviarAlIPhone'
$settings=Join-Path $local 'EnviarAlIPhone'
$app=Join-Path $to 'EnviarAlIPhone.exe'
$node=Join-Path $env:ProgramFiles 'nodejs\node.exe'
if(-not (Test-Path -LiteralPath $node)){throw 'Falta Node.js en Program Files\nodejs.'}
if([int](& $node -p "process.versions.node.split('.')[0]") -lt 22){throw 'Se necesita Node.js 22 o posterior.'}
$source=Join-Path $PSScriptRoot 'app'
$key='Software\Classes\*\shell\ApoloEM.EnviarAlIPhone'
$recv='Software\Classes\Directory\Background\shell\ApoloEM.RecibirDelIPhone'
$desktop='Software\Classes\DesktopBackground\Shell\ApoloEM.RecibirDelIPhone'
$guid='{53E0F29F-C6B6-4CF6-94B4-5B4DAB80F360}'
$clsid='Software\Classes\CLSID\'+$guid
$command='"'+$app+'" "%1"'
$receive='"'+$app+'" --recibir'
$hkcu=[Microsoft.Win32.Registry]::CurrentUser
foreach($entry in @(@($key,'command',$command),@($recv,'command',$receive),@($desktop,'command',$receive),@($clsid,'LocalServer32',('"'+$app+'"')))){
    $prev=$hkcu.OpenSubKey($entry[0])
    if($prev){
        if($prev.OpenSubKey($entry[1]).GetValue('') -ne $entry[2]){throw 'El identificador ya pertenece a otro programa.'}
        $prev.Close()
    }
}
if((Test-Path -LiteralPath $to) -and -not (Test-Path -LiteralPath "$to\app-apoloem-v1.txt") -and -not (Test-Path -LiteralPath "$to\app-apoloem-v2.txt")){throw 'La carpeta de destino ya existe.'}
$ws=New-Object -ComObject WScript.Shell
$lnk=Join-Path ([Environment]::GetFolderPath('Programs')) 'Recibir del iPhone.lnk'
if((Test-Path -LiteralPath $lnk) -and $ws.CreateShortcut($lnk).TargetPath -ne $app){throw 'Hay otro acceso directo con el mismo nombre.'}
if(Get-Process -Name EnviarAlIPhone -ErrorAction SilentlyContinue){throw 'Cierra las ventanas de Enviar al iPhone.'}
if(!$IP -and (Test-Path -LiteralPath "$settings\iphone.txt")){$IP=(Get-Content -LiteralPath "$settings\iphone.txt" -Raw).Trim()}
if($RegistrarCasa -or -not (Test-Path -LiteralPath "$settings\casa.txt")){
    if(-not $RegistrarCasa){
        if((Read-Host 'Conecta la PC al Wi-Fi de tu casa. Escribe CASA para registrar esta red de confianza') -cne 'CASA'){throw 'Instalacion cancelada.'}
    }
    if(!$IP){$IP=Read-Host 'IP del iPhone en tu red de casa'}
    Add-Type -Path (Join-Path $PSScriptRoot 'src\Red.cs')
    $profiles=@([Red]::All() | Where-Object {$_.Matches($IP) -and $_.Gateway -ne $IP -and $_.Gateway -ne '172.20.10.1'})
    if($profiles.Count -ne 1){throw 'Verifica que estes en casa y que la IP del iPhone pertenezca a esta red.'}
    $homeNetwork=$profiles[0].Id
}
if($IP){
    $ipAddress=[System.Net.IPAddress]::Parse($IP)
    if($ipAddress.AddressFamily -ne 'InterNetwork' -or $ipAddress.ToString() -ne $IP){throw 'IPv4 no valida.'}
}
if(!(Test-Path -LiteralPath "$source\EnviarAlIPhone.exe")){throw 'Ejecuta Compilar.ps1 antes de instalar.'}
foreach($dependency in 'yazl','buffer-crc32','qrcode-terminal'){
    if(!(Test-Path -LiteralPath "$source\node_modules\$dependency\package.json")){throw 'Ejecuta npm ci --ignore-scripts en app antes de instalar.'}
}
New-Item -ItemType Directory -Force -Path $to,$settings | Out-Null
foreach($file in (Get-ChildItem -LiteralPath $source -File -Recurse -Force)){
    $path=Join-Path $to ($file.FullName.Substring($source.Length+1))
    [void][IO.Directory]::CreateDirectory((Split-Path -Parent $path))
    Copy-Item -LiteralPath $file.FullName -Destination $path -Force
}
Set-Content -LiteralPath "$to\app-apoloem-v2.txt" -Encoding ascii -Value 'Enviar al iPhone 2.0'
if($IP){[System.IO.File]::WriteAllText("$settings\iphone.txt",$IP)}
if($homeNetwork){[System.IO.File]::WriteAllText("$settings\casa.txt",$homeNetwork)}
function Set-IPhoneVerb([string]$PathKey,[string]$LabelText,[string]$Action,[bool]$Multi){
    $verb=$hkcu.CreateSubKey($PathKey)
    try{
        $verb.SetValue('',$LabelText)
        $verb.SetValue('MUIVerb',$LabelText)
        $verb.SetValue('Icon','"'+$app+'",0')
        if($Multi){
            $verb.SetValue('Position','Top')
            $verb.SetValue('MultiSelectModel','Player')
            $drop=$verb.CreateSubKey('DropTarget')
            try{$drop.SetValue('CLSID',$guid)}finally{$drop.Dispose()}
        }
        $cmd=$verb.CreateSubKey('command')
        try{$cmd.SetValue('',$Action)}finally{$cmd.Dispose()}
    }finally{$verb.Dispose()}
}
$server=$hkcu.CreateSubKey("$clsid\LocalServer32")
try{$server.SetValue('','"'+$app+'"');$server.SetValue('ServerExecutable',$app)}finally{$server.Dispose()}
Set-IPhoneVerb $key 'Enviar al iPhone' $command $true
Set-IPhoneVerb $recv 'Recibir del iPhone' $receive $false
Set-IPhoneVerb $desktop 'Recibir del iPhone' $receive $false
$shortcut=$ws.CreateShortcut($lnk)
$shortcut.TargetPath=$app
$shortcut.WorkingDirectory=$to
$shortcut.Arguments='--recibir'
$shortcut.Description='Recibe archivos desde Safari por la red de casa o el punto de acceso de tu iPhone.'
$shortcut.IconLocation=$app+',0'
$shortcut.Save()
Add-Type -Namespace ApoloEM -Name MenuNotify -MemberDefinition '[System.Runtime.InteropServices.DllImport("shell32.dll")] public static extern void SHChangeNotify(int e, uint f, System.IntPtr a, System.IntPtr b);'
[ApoloEM.MenuNotify]::SHChangeNotify(0x08000000,0,[IntPtr]::Zero,[IntPtr]::Zero)
'Instalado para tu usuario. Usa Mayus + clic derecho o Inicio > Recibir del iPhone.'
