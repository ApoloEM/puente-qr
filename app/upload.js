'use strict';
(() => {
  const id = (s) => document.getElementById(s),
    picker = id('files'),
    choose = id('choose'),
    start = id('start'),
    status = id('status'),
    list = id('list'),
    summary = id('selection'),
    bar = document.querySelector('progress');
  let queue = [],
    busy = false;
  const size = (n) =>
    n < 1024
      ? n + ' B'
      : n < 1048576
        ? (n / 1024).toFixed(1) + ' KiB'
        : (n / 1048576).toFixed(1) + ' MiB';
  function draw() {
    list.replaceChildren();
    const pending = queue.filter((x) => !x.done);
    summary.textContent = pending.length
      ? pending.length + ' pendientes · ' + size(pending.reduce((s, x) => s + x.file.size, 0))
      : '';
    id('gallery').classList.toggle('secondary', !!pending.length);
    id('gallery').disabled = choose.disabled = start.disabled = busy;
    start.hidden = !pending.length;
    start.textContent = busy ? 'Enviando…' : 'Enviar a la PC';
    queue.forEach((x) => {
      const row = document.createElement('article'),
        left = document.createElement('div'),
        label = document.createElement('b'),
        bytes = document.createElement('small'),
        act = document.createElement(x.done ? 'span' : 'button');
      label.textContent = x.file.name;
      bytes.textContent = size(x.file.size);
      act.textContent = x.done ? 'Recibido' : 'Quitar';
      if (!x.done) {
        act.disabled = busy;
        act.onclick = () => {
          queue = queue.filter((i) => i !== x);
          draw();
        };
      }
      left.append(label, bytes);
      row.append(left, act);
      list.append(row);
    });
  }
  choose.onclick = () => {
    if (!busy) picker.click();
  };
  id('gallery').onclick = () => {
    if (!busy) id('photos').click();
  };
  id('photos').onchange = picker.onchange = (event) => {
    const input = event.target;
    const files = Array.from(input.files);
    input.value = '';
    if (busy) return;
    if (!files.length) return;
    if (queue.length + files.length > 200) {
      status.textContent =
        'Máximo 200 archivos por sesión. Elige menos archivos o abre un QR nuevo.';
      return;
    }
    if (
      queue.reduce((sum, x) => sum + x.file.size, 0) + files.reduce((sum, f) => sum + f.size, 0) >
      20 * 1024 ** 3
    ) {
      status.textContent = 'El lote supera 20 GiB. Divide la selección en varios envíos.';
      return;
    }
    queue.push(...files.map((file) => ({ file, done: false })));
    bar.hidden = true;
    status.textContent = '';
    draw();
  };
  function send(file, onProgress) {
    return new Promise((resolve, reject) => {
      const req = new XMLHttpRequest();
      req.open('PUT', './recibir');
      req.setRequestHeader('Content-Type', 'application/octet-stream');
      req.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
      req.setRequestHeader('X-File-Size', String(file.size));
      req.upload.onprogress = (e) => onProgress(e.loaded);
      req.onload = () => {
        if (req.status === 201) return resolve();
        reject(
          new Error(
            {
              413: 'Llegaste al límite del lote. Crea otro QR.',
              507: 'Falta espacio en la PC.',
              409: 'Ya hay una carga en curso.',
              404: 'Revisa la vigencia del QR.',
            }[req.status] || 'La PC no pudo guardar el archivo.',
          ),
        );
      };
      req.onerror = req.onabort = () =>
        reject(new Error('Se perdió la conexión. Revisa la red y el tiempo del QR.'));
      req.send(file);
    });
  }
  start.onclick = async () => {
    if (busy) return;
    const pending = queue.filter((x) => !x.done);
    busy = true;
    draw();
    bar.hidden = false;
    bar.value = 0;
    const total = pending.reduce((n, x) => n + x.file.size, 0);
    let bytes = 0,
      i = 0;
    try {
      for (const item of pending) {
        i++;
        const progress = (n) => {
          bar.value = total ? Math.min(99, ((bytes + n) * 100) / total) : 0;
          status.textContent =
            'Archivo ' +
            i +
            ' de ' +
            pending.length +
            ' · ' +
            Math.floor(bar.value) +
            ' % · ' +
            item.file.name;
        };
        progress(0);
        await send(item.file, progress);
        bytes += item.file.size;
        item.done = true;
      }
      bar.value = 100;
      status.textContent =
        pending.length === 1
          ? 'La PC recibió el archivo.'
          : 'La PC recibió los ' + pending.length + ' archivos.';
    } catch (err) {
      status.textContent = err.message + ' Los archivos recibidos se conservaron.';
    } finally {
      busy = false;
      draw();
    }
  };
})();
