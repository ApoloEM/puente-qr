# Puente QR · Windows ↔ iPhone

¿Cómo paso una captura de mi computadora al teléfono sin mandármela por correo? Esa pregunta llevó a construir una herramienta de Windows que convierte una selección del Explorador en una sesión HTTP temporal. El iPhone abre la sesión con la cámara y Safari. El mismo programa puede recibir un lote en la PC.

**Proyecto personal de [ApoloEM](https://github.com/ApoloEM)** · C# y Windows Forms · COM · Node.js · JavaScript · PowerShell

> **Alcance de seguridad.** Este prototipo usa HTTP sobre una red local de confianza. La ruta aleatoria controla el acceso, pero el contenido viaja sin TLS. Evita redes públicas y archivos confidenciales. [Qué protege cada capa](docs/seguridad.md).

<p align="center">
  <img src="docs/img/lote.png" width="310" alt="Descarga de tres archivos en el iPhone, juntos en ZIP o por separado">
  &nbsp;
  <img src="docs/img/recibir.png" width="310" alt="Selección de fotos y documentos para enviarlos desde Safari a Windows">
</p>
<p align="center"><em>Interfaz web real en WebKit con archivos sintéticos, en modo oscuro y claro.</em></p>

## Del primer PNG a dos direcciones

El primer prototipo leía una captura completa en memoria y contestaba con sus bytes. Al añadir videos, archivos múltiples y el sentido inverso aparecieron tres problemas interesantes.

| Problema | Decisión de ingeniería | Código |
|---|---|---|
| Un clic sobre varios archivos podía abrir una ventana por elemento. | Un servidor COM recibe la selección completa como `CF_HDROP`. | [Seleccion.cs](src/Seleccion.cs) |
| Construir un ZIP de varios gigabytes podía duplicar el espacio en disco. | Un flujo de lectura alimenta el ZIP y la respuesta HTTP por bloques. | [transfer.cjs](app/transfer.cjs) |
| Un envío incompleto podía confundirse con un archivo terminado. | La PC valida el tamaño antes de publicar el resultado en NTFS y conserva los nombres repetidos. | [inbox.cjs](app/inbox.cjs) |

## Recorrido de una sesión

```mermaid
sequenceDiagram
    actor U as Usuario
    participant E as Explorador
    participant C as Windows Forms
    participant N as Node.js
    participant S as Safari
    U->>E: Enviar selección o recibir
    E->>C: Lista de archivos o --recibir
    C->>C: Comprobar perfil e interfaz
    C->>N: Configuración por entrada estándar
    N-->>C: Matriz QR y vencimiento
    C-->>S: La cámara lee la URL
    S->>N: GET de la página
    alt PC a iPhone
        S->>N: GET de un archivo o del ZIP
        N-->>S: Flujo de bytes
    else iPhone a PC
        loop Un PUT por archivo
            S->>N: Nombre, tamaño y contenido
            N-->>S: 201 al completar la escritura
        end
    end
    U->>C: Cerrar
    C->>N: Cerrar la entrada estándar
    N->>N: Cerrar conexiones y puerto
```

La ventana dura lo que dure la tarea. El instalador registra acciones para el usuario actual. No crea un servicio de Windows ni una tarea de inicio automático.

## Explorar sin instalar

En Windows 11 x64, con Node.js 22 o posterior, npm, PowerShell de 64 bits y el compilador de .NET Framework, abre una terminal en la raíz del repositorio.

```powershell
Push-Location app
npm.cmd ci --ignore-scripts
npm.cmd test
Pop-Location
.\Compilar.ps1
.\tests\Redes.ps1
```

Las pruebas HTTP usan la interfaz de bucle local. La prueba de C# inyecta perfiles simulados. Ninguna de estas instrucciones registra opciones en el Explorador. [Instalación opcional y retirada](docs/uso.md).

## Uso tras la instalación

- **Windows → iPhone.** Selecciona archivos, usa **Mayús + clic derecho → Enviar al iPhone** y escanea el QR. Descarga el ZIP o elige un archivo.
- **iPhone → Windows.** Abre **Recibir del iPhone** en Inicio o desde el fondo de una carpeta. Escanea el QR, agrega fotos y documentos y toca **Enviar a la PC**. Los resultados aparecen en **Descargas → Desde mi iPhone**.

El servidor admite nuevas solicitudes durante diez minutos. Se pueden seleccionar hasta 1,000 archivos desde Windows. El límite en el sentido inverso es de 200 archivos y 20 GiB acumulados por sesión.

## Cuaderno técnico

1. [Redes y protocolo](docs/redes.md) · Del QR al socket TCP, subredes, HTTP, rangos y tráfico móvil.
2. [Integración con Windows](docs/windows.md) · Verbos, Registro, COM, modelo de selección y comunicación entre procesos.
3. [Programación de los dos flujos](docs/implementacion.md) · Lectura del código, ZIP, progreso, manejo de errores y publicación en NTFS.
4. [Seguridad y cifrado](docs/seguridad.md) · Modelo de confianza, WPA, TLS y diseño pendiente de una versión autenticada.
5. [Pruebas y límites](docs/pruebas.md) · Cómo reproducir el experimento y qué quedó sin validar.
6. [Guía operativa](docs/uso.md) · Dependencias, compilación, instalación y desinstalación.

## Cierre del proyecto

Una vez comprobado que Phone Link cubría el uso diario, retiré la instalación local. Conservo este trabajo como estudio de redes e integración de escritorio. La decisión práctica más importante fue distinguir entre **llegar al otro equipo**, **permitirle una operación** y **proteger el contenido en tránsito**. Cada problema requiere un mecanismo diferente.

Las dependencias se recuperan con [package-lock.json](app/package-lock.json). Sus licencias y procedencia se describen en [dependencias](docs/dependencias.md).
