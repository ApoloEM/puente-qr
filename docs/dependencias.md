# Componentes del proyecto

[Inicio](../README.md) · [Cómo compilar](uso.md)

La aplicación se construye desde el código. Los binarios, los ajustes del equipo, los QR, las dependencias instaladas y los resultados temporales no forman parte del repositorio.

| Componente | Uso |
|---|---|
| .NET Framework y Windows Forms | Ventana nativa, temporizador, mapa de bits, proceso hijo y serialización JSON. |
| COM y API de Windows | Selección de archivos, notificación al Explorador, identificación de redes y ruta de Descargas. |
| Node.js 22 o posterior | HTTP, TCP, archivos, flujos, números aleatorios y temporizadores con módulos integrados. |
| [qrcode-terminal 0.12.0](https://www.npmjs.com/package/qrcode-terminal/v/0.12.0) | Se usa el módulo interno `vendor/QRCode`, basado en QRCode for JavaScript de Kazuhiko Arase. Su aviso indica MIT. El paquete incluye un archivo de licencia y avisos de terceros. |
| [yazl 3.3.1](https://www.npmjs.com/package/yazl/v/3.3.1) | Producción secuencial del ZIP. Licencia MIT. |
| [buffer-crc32 1.0.0](https://www.npmjs.com/package/buffer-crc32/v/1.0.0) | Dependencia transitiva para CRC del ZIP. Licencia MIT. |
| Python 3 | Opcional para comparar un ZIP con la biblioteca estándar. Pillow solo se necesita para regenerar el icono con [icon.py](../src/icon.py). |

El prototipo local utilizó una copia de la biblioteca QR incluida con npm. La versión de portafolio la restaura a través de [package-lock.json](../app/package-lock.json). Se comprobó que los archivos de la biblioteca coinciden al ignorar el terminador de línea. La ruta `vendor/QRCode` es interna y debe revisarse al actualizar. `private: true` en [package.json](../app/package.json) evita publicar accidentalmente el proyecto como paquete npm.

Las licencias de cada dependencia se conservan en los paquetes recuperados por npm. Este repositorio no concede una licencia adicional sobre el trabajo original.
