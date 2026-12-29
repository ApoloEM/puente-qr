# Reproducir el proyecto en Windows

[Inicio](../README.md) · [Guía de pruebas](pruebas.md)

## Entorno

- Windows 11 x64 con Windows Forms, .NET Framework 4.8 y PowerShell de 64 bits. Se recomienda PowerShell 7.
- Node.js 22 o posterior y npm. La ventana busca `%ProgramFiles%\nodejs\node.exe`.
- Para la recepción se requiere una ubicación de Descargas con espacio suficiente y soporte para enlaces duros y flujos alternativos de NTFS.
- Para la prueba física se necesita un iPhone con cámara y Safari, además de una red Wi-Fi de confianza con conectividad entre los dos equipos.

## Preparar la copia

```powershell
git clone https://github.com/ApoloEM/puente-qr.git
Set-Location puente-qr
Push-Location app
npm.cmd ci --ignore-scripts
npm.cmd test
Pop-Location
.\Compilar.ps1
.\tests\Redes.ps1
```

La restauración descarga las versiones fijadas en el archivo de bloqueo. El ejecutable se genera localmente en `app\EnviarAlIPhone.exe`. La compilación no registra acciones en Windows. [Compilar.ps1](../Compilar.ps1) usa `csc.exe`, genera una aplicación gráfica x64 y adjunta el icono. Si algún paso falla, resuélvelo antes de instalar.

## Instalación opcional

Desde la raíz del repositorio, en una red doméstica de confianza, revisa [el instalador](../Instalar.ps1) y ejecuta `.\Instalar.ps1`. Escribe `CASA` al confirmar el perfil e introduce la IPv4 del iPhone. En el teléfono se consulta en **Configuración → Wi-Fi → ⓘ → Dirección IP**. El instalador deja los archivos siguientes bajo la cuenta actual.

| Ubicación | Contenido |
|---|---|
| `%LOCALAPPDATA%\Programs\EnviarAlIPhone` | Programa, servidor y dependencias |
| `%LOCALAPPDATA%\EnviarAlIPhone` | Dirección del teléfono e identificador local del perfil |
| Menú Inicio del usuario | Acceso **Recibir del iPhone** |
| `HKCU\Software\Classes` | Tres verbos y la clase COM del [menú clásico](windows.md) |

El programa no modifica el firewall ni instala certificados. Si Windows deniega el acceso, comprueba la política de la red antes de continuar. Evita abrir puertos de forma general o desactivar las protecciones del sistema.

## Transferir

**PC → iPhone.** Selecciona archivos con Ctrl o Mayús. Elige **Mostrar más opciones → Enviar al iPhone**, escanea el QR y abre el enlace. Con una imagen compatible, mantenla presionada para guardarla en Fotos. Para conservar el archivo entregado usa la descarga. Con varios archivos puedes seleccionar todo en un ZIP o elegir uno por uno. El ZIP utiliza nombres de archivo planos.

**iPhone → PC.** Abre **Recibir del iPhone** desde Inicio o el menú clásico de un espacio vacío del escritorio o de una carpeta. Tras escanear el QR, agrega elementos desde **Fotos y videos** o **Archivos**. Toca **Enviar a la PC** y mantén Safari abierto. La PC ofrece **Abrir carpeta** después de recibir el primer archivo. Busca la subcarpeta de la sesión en **Descargas → Desde mi iPhone**. Para conservar un formato de origen concreto, revisa qué versión del archivo proporciona el selector de iOS.

**Cierre.** Confirma el resultado antes de cerrar. Si vence el QR, genera uno nuevo para los archivos pendientes. Comprueba el destino si se perdió una confirmación. El programa conserva lo recibido y puede asignar un sufijo numérico a un reintento.

## Diagnóstico

| Observación | Acción |
|---|---|
| El menú no aparece | Usa el menú clásico sobre archivos reales, fuera del interior de un ZIP. |
| Safari no conecta | Comprueba la IP actual, el tiempo del QR y el permiso de red local. En la ventana usa **Cambiar IP** si cambió la dirección doméstica. |
| Cambió la red de casa | En la nueva red de confianza ejecuta `.\Instalar.ps1 -RegistrarCasa -IP 192.168.42.20`, sustituyendo el ejemplo por la IP real del teléfono. |
| Transferencia en pausa | Revisa la red elegida. Una red desconocida queda bloqueada. La detección del punto de acceso del iPhone es experimental. |
| Windows muestra un error de almacenamiento | Comprueba espacio, permisos y compatibilidad de NTFS en Descargas. |

## Retirada

Cierra la ventana de transferencia y usa la simulación antes de quitar las acciones.

```powershell
.\Desinstalar.ps1 -WhatIf
.\Desinstalar.ps1
```

El script retira las entradas del Registro y el acceso de Inicio que apuntan a esta instalación. Para liberar el espacio restante, revisa y elimina únicamente las dos carpetas de Puente QR indicadas en la tabla. Los archivos recibidos están fuera de ellas. Mantén Node.js si otros proyectos lo utilizan. El repositorio clonado también es independiente de la instalación.
