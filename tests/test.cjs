const { createTransfer, lanAddress, rangeOf } = require('../app/transfer.cjs');
const { maxBytes, safeName } = require('../app/inbox.cjs');
const fs = require('node:fs'),
  http = require('node:http'),
  path = require('node:path');
const assert = require('node:assert/strict'),
  { once } = require('node:events'),
  { randomBytes } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const root = fs.mkdtempSync(path.join(__dirname, 'local-'));
function request(url, opts = {}, body) {
  return new Promise((resolve, reject) => {
    const req = http.request(url, { agent: false, ...opts }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('error', reject);
      res.on('end', () =>
        resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }),
      );
    });
    req.on('error', reject);
    req.setTimeout(7000, () => req.destroy(new Error('timeout')));
    req.end(body);
  });
}
async function transfer(files, fn, phone = '127.0.0.1', ttl = 600000) {
  const log = [],
    tr = createTransfer(
      { files, host: '127.0.0.1', phone, destination: path.join(root, 'recibidos') },
      (m) => log.push(m),
      ttl,
    );
  try {
    await once(tr.server, 'listening');
    assert.equal(log[0].kind, 'ready');
    await fn(tr.link(), log, tr);
  } finally {
    tr.stop();
  }
}
async function test() {
  const mock = {
    wifi: [
      {
        family: 'IPv4',
        internal: false,
        address: '192.168.42.10',
        netmask: '255.255.255.0',
        cidr: '192.168.42.10/24',
      },
    ],
  };
  for (const ip of [
    '',
    '127.0.0.1',
    '1.1.1.1',
    '192.168.42.10',
    '192.168.42.255',
    '192.168.42.0',
    '192.168.90.2',
    '::1',
  ])
    assert.ok(!lanAddress(ip, mock));
  assert.equal(lanAddress('192.168.42.20', mock), '192.168.42.10');
  assert.equal(
    lanAddress('172.20.10.1', {
      wifi: [
        {
          family: 'IPv4',
          internal: false,
          address: '172.20.10.2',
          netmask: '255.255.255.240',
          cidr: '172.20.10.2/28',
        },
      ],
    }),
    '172.20.10.2',
  );
  console.log('OK: LAN, punto de acceso simulado y rechazo de direcciones inválidas.');
  assert.equal(rangeOf('bytes=9-8', 19), null);
  assert.deepEqual(rangeOf('bytes=-20', 9), { start: 0, end: 8 });
  const files = [],
    dataList = [];
  for (const [name, data] of [
    ['Prueba número 1 & 50% (🤖) [a].png', fs.readFileSync(path.join(__dirname, 'prueba.png'))],
    ['Música de prueba #1.bin', randomBytes(6 * 1024 * 1024 + 97)],
    ['Vacío', Buffer.alloc(0)],
    ['a.html', Buffer.from('<html><script>alert(0)</script>')],
  ]) {
    const file = path.join(root, name);
    fs.writeFileSync(file, data);
    files.push(file);
    dataList.push(data);
    await transfer([file], async (link, log) => {
      const down = link + 'archivo/0';
      assert.equal((await request(new URL('/', link))).status, 404);
      assert.equal((await request(link + 'secret')).status, 404);
      assert.equal((await request(link, { method: 'POST' })).status, 404);
      assert.equal((await request(link, { headers: { Host: 'wrong.invalid' } })).status, 404);
      const landing = await request(link);
      assert.equal(landing.status, 200);
      assert.equal(landing.headers['cache-control'], 'private, no-store');
      assert.ok(!landing.body.toString().includes(root));
      assert.equal((await request(down, { method: 'HEAD' })).body.length, 0);
      const full = await request(down);
      assert.equal(full.status, 200);
      assert.ok(full.body.equals(data));
      assert.equal(full.headers['content-type'], 'application/octet-stream');
      assert.equal(
        decodeURIComponent(full.headers['content-disposition'].split("UTF-8''")[1]),
        name,
      );
      const photo = await request(link + 'foto/0');
      if (name.endsWith('png')) {
        assert.equal(photo.headers['content-type'], 'image/png');
        assert.ok(photo.body.equals(data));
        assert.ok(landing.body.toString().includes('src="./foto/0"'));
        assert.ok(log[0].qr.every((row) => row.length === log[0].qr.length && /^[01]+$/.test(row)));
      } else assert.equal(photo.status, 404);
      const part = await request(down, { headers: { Range: 'bytes=1-6' } });
      assert.equal(part.status, data.length ? 206 : 416);
      if (data.length) assert.ok(part.body.equals(data.subarray(1, 7)));
      assert.equal((await request(down, { headers: { Range: 'bytes=99999999999-' } })).status, 416);
    });
  }
  console.log('OK: archivos individuales, vacíos, Unicode, HEAD, Range y previsualizaciones.');
  await transfer([...files, files[0]], async (link, log) => {
    const html = (await request(link)).body.toString();
    assert.ok(html.includes('5 archivos') && html.includes('lote.zip'));
    assert.equal((await request(link + 'archivo/5')).status, 404);
    assert.equal((await request(link + 'recibir', { method: 'PUT' })).status, 404);
    assert.equal((await request(link + 'lote.zip', { method: 'HEAD' })).status, 200);
    const zip = await request(link + 'lote.zip');
    assert.equal(zip.status, 200);
    assert.equal(zip.body.length, +zip.headers['content-length']);
    fs.writeFileSync(path.join(root, 'lote.zip'), zip.body);
    assert.ok((await request(link + 'archivo/1')).body.equals(dataList[1]));
    fs.appendFileSync(files[2], 'cambio');
    assert.equal((await request(link + 'lote.zip')).status, 409);
    assert.equal((await request(link + 'archivo/2')).status, 409);
    fs.writeFileSync(files[2], dataList[2]);
    console.log('OK: ZIP, tamaño, descarga individual, cambios y separación de funciones.');
  });
  await transfer([], async (link, log) => {
    const put = (name, bytes, extra = {}) =>
      request(
        link + 'recibir',
        {
          method: 'PUT',
          headers: {
            Origin: new URL(link).origin,
            'Content-Type': 'application/octet-stream',
            'X-File-Name': encodeURIComponent(name),
            'X-File-Size': String(bytes.length),
            'Content-Length': bytes.length,
            ...extra,
          },
        },
        bytes,
      );
    const html = (await request(link)).body.toString();
    assert.ok(html.includes('multiple') && html.includes('XMLHttpRequest'));
    assert.equal((await request(link + 'archivo/0')).status, 404);
    assert.equal(
      (await put('bad.bin', dataList[0], { Origin: 'http://other.invalid' })).status,
      404,
    );
    assert.equal((await put('bad.bin', dataList[0], { 'X-File-Size': '8' })).status, 400);
    for (const [i, file] of files.entries()) {
      const res = await put(path.basename(file), dataList[i]);
      assert.equal(res.status, 201);
    }
    const dir = log.find((x) => x.kind === 'saved').folder;
    for (const [i, file] of files.entries())
      assert.ok(fs.readFileSync(path.join(dir, path.basename(file))).equals(dataList[i]));
    assert.equal((await put('Vacío', dataList[0])).status, 201);
    assert.equal(fs.statSync(path.join(dir, 'Vacío')).size, 0);
    assert.ok(fs.readFileSync(path.join(dir, 'Vacío (2)')).equals(dataList[0]));
    assert.equal((await put('../prueba.txt', dataList[0])).status, 201);
    assert.ok(!fs.existsSync(path.join(dir, '..', 'prueba.txt')));
    assert.ok(!fs.readdirSync(dir).some((n) => n.endsWith('.part')));
    assert.equal(safeName('NUL.txt'), '_NUL.txt');
    assert.equal(safeName('archivo.cmd'), 'archivo.cmd.recibido');
    assert.equal(safeName('a.txt:correo'), 'a.txt_correo');
    assert.equal(maxBytes, 20 * 1024 ** 3);
    if (process.platform === 'win32')
      assert.ok(
        fs.readFileSync(path.join(dir, 'Vacío:Zone.Identifier'), 'utf8').includes('ZoneId=3'),
      );
    console.log(
      'OK: carga por lotes, bytes idénticos, origen, nombres repetidos, rutas y marca de Windows.',
    );
  });
  await transfer(
    [],
    async (link) => assert.rejects(request(link), (e) => e.code === 'ECONNRESET'),
    '127.0.0.2',
  );
  await transfer(
    [],
    async (link, log, tr) => {
      await delay(450);
      assert.ok(log.some((m) => m.kind === 'expired'));
      assert.equal(tr.server.listening, false);
      await assert.rejects(request(link));
    },
    '127.0.0.1',
    200,
  );
  console.log('OK: IP ajena rechazada y caducidad. Pruebas en', root);
}
test().catch((e) => {
  console.error(e);
  process.exit(1);
});
