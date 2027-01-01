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
