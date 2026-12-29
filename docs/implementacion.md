# De la selección a los bytes

[Inicio](../README.md) · [Windows](windows.md) · [Siguiente · Seguridad](seguridad.md)

## Dos procesos y una sesión

La ventana C# controla la interacción con Windows. Node.js se encarga de la red y el sistema de archivos. La separación permitió reutilizar el servidor del primer prototipo y mantener toda la selección del Explorador en una sola ventana.

| Canal | Ejemplo abreviado | Responsabilidad |
|---|---|---|
| Entrada estándar del hijo | `{"files":["C:\\Demo\\foto.png"],"host":"192.168.42.10","phone":"192.168.42.20"}` | Define el envío. En recepción la lista se vacía y se añade `destination`. |
| Salida estándar del hijo | `{"kind":"ready","qr":["…"],"deadline":0}` | La ventana convierte la matriz de bits en un mapa de píxeles. El valor real del vencimiento se expresa en milisegundos desde 1970 UTC. |
| Eventos del servidor | `opened`, `progress`, `receiving`, `saved`, `sent` | Notifican avances. `saved` confirma la publicación local y `sent` indica que el servidor acabó de entregar bytes. |
| Fin de entrada estándar | EOF | Provoca el cierre del servidor y las conexiones. |

Las tuberías transportan mensajes UTF-8 separados por saltos de línea. El navegador recibe los nombres y tamaños que necesita para mostrar la página. El directorio completo de origen permanece en la PC.

## 1. Construir y renderizar el QR

En [transfer.cjs](../app/transfer.cjs), `createTransfer` produce una ruta por sesión.

```js
const root = '/' + crypto.randomBytes(24).toString('base64url') + '/';
```

Los 24 bytes representan 192 bits y se convierten en 32 caracteres de Base64URL, a razón de seis bits por carácter. La codificación evita que el resultado introduzca separadores `/` dentro del identificador. [RFC 4648, sección 5](https://www.rfc-editor.org/rfc/rfc4648#section-5).

`qrMatrix` combina el protocolo, la dirección IPv4, el puerto y la ruta. El generador utiliza nivel de corrección M. La biblioteca entrega una cuadrícula booleana. La ventana dibuja cada módulo con un número entero de píxeles y deja un borde blanco de cuatro módulos. La corrección de errores del QR ayuda a leer la imagen. La confidencialidad del archivo depende de otros mecanismos.

## 2. Enviar una selección desde Windows

1. `metadata` guarda tamaño, identidad y fecha de modificación de cada archivo. `verified` vuelve a examinar el descriptor abierto antes de leer. Si cambió un dato relevante, el servidor puede devolver `409`. Es una comprobación de consistencia, no una instantánea inmutable.
2. [mobile.cjs](../app/mobile.cjs) genera HTML. Escapa los nombres antes de insertarlos y solo ofrece previsualización a determinados formatos de imagen. [mobile.css](../app/mobile.css) ajusta la página al ancho disponible y al tema del dispositivo.
3. `sendFile` distingue `HEAD`, descarga completa y lectura parcial. El servidor manda un nombre básico y otro codificado en UTF-8 mediante `filename*` para conservar acentos. [Content-Disposition, RFC 6266](https://www.rfc-editor.org/rfc/rfc6266.html).
4. `fs.createReadStream` y `pipeline` conectan el descriptor con la respuesta. Si la red consume los datos más despacio que el disco, la contrapresión regula la producción de bloques. La memoria no necesita crecer en proporción al tamaño completo de cada archivo. [Flujos de Node.js](https://nodejs.org/api/stream.html).
5. Para varios archivos, `zipAll` usa `yazl.addReadStreamLazy`. Cada lectura se abre cuando llega su turno. Se almacenan las entradas sin recompresión para poder calcular el tamaño de salida y evitar un segundo archivo de trabajo. Un ZIP todavía añade cabeceras, descriptores y un directorio central.

Si dos directorios de origen contienen `foto.png`, el ZIP incluye `foto.png` y `foto (2).png`. La estructura de directorios se aplana. La comparación normaliza Unicode antes de identificar colisiones.

## 3. Recibir desde Safari

[upload.js](../app/upload.js) presenta selectores para la fototeca y para archivos. La selección se acumula en memoria como referencias a objetos `File`. Al tocar **Enviar a la PC**, el cliente procesa la cola en orden. Cada `XMLHttpRequest` transmite un archivo como cuerpo binario, junto con `X-File-Name` y `X-File-Size`. El progreso combina los bytes de los archivos anteriores con el evento de carga actual.

```mermaid
flowchart TD
    A[Recibir PUT] --> B{¿Solicitud permitida?}
    B -->|No| C[Responder sin publicar]
    B -->|Sí| D[Crear temporal exclusivo]
    D --> E[Contar y escribir bloques]
    E --> F{¿Tamaño correcto y carga completa?}
    F -->|No| G[Limpiar temporal]
    F -->|Sí| H[Marcar origen y crear enlace duro]
    H --> I[Retirar nombre temporal]
    I --> J[201 Created]
```

[inbox.cjs](../app/inbox.cjs) crea una subcarpeta por sesión dentro de Descargas. El nombre se normaliza, se reemplazan caracteres de ruta, se controlan los nombres reservados de Windows y ciertas extensiones reciben el sufijo `.recibido`.

El archivo temporal se abre con `wx` para exigir una creación exclusiva. El flujo cuenta los bytes y comprueba que se haya recibido la solicitud completa. En Windows, el servidor añade el flujo alternativo `Zone.Identifier` y crea un enlace duro de NTFS bajo el nombre final. El sistema rechaza un enlace si ya existe ese destino. Una vez publicado, se quita el nombre temporal. Ambos nombres apuntan a los mismos datos durante la transición. Esta técnica requiere soporte del sistema de archivos y no garantiza persistencia frente a una pérdida de energía.

### Qué ocurre cuando algo falla

| Señal | Significado en este proyecto |
|---|---|
| `400` | Metadatos incompletos o tamaño incoherente al iniciar la carga. |
| `404` | Ruta, método, Host u origen no admitido. Una IP ajena se descarta antes en el socket. |
| `409` | Ocupado con otro archivo o cambio del original antes de enviarlo. |
| `413` | Se superaría el número de archivos o el tamaño total. |
| `416` | Intervalo de bytes no admitido. |
| `507` | No queda la reserva de 128 MiB tras guardar la carga. |
| Interrupción | Un error durante el flujo puede cerrar la conexión sin una respuesta HTTP completa. |

Una carga confirmada se conserva aunque falle la siguiente. Cada reintento se trata como una creación nueva. Si la PC guardó el archivo y la respuesta se perdió, un reintento puede crear un duplicado. Sería razonable añadir identificadores de operación y confirmación de lotes en una versión futura.
