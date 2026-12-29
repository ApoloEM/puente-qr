'use strict';
const fs = require('node:fs');
const path = require('node:path');
const escape = (s) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
function sizeText(bytes) {
  let i = 0;
  while (bytes >= 1024 && i < 4) {
    i++;
    bytes /= 1024;
  }
  return (
    bytes.toLocaleString('es-MX', { maximumFractionDigits: 1 }) +
    ' ' +
    ['B', 'KiB', 'MiB', 'GiB', 'TiB'][i]
  );
}
function send(files) {
  const first = files[0],
    single = files.length === 1;
  const total = files.reduce((s, f) => s + f.size, 0);
  if (single)
    return (
      '<h1>' +
      escape(first.name) +
      '</h1><small>' +
      sizeText(total) +
      '</small>' +
      (first.mime
        ? '<img src="./foto/0" alt="Vista previa"><p>Mantén presionada la imagen para guardarla en Fotos.</p>'
        : '') +
      '<a class="primary" href="./archivo/0" download>Descargar en Archivos</a>'
    );
  return (
    '<h1>' +
    files.length +
    ' archivos</h1><small>' +
    sizeText(total) +
    ' en total</small>' +
    '<a class="primary" href="./lote.zip" download>Descargar todo en ZIP</a>' +
    '<p>En Archivos, toca el ZIP para descomprimirlo.</p><h2>Descarga individual</h2>' +
    files
      .map(
        (f, i) =>
          '<article><div><b>' +
          escape(f.name) +
          '</b><small>' +
          sizeText(f.size) +
          '</small></div>' +
          (f.mime
            ? '<a href="./foto/' + i + '" aria-label="Ver imagen ' + (i + 1) + '">Ver</a>'
            : '') +
          '<a download href="./archivo/' +
          i +
          '" aria-label="Descargar archivo ' +
          (i + 1) +
          '">Bajar</a></article>',
      )
      .join('')
  );
}
function page(files, nonce) {
  const receive = files.length === 0,
    title = receive ? 'Enviar a tu PC' : 'Desde tu PC';
  const body = receive
    ? '<h1>Enviar a tu PC</h1><p>Elige varias fotos, videos o documentos. Se guardarán en <strong>Descargas › Desde mi iPhone</strong> en tu PC.</p>' +
      '<input type="file" multiple accept="image/*,video/*" id="photos" hidden><input type="file" multiple id="files" hidden>' +
      '<div class="pickers"><button class="primary" id="gallery">Fotos y videos</button><button class="primary secondary" id="choose">Archivos</button></div>' +
      '<div id="selection" aria-live="polite"></div><button class="primary" id="start" hidden>Enviar a la PC</button>' +
      '<progress max="100" value="0" hidden></progress><p id="status" role="status"></p><div id="list"></div>' +
      '<script nonce="' +
      nonce +
      '">' +
      fs.readFileSync(path.join(__dirname, 'upload.js'), 'utf8') +
      '</script>'
    : send(files);
  return Buffer.from(
    '<!doctype html><html lang="es-MX"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
      '<meta name="referrer" content="no-referrer"><title>' +
      title +
      '</title>' +
      '<style>' +
      fs.readFileSync(path.join(__dirname, 'mobile.css'), 'utf8') +
      '</style></head><body><main>' +
      '<header><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 8 Q12 -1 22 8 M5 12 Q12 5 19 12 M8 16 Q12 12 16 16"/><circle cx="12" cy="20" r="1"/></svg>' +
      (receive ? 'iPhone → PC' : 'PC → iPhone') +
      ' · Red local</header>' +
      body +
      '<footer>' +
      (receive ? 'Hasta 200 archivos y 20 GiB por sesión. ' : '') +
      'Mantén esta página y la ventana de la PC abiertas hasta que termine la transferencia.</footer></main></body></html>',
  );
}
module.exports = { page, sizeText };
