# Qué protege el enlace y qué queda expuesto

[Inicio](../README.md) · [Código](implementacion.md) · [Siguiente · Pruebas](pruebas.md)

**Usar únicamente en una red de confianza y con archivos de prueba.** La versión 2.0 implementa HTTP local. No implementa HTTPS, cifrado de extremo a extremo, emparejamiento persistente ni autenticación criptográfica del teléfono.

## Separar las responsabilidades

| Capa | Mecanismo | Alcance |
|---|---|---|
| Radio | WPA2 o WPA3, si la red lo proporciona | Protege el enlace inalámbrico entre estación y punto de acceso. La aplicación no configura ni verifica el protocolo negociado. |
| Red | Perfil de Windows, IPv4 privada, subred y dirección del par | Reduce la posibilidad de compartir en otra red por error. Una IP se puede reasignar. |
| Transporte | TCP | Ordena y retransmite datos. No aporta confidencialidad. |
| Aplicación | URL aleatoria, rutas permitidas, límites y caducidad | Reduce accesos accidentales. La ruta y los datos circulan por HTTP. |
| Disco | Directorio independiente, escritura temporal, nombre único y marca de origen | Reduce sobrescrituras y resultados incompletos. El contenido recibido sigue siendo de origen externo. |

La URL funciona como una capacidad temporal. Conocerla permite solicitar ciertas operaciones desde la dirección aceptada. Base64URL representa el valor aleatorio como texto. Cualquier equipo capaz de leer el intercambio HTTP en el trayecto puede observar ese valor y el contenido. Se debe proteger la imagen del QR como un enlace privado mientras dura la sesión.

## Tres escenarios

**Casa.** El programa recuerda un perfil de Windows, comprueba la subred y acepta una IP de origen. Solo esa interfaz escucha. La red doméstica también puede incluir equipos de invitados, dispositivos comprometidos o un punto de acceso administrado por terceros. Estas comprobaciones no acreditan la identidad de la persona que sostiene el teléfono.

**Wi-Fi público.** Los clientes pueden estar aislados y no verse entre sí. Si hay conectividad, tampoco está garantizada la confianza en la infraestructura. La aplicación pausa la sesión ante un perfil desconocido. No se debe registrar una red pública como red de casa para evitar esa pausa.

**Punto de acceso del teléfono.** Si Windows detecta un adaptador Wi-Fi con la puerta de enlace `172.20.10.1`, pregunta al usuario si está conectado al iPhone propio. Esa dirección es una heurística. Otro equipo puede utilizarla y algunas redes legítimas pueden no coincidir. La respuesta predeterminada es rechazar. Apple documenta WPA2/WPA3 Personal y un modo de compatibilidad con WPA2. El enlace puede evitar la infraestructura escolar, pero la PC también puede adquirir acceso a internet a través del plan móvil. [Seguridad Wi-Fi de Apple](https://support.apple.com/es-mx/guide/security/secfd166f620/web) · [Trayectos de red y consumo](redes.md#un-archivo-de-500-mb-y-un-plan-de-prepago).

## Medidas que sí incluye el código

- La sesión admite nuevas solicitudes durante 600 segundos. Una transferencia ya iniciada puede terminar después. El botón de cierre interrumpe los flujos activos.
- La conexión debe llegar desde la dirección elegida. El servidor comprueba `Host` y exige el origen de la página para los `PUT`. Estos encabezados son controles de contexto del navegador, no prueba de identidad.
- Se separan las rutas de descarga de las de recepción. El directorio de Descargas nunca se ofrece como listado HTTP.
- El HTML incorpora una política de seguridad de contenido, un nonce para el script de la página, `no-store`, `no-referrer` y `nosniff`. Estas medidas limitan comportamientos del navegador. No impiden que alguien con control del trayecto altere una respuesta HTTP completa.
- Los archivos recibidos no se ejecutan. La lista de extensiones de precaución es limitada. La marca de zona no reemplaza la revisión del archivo.

## Qué añadiría TLS 1.3

Esta sección documenta una **propuesta de evolución**. La referencia del protocolo es [RFC 8446](https://www.rfc-editor.org/rfc/rfc8446#section-1).

1. El cliente tendría que validar que el certificado corresponde al servidor previsto y que la cadena conduce a una autoridad que ya considera de confianza. La identidad usada en el enlace y el certificado tendrían que coincidir.
2. Durante la negociación, los extremos determinarían los parámetros y establecerían claves de sesión. La implementación debería delegar estos pasos a una biblioteca TLS mantenida.
3. Los registros TLS proporcionarían confidencialidad e integridad de los datos de aplicación. Seguirían siendo visibles ciertos metadatos de tráfico, como direcciones, duración y cantidades aproximadas de datos.
4. Autenticar el servidor seguiría dejando pendiente decidir qué cliente está autorizado. Una evolución posible pediría confirmación de la sesión en la PC y vincularía los permisos a esa conexión.

El reto de una aplicación con una IPv4 privada cambiante es distribuir confianza sin pedir al usuario que acepte advertencias de certificados. Un certificado autofirmado sin validación previa no resuelve la identidad. Tampoco basta con enviar por HTTP un script que promete cifrar los archivos, ya que ese mismo script podría cambiar en tránsito.

## Comparación con AirDrop

AirDrop utiliza descubrimiento por Bluetooth de bajo consumo, Wi-Fi entre pares y TLS. Puente QR delega el descubrimiento en la cámara y usa una red IP existente. Se parecen en la intención de acercar dos equipos, pero no son interoperables. [Seguridad de AirDrop, Apple](https://support.apple.com/es-mx/guide/security/sec2261183f4/web).

El uso cotidiano terminó cubierto por Phone Link y Enlace a Windows. Este proyecto no auditó su protocolo y no asigna un nivel de seguridad comparativo a ese producto. [Función de transferencia de Microsoft](https://blogs.windows.com/windows-insider/2024/12/11/sharing-files-between-your-iphone-and-windows-pc-rolling-out-to-windows-insiders/).
