$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$testdir=Join-Path $PSScriptRoot ('qa-'+[Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $testdir | Out-Null
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:exe /main:Pruebas /platform:x64 /codepage:65001 /reference:System.Web.Extensions.dll "/out:$testdir\Redes.exe" "$PSScriptRoot\Redes.cs" "$root\src\Enviar.cs" "$root\src\Red.cs" "$root\src\Seleccion.cs"
if($LASTEXITCODE -ne 0){throw 'Compilacion'}
& "$testdir\Redes.exe"
if($LASTEXITCODE -ne 0){throw 'Fallo de prueba'}
