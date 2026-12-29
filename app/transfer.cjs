'use strict';
// Un proceso por ventana. Nunca se interpreta una ruta recibida por HTTP.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const crypto = require('node:crypto');
const { pipeline } = require('node:stream');
const QR = require('qrcode-terminal/vendor/QRCode');
const images = new Map(
  Object.entries({
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.avif': 'image/avif',
  }),
);
function lanAddress(phone, interfaces = os.networkInterfaces()) {
  if (!net.isIPv4(phone) || !/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(phone))
    return null;
  const ips = Object.values(interfaces)
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal);
  if (ips.some((i) => i.address === phone)) return null;
  const number = (ip) => ip.split('.').reduce((n, b) => (n << 8) | Number(b), 0);
  const dest = number(phone);
  const chosen = ips
    .filter((i) => {
      const ip = number(i.address),
        mask = number(i.netmask);
      return mask && (ip & mask) === (dest & mask) && (dest & ~mask) !== 0 && (dest | mask) !== -1;
    })
    .sort((a, b) => +b.cidr.split('/')[1] - +a.cidr.split('/')[1])[0];
  return chosen && chosen.address;
}
function qrMatrix(link) {
  const qr = new QR(-1, 0); // M
  qr.addData(link);
  qr.make();
  return qr.modules.map((row) => row.map((b) => (b ? '1' : '0')).join(''));
}
function rangeOf(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/i.exec(header);
  if (!m || (!m[1] && !m[2]) || !size) return null;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(size - 1, Number(m[2])) : size - 1;
  return start <= end && start < size ? { start, end } : null;
}

