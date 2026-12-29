'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { pipeline, Transform } = require('node:stream');
const maxBytes = 20 * 1024 ** 3;
function safeName(raw) {
  let name = String(raw)
    .normalize('NFC')
    .replace(/[\x00-\x1f\x7f<>:"/\\|?*\u202a-\u202e\u2066-\u2069]/g, '_')
    .replace(/^[ .]+|[ .]+$/g, '');
  if (!name) name = 'Archivo';
  if (/^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]|conin\$|conout\$)\s*(?:\.|$)/i.test(name))
    name = '_' + name;
  if (name.length > 132) {
    const ext = path.extname(name).slice(0, 24);
    name = name.slice(0, 128 - ext.length).replace(/[\uD800-\uDBFF]$/, '') + ext;
  }
  // Evita archivos de configuración del Explorador, accesos directos y ejecución accidental.
  if (
    /^(desktop\.ini|autorun\.inf|thumbs\.db)$/i.test(name) ||
    /\.(exe|pif|scr|cpl|lnk|url|scf|cmd|bat|com|js|jse|vbs|vbe|wsf|wsh|ps1|hta|msi|msp|reg|library-ms|search-ms|settingcontent-ms|application|appref-ms|dll|sys|jar|chm|inf|sct|gadget)$/i.test(
      name,
    )
  )
    name += '.recibido';
  return name;
}
function uniqueName(original, taken) {
  const ext = path.extname(original),
    base = original.slice(0, original.length - ext.length);
  let name = original;
  for (let n = 2; taken(name); n++) name = base + ' (' + n + ')' + ext;
  return name;
}
function newInbox(destination, emit) {
  let folder = null,
    count = 0,
    stored = 0,
    busy = false,
    partial = null;
  function prepare() {
    if (!folder) {
      fs.mkdirSync(destination, { recursive: true });
      if (fs.lstatSync(destination).isSymbolicLink()) throw Error('Carpeta no válida');
      const date = new Date(),
        pad = (n) => String(n).padStart(2, '0');
      const stamp =
        [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-') +
        ' ' +
        [pad(date.getHours()), pad(date.getMinutes()), pad(date.getSeconds())].join('.');
      folder = fs.mkdtempSync(path.join(destination, stamp + ' - '));
    }
    const st = fs.lstatSync(folder);
    if (!st.isDirectory() || st.isSymbolicLink()) throw Error('Carpeta no válida');
    return folder;
  }
  function clean() {
    if (partial)
      try {
        fs.unlinkSync(partial);
        partial = null;
      } catch {}
  }
  function upload(req, res) {
    function reply(code) {
      if (!res.destroyed && !res.headersSent) res.writeHead(code, { 'Content-Length': 0 }).end();
    }
    if (busy) return reply(409);
    const nameHeader = req.headers['x-file-name'],
      s = req.headers['x-file-size'];
    if (
      !nameHeader ||
      nameHeader.length > 4096 ||
      !/^\d{1,14}$/.test(s) ||
      req.headers['content-type'] !== 'application/octet-stream' ||
      (req.headers['content-length'] !== undefined && req.headers['content-length'] !== s)
    )
      return reply(400);
    const size = Number(s);
    if (size + stored > maxBytes || count >= 200) return reply(413);
    let name;
    try {
      name = safeName(decodeURIComponent(nameHeader));
    } catch {
      return reply(400);
    }
    try {
      const dir = prepare();
      const free = fs.statfsSync(dir);
      if (free.bavail * free.bsize < size + 128 * 1024 ** 2) return reply(507);
      const file = path.join(dir, '.' + crypto.randomBytes(12).toString('hex') + '.part');
      const fd = fs.openSync(file, 'wx');
      partial = file;
      const out = fs.createWriteStream(file, { fd, autoClose: true });
      busy = true;
      let bytes = 0,
        last = 0;
      const meter = new Transform({
        transform(chunk, enc, cb) {
          bytes += chunk.length;
          if (bytes > size) return cb(new Error('Tamaño incorrecto'));
          if (Date.now() - last > 300) {
            last = Date.now();
            emit({
              kind: 'receiving',
              count: count + 1,
              pct: Math.min(99, Math.floor((bytes * 100) / Math.max(size, 1))),
            });
          }
          cb(null, chunk);
        },
      });
      pipeline(req, meter, out, (err) => {
        busy = false;
        if (err || bytes !== size || !req.complete) {
          clean();
          emit({ kind: 'interrupted' });
          return reply(400);
        }
        try {
          // En NTFS marca los archivos que llegan de otra máquina. Nunca ejecuta las cargas.
          if (process.platform === 'win32')
            fs.writeFileSync(file + ':Zone.Identifier', '[ZoneTransfer]\r\nZoneId=3\r\n');
          const dest = path.join(
            dir,
            uniqueName(name, (n) => fs.existsSync(path.join(dir, n))),
          );
          // El enlace duro falla si ya existe el destino. El archivo sólo se publica completo.
          fs.linkSync(file, dest);
          stored += size;
          count++;
          clean();
          emit({ kind: 'saved', count, folder: dir });
          return reply(201);
        } catch {
          clean();
          emit({ kind: 'storage' });
          return reply(500);
        }
      });
    } catch {
      clean();
      busy = false;
      emit({ kind: 'storage' });
      return reply(500);
    }
  }
  return { upload, clean };
}
module.exports = { newInbox, uniqueName, safeName, maxBytes };
