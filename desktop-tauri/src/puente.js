// Puente con el sistema: la misma interfaz que desktop/preload.js (Electron), sobre las órdenes de Tauri.
// Los datos (`__DATOS__`) llegan ya descifrados y cargados: la interfaz los lee de forma síncrona, como en Electron.
(function () {
  var store = __DATOS__;
  var inv = function (cmd, args) {
    return window.__TAURI_INTERNALS__.invoke(cmd, args);
  };
  window.pyrohornsDesktop = {
    storeGet: function (key) {
      return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null;
    },
    storeSet: function (key, value) {
      store[key] = value;
      inv('store_set', { key: key, value: value });
    },
    models: function () { return inv('models'); },
    chooseFolder: function () { return inv('choose_folder'); },
    start: function (file) { return inv('engine_start', { file: file }); },
    stop: function () { return inv('engine_stop'); },
    status: function () { return inv('engine_status'); },
    download: function (url, file, sha256) { return inv('download', { url: url, file: file, sha256: sha256 }); },

    // ---- Archivos (reemplazo de expo-file-system; ver src/desktop/fs y desktop-tauri/src/archivos.rs) ----
    paths: __RUTAS__,
    // Síncrono: la API de File y Directory lo es. Va por un protocolo propio (pyrofs) con XHR síncrono.
    fsSync: function (op, args) {
      var x = new XMLHttpRequest();
      x.open('POST', /Windows/i.test(navigator.userAgent) ? 'http://pyrofs.localhost/' : 'pyrofs://localhost/', false);
      x.setRequestHeader('Content-Type', 'text/plain');
      x.send(JSON.stringify({ op: op, args: args }));
      var r = JSON.parse(x.responseText);
      if (!r.ok) throw new Error(r.e);
      return r.v;
    },
    fsAsync: function (op, args) {
      return inv('fs_call', { op: op, args: args }).catch(function (e) { throw new Error(String(e)); });
    },
    fsDownload: function (url, dest, uuid, idempotent) {
      return inv('fs_download', { url: url, dest: dest, uuid: uuid, idempotent: !!idempotent }).catch(function (e) { throw new Error(String(e)); });
    },
    fsCancel: function (uuid) { return inv('fs_cancel', { uuid: uuid }); },
    pickFolder: function (initial) { return inv('pick_folder', { initial: initial || null }); },
    pickFile: function (multiple) { return inv('pick_file', { multiple: !!multiple }); },
    openPath: function (path) { return inv('open_path', { path: path }); },
    revealPath: function (path) { return inv('reveal_path', { path: path }); },
    // Nivel del micrófono mientras se dicta ({ level: 0..1, ended }).
    onVoiceLevel: function (cb) {
      var handler = window.__TAURI_INTERNALS__.transformCallback(function (e) { cb(e.payload); });
      inv('plugin:event|listen', { event: 'pyro-voice-level', target: { kind: 'Any' }, handler: handler });
      return function () {};
    },
    // Eventos del núcleo por nombre (procesos: «pyro-agent» y «pyro-pty»); devuelve la función que deja de escuchar.
    onEvent: function (name, cb) {
      var handler = window.__TAURI_INTERNALS__.transformCallback(function (e) { cb(e.payload); });
      var id = inv('plugin:event|listen', { event: name, target: { kind: 'Any' }, handler: handler });
      return function () { Promise.resolve(id).then(function (eventId) { return inv('plugin:event|unlisten', { event: name, eventId: eventId }); }).catch(function () {}); };
    },
    onDownload: function (cb) {
      var handler = window.__TAURI_INTERNALS__.transformCallback(function (e) { cb(e.payload); });
      inv('plugin:event|listen', { event: 'pyro-download', target: { kind: 'Any' }, handler: handler });
      return function () {};
    },
  };

  // Lo que el navegador dibuja por su cuenta y desentona con la app.
  var look =
    '::-webkit-scrollbar { width: 8px; height: 8px; }' +
    '::-webkit-scrollbar-track, ::-webkit-scrollbar-corner { background: transparent; }' +
    '::-webkit-scrollbar-thumb { background: rgba(140, 140, 150, 0.35); border-radius: 8px; }' +
    'textarea { resize: none !important; }';
  document.addEventListener('DOMContentLoaded', function () {
    var style = document.createElement('style');
    style.textContent = look;
    document.head.appendChild(style);
  });

  // Los enlaces de afuera se abren en el navegador del sistema, no dentro de la app.
  var external = /^(https?|tel|mailto):/i;
  window.open = function (url) {
    if (url && external.test(String(url))) inv('open_external', { url: String(url) });
    return null;
  };
  document.addEventListener(
    'click',
    function (event) {
      var a = event.target && event.target.closest ? event.target.closest('a[href]') : null;
      var href = a ? a.getAttribute('href') || '' : '';
      if (external.test(href)) {
        event.preventDefault();
        inv('open_external', { url: href });
      }
    },
    true,
  );
})();
