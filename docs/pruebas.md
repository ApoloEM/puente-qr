# Pruebas y límites del experimento

[Inicio](../README.md) · [Seguridad](seguridad.md) · [Instalación](uso.md)

## Laboratorio reproducible

La prueba de red levanta el servidor en `127.0.0.1` con archivos generados por el propio script. Se puede observar un ciclo de transferencia sin exponer el servicio en el Wi-Fi. Para probar Windows Forms se inyectan perfiles y respuestas controlados. Se necesita Windows para comprobar el flujo alternativo de NTFS y los componentes de escritorio.

```powershell
Push-Location app
npm.cmd ci --ignore-scripts
npm.cmd test
Pop-Location
.\Compilar.ps1
.\tests\Redes.ps1
# Opcional, con Python 3 instalado
python .\tests\zip.py
```

| Prueba | Criterio observable |
|---|---|
| [Servidor HTTP](../tests/test.cjs) | Los bytes de cada respuesta coinciden con los originales, incluido un archivo vacío y nombres con Unicode. |
| Rutas y métodos | Un método incorrecto, un origen distinto y las rutas del otro sentido no publican el archivo. |
| Descargas parciales | Se comprueba `206` con el intervalo pedido y `416` fuera de rango. |
| Cambio del archivo | Alterar el tamaño después de iniciar la sesión produce `409` antes de la descarga. |
| [ZIP con lector independiente](../tests/zip.py) | Se leen cinco entradas con Python, se comprueban sus CRC y se compara el contenido byte por byte, incluida la segunda copia de un nombre repetido. |
| Recepción | La PC conserva dos archivos homónimos, sanea los nombres y en Windows escribe la marca de zona. |
| Fin de sesión | La prueba inyecta 200 ms en vez de diez minutos y comprueba que el puerto deja de aceptar conexiones. |
| [Política de red](../tests/Redes.cs) | Se acepta el perfil doméstico. Un perfil distinto con igual subred se bloquea. El candidato a punto de acceso requiere confirmación. |

Los resultados se escriben en `tests/local-*` y `tests/qa-*` para poder inspeccionarlos. Git los ignora. La prueba del ZIP lee el lote creado más recientemente. La comparación se hace sobre el ejemplo pequeño del laboratorio, no sobre un archivo de 20 GiB.

## Verificaciones de integración

Durante el desarrollo se comprobaron estos escenarios por separado.

- **Primer prototipo.** Se abrió una captura real en el iPhone desde la red doméstica.
- **Explorador de Windows 11.** Se invocó el verbo con un archivo y luego con tres archivos de tipos distintos. La segunda selección produjo una ventana. Se comprobó que el fondo del escritorio y el de una carpeta mostraran una sola acción de recepción.
- **Ciclo de vida.** Otro lector decodificó los QR de las ventanas de envío y recepción. Se comprobó que apuntaran al puerto del servidor y que el proceso hijo terminara al cerrar.
- **Navegador.** En WebKit y Chromium con tamaño móvil se eligieron archivos de prueba, se quitó y volvió a añadir un elemento, se subieron tres archivos y se descargaron un ZIP y una imagen. Las capturas del README proceden de WebKit en Windows. Se usaron datos sintéticos.
- **Redes simuladas.** Se ensayaron una red privada con la misma subred que la registrada, otra subred, ausencia de adaptador y los dos resultados del diálogo de confirmación.

## Qué no se comprobó

No se verificó la versión final contra un punto de acceso físico del iPhone. Una prueba de WebKit en Windows no reproduce el selector de iOS, la suspensión en segundo plano ni todas las políticas de Safari. Tampoco se midieron rendimiento máximo, datos facturados por un operador, capacidad del límite superior ni resistencia frente a participantes hostiles. El programa no tiene una auditoría de seguridad.

## Prueba manual sugerida

Usa una LAN de confianza y archivos de demostración. Selecciona una foto y dos documentos, descarga el ZIP, ábrelo en Archivos y verifica sus nombres. Después crea una sesión de recepción, elige los mismos archivos en Safari y revisa la carpeta de la PC. Cierra la ventana y confirma que el enlace anterior ya no abre. Evita capturar o publicar QR activos.
