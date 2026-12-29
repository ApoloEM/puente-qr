# Cómo se integró al Explorador

[Inicio](../README.md) · [Redes](redes.md) · [Siguiente · Implementación](implementacion.md)

## 1. Registrar una acción por usuario

Un verbo del shell es una operación que el Explorador puede ofrecer sobre una selección. En la primera versión bastaba pasar una ruta entre comillas. En la segunda hacía falta entregar una lista de rutas al mismo proceso.

[Instalar.ps1](../Instalar.ps1) copia los componentes a `%LOCALAPPDATA%\Programs\EnviarAlIPhone`. Registra las acciones en `HKEY_CURRENT_USER\Software\Classes`. El asterisco es una clave literal que abarca los tipos de archivo. Por eso el script usa la API de Registro de .NET y evita interpretarlo como comodín.

```text
HKCU\Software\Classes
├── *\shell\ApoloEM.EnviarAlIPhone
│   ├── MUIVerb          = Enviar al iPhone
│   ├── MultiSelectModel = Player
│   ├── command          = "<ruta>\EnviarAlIPhone.exe" "%1"
│   └── DropTarget
│       └── CLSID        = {53E0F29F-C6B6-4CF6-94B4-5B4DAB80F360}
├── Directory\Background\shell\ApoloEM.RecibirDelIPhone
│   └── command          = "<ruta>\EnviarAlIPhone.exe" --recibir
├── DesktopBackground\Shell\ApoloEM.RecibirDelIPhone
│   └── command          = "<ruta>\EnviarAlIPhone.exe" --recibir
└── CLSID\{53E0F29F-C6B6-4CF6-94B4-5B4DAB80F360}\LocalServer32
    └── (Predeterminado) = "<ruta>\EnviarAlIPhone.exe"
```

El CLSID es una constante pública de esta clase COM. No representa un dispositivo ni una credencial. El instalador también crea un acceso de Inicio a `--recibir` y llama a `SHChangeNotify` para informar del cambio al shell.

Esta técnica integra el menú clásico. En Windows 11 se accede con **Mostrar más opciones** o **Mayús + clic derecho**. El menú moderno utiliza otra vía, basada en `IExplorerCommand` e identidad de aplicación. El proyecto dejó intacta la presentación global de Windows. [Verbos del shell](https://learn.microsoft.com/en-us/windows/win32/shell/context) · [Integración moderna](https://learn.microsoft.com/en-us/windows/apps/desktop/modernize/integrate-packaged-app-with-file-explorer).

## 2. Conseguir un solo QR para una selección múltiple

`MultiSelectModel=Player` declara que se pueden tratar varios elementos como una operación. Esa declaración sola no convierte `%1` en una lista. El paso decisivo es implementar el destino COM que recibe la selección. [Modelo de selección de Microsoft](https://learn.microsoft.com/en-us/windows/win32/shell/how-to-employ-the-verb-selection-model).

```mermaid
sequenceDiagram
    participant X as Explorador
    participant W as COM de Windows
    participant F as Selection
    participant D as FileTarget
    participant U as Ventana
    X->>W: Activar CLSID de DropTarget
    W->>F: Iniciar EXE con -Embedding
    F->>W: CoRegisterClassObject
    W->>F: CreateInstance
    F-->>X: IDropTarget
    X->>D: Drop con IDataObject
    D->>D: Leer CF_HDROP y enumerar rutas
    D->>F: Deliver con la lista
    F->>U: Crear una instancia de Enviar
```

En [Seleccion.cs](../src/Seleccion.cs), `Factory` y `Target` describen las interfaces COM con sus GUID y el orden de métodos que espera Windows. El servidor se registra para una activación y corre en un proceso separado de Explorer. [Activación LocalServer32](https://learn.microsoft.com/en-us/windows/win32/com/localserver32).

1. `FileTarget.Drop` solicita `CF_HDROP` mediante `IDataObject.GetData` y obtiene una estructura `STGMEDIUM`.
2. La primera llamada a `DragQueryFile` con índice `0xffffffff` devuelve el número de elementos. Cada ruta se lee después con un búfer de la longitud adecuada.
3. `ReleaseStgMedium` libera la memoria recibida aun cuando falle una lectura. La aplicación mantiene las cadenas copiadas.
4. `Selection.Deliver` publica el arreglo de rutas. El hilo de Windows Forms comprueba si la selección está lista cada 80 ms. Abandona el arranque tras 25 segundos sin entrega.
5. `Enviar.Valid` exige entre 1 y 1,000 archivos existentes. Solo entonces se crea una ventana para el conjunto.

[Formatos del portapapeles del shell](https://learn.microsoft.com/en-us/windows/win32/shell/clipboard) · [DragQueryFileW](https://learn.microsoft.com/en-us/windows/win32/api/shellapi/nf-shellapi-dragqueryfilew).

### Una falla que apareció durante las pruebas

El primer ensayo con el comando registrado dejó un proceso `-Embedding` sin ventana visible. Probar únicamente el ejecutable con una ruta no revelaba ese comportamiento. La corrección separó la entrega de los datos de la gestión del temporizador. La devolución COM asigna la lista y el hilo gráfico conserva el control de su temporizador. Se repitió la activación desde el shell con un archivo y después con tres tipos de archivo. La segunda prueba mostró una sola ventana con tres elementos.

## 3. Elegir la interfaz y gestionar el proceso hijo

[Red.cs](../src/Red.cs) consulta Network List Manager mediante COM. `GetNetworkId` obtiene el identificador del perfil y `GetAdapterId` permite cruzarlo con los adaptadores que expone .NET. Los métodos `Skip…` representan posiciones que no se llaman en la tabla de métodos COM. Cambiar su orden alteraría la interfaz binaria. [INetwork de Windows](https://learn.microsoft.com/en-us/windows/win32/api/netlistmgr/nn-netlistmgr-inetwork).

En [Enviar.cs](../src/Enviar.cs), `ChooseNetwork` comprueba el perfil registrado. Si falta, puede ofrecer el punto de acceso personal con una confirmación explícita. `CheckProfile` vuelve a verificar perfil, dirección y puerta de enlace cada tres segundos y al recibir una notificación de cambio de dirección.

`BeginTransfer` inicia Node.js con `UseShellExecute=false`, directorio de trabajo fijo y tuberías. La ruta elegida se serializa como dato JSON y nunca se concatena a una orden de consola. `HandleMessage` actualiza la interfaz mediante `BeginInvoke`. Al cerrar, `Stop` interrumpe el temporizador, libera la imagen y cierra la entrada estándar del hijo. Si el proceso no sale dentro del margen de espera, la ventana detiene ese proceso concreto.

## 4. Deshacer la integración

[Desinstalar.ps1](../Desinstalar.ps1) compara los comandos registrados con la ruta esperada antes de retirar las claves. También comprueba el destino y los argumentos del acceso de Inicio. Admite `-WhatIf`. El directorio de archivos recibidos queda fuera del alcance del script. [Procedimiento completo](uso.md#retirada).