const { ZipFile } = require('yazl');
const { newInbox, uniqueName } = require('./inbox.cjs');
const { sizeText, page } = require('./mobile.cjs');
function metadata(file) {
  const info = fs.statSync(file);
  if (!info.isFile()) throw Error('Archivo no disponible');
  return {
    file,
    name: path.basename(file),
    info,
    size: info.size,
    mime: images.get(path.extname(file).toLowerCase()),
  };
}
function verified(item) {
  const fd = fs.openSync(item.file, 'r');
  try {
    const now = fs.fstatSync(fd),
      a = item.info;
    if (now.size !== a.size || now.ino !== a.ino || now.dev !== a.dev || now.mtimeMs !== a.mtimeMs)
      throw Error('Cambió el archivo');
    return fd;
  } catch (e) {
    fs.closeSync(fd);
    throw e;
  }
}
function headers(res, name, type, inline = false) {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 ._-]/g, '_');
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (c) => '%' + c.charCodeAt(0).toString(16),
  );
  res.setHeader('Content-Type', type);
  res.setHeader(
    'Content-Disposition',
    (inline ? 'inline' : 'attachment') + '; filename="' + base + "\"; filename*=UTF-8''" + encoded,
  );
}
function progress(emit, length) {
  let prev = 0,
    bytes = 0;
  return (chunk) => {
    bytes += chunk.length;
    if (Date.now() - prev > 350) {
      prev = Date.now();
      emit({
        kind: 'progress',
        pct: Math.min(99, Math.floor((100 * bytes) / Math.max(length, 1))),
      });
    }
  };
}
function zipAll(items, res, emit, head, reject) {
  try {
    for (const item of items) fs.closeSync(verified(item));
  } catch {
    emit({ kind: 'changed' });
    return reject(409);
  }
  const zip = new ZipFile(),
    names = new Set();
  let current = null,
    aborted = false;
  const fail = () => {
    if (aborted) return;
    aborted = true;
    if (current) current.destroy();
    zip.outputStream.destroy();
    res.destroy();
    if (!head) emit({ kind: 'interrupted' });
  };
  zip.on('error', fail);
  res.on('close', () => {
    if (!res.writableFinished) fail();
  });
  for (const item of items) {
    const key = (n) => n.normalize('NFC').toLowerCase();
    const filename = uniqueName(item.name, (n) => names.has(key(n)));
    names.add(key(filename));
    zip.addReadStreamLazy(
      filename,
      { mtime: item.info.mtime, compress: false, size: item.size },
      (cb) => {
        if (aborted || head) return;
        try {
          current = fs.createReadStream(item.file, { fd: verified(item), autoClose: true });
          current.on('error', fail);
          cb(null, current);
        } catch (e) {
          fail();
        }
      },
    );
  }
  zip.end({}, (length) => {
    if (aborted) return;
    headers(res, 'Desde mi PC.zip', 'application/zip');
    if (length >= 0) res.setHeader('Content-Length', length);
    res.writeHead(200);
    if (head) {
      zip.outputStream.destroy();
      return res.end();
    }
    zip.outputStream.on('data', progress(emit, length));
    pipeline(zip.outputStream, res, (err) => {
      if (err) fail();
      else emit({ kind: 'sent' });
    });
  });
}
function sendFile(item, res, req, emit, preview, reject) {
  const { size, file } = item,
    head = req.method === 'HEAD';
  const partial = req.headers.range !== undefined && !head;
  const span = partial ? rangeOf(req.headers.range, size) : { start: 0, end: size - 1 };
  if (!span) {
    res.setHeader('Content-Range', 'bytes */' + size);
    return reject(416);
  }
  let fd;
  try {
    fd = verified(item);
  } catch {
    emit({ kind: 'changed' });
    return reject(409);
  }
  const length = span.end - span.start + 1;
  res.setHeader('Accept-Ranges', 'bytes');
  headers(res, item.name, preview ? item.mime : 'application/octet-stream', preview);
  res.setHeader('Content-Length', length);
  if (partial) res.setHeader('Content-Range', 'bytes ' + span.start + '-' + span.end + '/' + size);
  res.writeHead(partial ? 206 : 200);
  if (head || !size) {
    fs.closeSync(fd);
    res.end();
    if (!head) emit({ kind: 'sent' });
    return;
  }
  const source = fs.createReadStream(file, { fd, ...span, autoClose: true });
  source.on('data', progress(emit, length));
  pipeline(source, res, (err) =>
    emit({
      kind:
        err || source.bytesRead !== length
          ? 'interrupted'
          : length !== size
            ? 'partial'
            : preview
              ? 'preview'
              : 'sent',
    }),
  );
}
function createTransfer({ files, host, phone, destination }, emit, ttl = 600000) {
  if (!Array.isArray(files) || files.length > 1000 || (!files.length && !destination))
    throw Error('Selección incorrecta');
  const items = files.map(metadata);
  const inbox = items.length ? null : newInbox(destination, emit);
  const nonce = crypto.randomBytes(18).toString('base64');
  const html = page(items, nonce),
    root = '/' + crypto.randomBytes(24).toString('base64url') + '/';
  let authority,
    deadline,
    closed = false,
    timer;
  const server = http.createServer({ headersTimeout: 10000, requestTimeout: 0 }, (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Connection', 'close');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; connect-src 'self'; script-src 'nonce-" +
        nonce +
        "'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    );
    res.setHeader('Referrer-Policy', 'no-referrer');
    const reject = (code) => res.writeHead(code, { 'Content-Length': 0 }).end();
    if (
      closed ||
      Date.now() >= deadline ||
      req.socket.remoteAddress !== phone ||
      req.headers.host !== authority ||
      !req.url.startsWith(root)
    )
      return reject(404);
    const route = req.url.slice(root.length),
      head = req.method === 'HEAD';
    if (
      req.method === 'PUT' &&
      inbox &&
      route === 'recibir' &&
      req.headers.origin === 'http://' + authority
    )
      return inbox.upload(req, res);
    if (req.method !== 'GET' && !head) return reject(404);
    if (!route) {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': html.length,
      });
      res.end(head ? undefined : html);
      if (!head) emit({ kind: 'opened' });
      return;
    }
    if (inbox) return reject(404);
    if (route === 'lote.zip' && items.length > 1) return zipAll(items, res, emit, head, reject);
    const m = /^(archivo|foto)\/(0|[1-9][0-9]{0,3})$/.exec(route);
    if (!m || !items[+m[2]] || (m[1] === 'foto' && !items[+m[2]].mime)) return reject(404);
    sendFile(items[+m[2]], res, req, emit, m[1] === 'foto', reject);
  });
  server.maxConnections = 12;
  server.setTimeout(60000, (socket) => socket.destroy());
  server.on('connection', (socket) => {
    if (socket.remoteAddress !== phone) socket.destroy();
  });
  function stop() {
    closed = true;
    clearTimeout(timer);
    server.close();
    server.closeAllConnections();
    if (inbox) inbox.clean();
  }
  server.listen({ host, port: 0, exclusive: true }, () => {
    if (closed) return stop();
    authority = host + ':' + server.address().port;
    deadline = Date.now() + ttl;
    timer = setTimeout(() => {
      closed = true;
      server.close(() => emit({ kind: 'expired' }));
      emit({ kind: 'closing' });
    }, ttl);
    emit({
      kind: 'ready',
      host,
      qr: qrMatrix('http://' + authority + root),
      size: sizeText(items.reduce((a, b) => a + b.size, 0)),
      deadline,
    });
  });
  return { server, stop, link: () => 'http://' + authority + root };
}
if (require.main === module) {
  let active,
    exiting = false;
  const emit = (msg) => {
    if (!exiting) process.stdout.write(JSON.stringify(msg) + '\n');
  };
  function exit() {
    if (exiting) return;
    exiting = true;
    if (active) active.stop();
    setTimeout(() => process.exit(0), 250).unref();
  }
  process.stdout.on('error', exit);
  process.stdin.on('end', exit);
  process.stdin.on('error', exit);
  require('node:readline')
    .createInterface({ input: process.stdin })
    .on('line', (line) => {
      if (active) return exit();
      try {
        const data = JSON.parse(line.replace(/^\uFEFF/, ''));
        if (!data.host || lanAddress(data.phone) !== data.host) return emit({ kind: 'network' });
        active = createTransfer(data, emit);
        active.server.on('error', () => emit({ kind: 'network' }));
      } catch {
        emit({ kind: 'file' });
      }
    });
}
module.exports = { createTransfer, lanAddress, rangeOf };
