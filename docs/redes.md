# El recorrido de un archivo por la red

[Inicio](../README.md) · [Siguiente · Windows](windows.md)

## Lo que ve la cámara

Un QR de esta aplicación codifica una URL. En este ejemplo las direcciones son ficticias y la ruta se abrevia.

```text
http://192.168.42.10:51432/<sesion>/
       └──── IP ───┘ └─┬─┘ └───┬──┘
                     puerto    ruta
```

La IP identifica la interfaz de destino. El puerto permite que el sistema operativo entregue la conexión al servidor adecuado. La ruta distingue esa sesión de otra. El tamaño del archivo no interviene al generar el QR. Con la misma longitud de URL, un PNG de 2 KiB y un video de 2 GiB pueden usar matrices de igual tamaño.

En [transfer.cjs](../app/transfer.cjs), `server.listen` usa el puerto 0 para que el sistema elija uno disponible. Después del evento de escucha, `server.address().port` da el valor asignado. Solo entonces se construye el enlace. [API TCP de Node.js](https://nodejs.org/api/net.html#serverlisten).

## ¿A dónde se manda el paquete?

La herramienta busca IPv4 privadas de los bloques definidos en [RFC 1918](https://www.rfc-editor.org/rfc/rfc1918). El método `Red.Matches` y la función `lanAddress` comparan prefijos. Con una máscara /24, los primeros 24 bits corresponden a la red.

```text
Equipo       Dirección         Máscara          Resultado del AND
PC           192.168.42.10     255.255.255.0    192.168.42.0
iPhone       192.168.42.20     255.255.255.0    192.168.42.0
Otro equipo  192.168.43.20     255.255.255.0    192.168.43.0
```

En una LAN común sin rutas especiales, el primer par está al alcance directo del enlace. IPv4 usa normalmente ARP para resolver la dirección de enlace del vecino. El punto de acceso puede transportar los datos entre estaciones sin encaminarlos hacia internet. Una VPN, rutas más específicas o el aislamiento entre clientes pueden cambiar el resultado. Compartir un SSID tampoco garantiza que el punto de acceso autorice el tráfico entre clientes. [Decisión de entrega local o remota, RFC 1122, sección 3.3.1.1](https://www.rfc-editor.org/rfc/rfc1122#section-3.3.1.1).

Windows proporciona además un identificador del perfil de red. Compararlo reduce errores cuando dos redes distintas usan el mismo rango privado. La aplicación no considera que la coincidencia numérica sea prueba de identidad del teléfono.

## Quién inicia la conexión

Safari es el cliente en ambos sentidos. En una transferencia hacia la PC, el navegador también inicia la conexión y coloca los bytes del archivo en el cuerpo de la solicitud. El servidor abre un puerto en una IP determinada. Una conexión TCP se distingue por las IP y los puertos de ambos extremos. TCP ordena los bytes y retransmite las pérdidas. HTTP les da estructura y significado.

| Ruta relativa a la sesión | Petición | Respuesta habitual |
|---|---|---|
| `/` | `GET` | `200` con la página del modo elegido |
| `archivo/0` | `GET` o `HEAD` | Descarga o metadatos del primer archivo |
| `foto/0` | `GET` | Vista en línea si se reconoce el formato |
| `lote.zip` | `GET` | ZIP de la selección cuando hay más de un archivo |
| `recibir` | `PUT` | `201` tras publicar un archivo completo en la PC |

La tabla omite el prefijo aleatorio. El índice `0` se resuelve contra la lista elegida en Windows. Las solicitudes de archivos nunca proporcionan una ruta del disco. Las rutas de lectura de documentos y de recepción pertenecen a sesiones distintas.

### Ejemplo de lectura parcial

```http
GET /<sesion>/archivo/0 HTTP/1.1
Host: 192.168.42.10:51432
Range: bytes=0-1023
```

Si el documento contiene 4,096 bytes, la respuesta correcta indica un intervalo inclusivo. Su tamaño es `1023 − 0 + 1 = 1024` bytes.

```http
HTTP/1.1 206 Partial Content
Content-Range: bytes 0-1023/4096
Content-Length: 1024
Accept-Ranges: bytes
```

Una solicitud fuera de rango produce `416`. Solo se implementa un intervalo por petición de archivo individual. El ZIP se produce secuencialmente. La recepción carece de reanudación por bloques. [Semántica HTTP, RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html).

## Un archivo de 500 MB y un plan de prepago

Hay dos trayectos posibles cuando la computadora está conectada al punto de acceso del teléfono.

```mermaid
flowchart LR
    PC[PC] <-->|Archivo por Wi-Fi local| IP[iPhone]
    IP <-->|Acceso a internet| OP[Red del operador]
    OP <--> N[Nube y otros servicios]
```

Si el archivo ya está en la PC y Safari lo solicita a la IP privada de la PC, el flujo termina en el iPhone. Los 500 MB de ese intercambio local no implican por sí mismos 500 MB enviados a través del operador. Si el original estaba en la nube, la PC podría descargarlo primero. Si el destino se sincroniza con iCloud, el teléfono podría subirlo después. También puede haber actualizaciones y sincronizaciones ajenas a la aplicación.

Esa diferencia se deduce de la ruta del tráfico. No se midió el consumo de una línea celular ni se verificó cómo factura un operador concreto. Para evitar exponer un saldo de prepago, se puede realizar el experimento en una LAN de confianza sin compartir la conexión celular. En Windows, marcar una conexión como de uso medido reduce ciertas tareas de fondo y no garantiza consumo cero. [Compartir Internet de Apple](https://support.apple.com/es-mx/111785) · [Conexiones de uso medido de Microsoft](https://support.microsoft.com/es-es/windows/experience/connectivity-networking/metered-connections-in-windows).
