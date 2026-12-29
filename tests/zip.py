"""Contrasta el ZIP producido por Node.js con un lector independiente."""
from pathlib import Path
from zipfile import ZipFile

tests = Path(__file__).resolve().parent
batches = list(tests.glob("local-*/lote.zip"))
if not batches:
    raise SystemExit("Ejecuta npm test en app antes de verificar el ZIP.")

batch = max(batches, key=lambda p: p.stat().st_mtime_ns)
with ZipFile(batch) as archive:
    entries = archive.namelist()
    if len(entries) != 5 or len(set(entries)) != 5 or archive.testzip() is not None:
        raise SystemExit("El ZIP no contiene cinco entradas distintas e íntegras.")
    originals = [
        "Prueba número 1 & 50% (🤖) [a].png",
        "Música de prueba #1.bin",
        "Vacío",
        "a.html",
    ]
    if entries[:4] != originals or entries[4] != Path(originals[0]).stem + " (2).png":
        raise SystemExit("No se conservó el orden o el nombre de una entrada.")
    for entry, source in zip(entries, originals + originals[:1]):
        if archive.read(entry) != (batch.parent / source).read_bytes():
            raise SystemExit(f"Contenido inesperado en {entry}.")
print("OK: cinco entradas verificadas byte a byte con zipfile.")
