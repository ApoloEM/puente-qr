$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try{
    & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /platform:x64 /codepage:65001 /optimize+ /reference:System.Web.Extensions.dll /win32icon:app\Enviar.ico /out:app\EnviarAlIPhone.exe src\Enviar.cs src\Red.cs src\Seleccion.cs
    if($LASTEXITCODE -ne 0){throw 'No se pudo compilar.'}
}finally{Pop-Location}
