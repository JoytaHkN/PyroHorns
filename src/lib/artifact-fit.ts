/**
 * Acomoda al teléfono una página escrita por un modelo. Los modelos pequeños centran contenido más grande que la pantalla (lo que
 * sobra queda cortado y no se puede alcanzar) e inventan direcciones de imágenes. Solo toca lo que se sale; el código guardado no
 * cambia. Puro: devuelve la página con el arreglo dentro.
 */
export const FIT_SCRIPT = `(function () {
  function placeholder(img) {
    if (!img.parentNode) return;
    var box = document.createElement('div');
    box.textContent = '🖼️ ' + (img.alt || 'Imagen') + ' (no existe esa imagen)';
    box.style.cssText = 'padding:14px;margin:8px 0;border:1px dashed currentColor;border-radius:12px;text-align:center;opacity:.65';
    img.parentNode.replaceChild(box, img);
  }
  function images() {
    Array.prototype.slice.call(document.images).forEach(function (img) {
      if (!img.getAttribute('src')) return;
      if (img.complete && img.naturalWidth === 0) placeholder(img);
      else img.addEventListener('error', function () { placeholder(img); }, { once: true });
    });
  }
  function fit() {
    var width = document.documentElement.clientWidth;
    var all = Array.prototype.slice.call(document.body.getElementsByTagName('*'));
    all.forEach(function (el) {
      var style = getComputedStyle(el);
      var flex = style.display.indexOf('flex') >= 0;
      var grid = style.display.indexOf('grid') >= 0;
      var box = el.getBoundingClientRect();
      if (box.width > width + 1) { el.style.maxWidth = '100%'; el.style.boxSizing = 'border-box'; }
      if (!flex && !grid) return;
      var cut = Array.prototype.some.call(el.children, function (child) {
        var c = child.getBoundingClientRect();
        return c.width > 0 && (c.left < -1 || c.right > width + 1 || c.top < box.top - 1);
      });
      if (!cut) return;
      if (grid) { el.style.gridTemplateColumns = 'minmax(0, 1fr)'; return; }
      // De arriba abajo y sin altura fija: así nada queda por encima o a la izquierda de donde se puede llegar.
      el.style.justifyContent = 'flex-start';
      if (style.flexDirection.indexOf('column') === 0) { el.style.height = 'auto'; el.style.alignItems = 'stretch'; }
      else el.style.flexWrap = 'wrap';
      Array.prototype.forEach.call(el.children, function (child) { child.style.minWidth = '0'; child.style.maxWidth = '100%'; });
    });
  }
  function run() { images(); fit(); }
  if (document.readyState === 'complete') run();
  else window.addEventListener('load', run);
  window.addEventListener('resize', fit);
})();`;

export function fitPage(html: string): string {
  const viewport = /<meta[^>]+viewport/i.test(html) ? '' : '<meta name="viewport" content="width=device-width, initial-scale=1">';
  const head = `${viewport}<style>img,svg,video,canvas{max-width:100%;height:auto}pre{white-space:pre-wrap}</style>`;
  const at = html.search(/<\/head>/i);
  const page = at >= 0 ? `${html.slice(0, at)}${head}${html.slice(at)}` : `${head}${html}`;
  return `${page}<script>${FIT_SCRIPT}</script>`;
}

/**
 * P068: una página interactiva (simulador 3D, figura animada, diagrama explorable de las habilidades de animación) no se «acomoda»:
 * `fitPage` le pondría `height:auto` a su lienzo y movería sus paneles. Se reconoce por el lienzo o WebGL, o por su tamaño (las
 * maquetas pesan pocos KB; estas páginas traen su motor dentro).
 */
export const paginaInteractiva = (html: string): boolean => html.length > 200_000 || /<canvas\b|webgl|WebGLRenderer|THREE\./i.test(html);

/** La página como en un computador (ancho fijo), para verla entera en el teléfono y acercar con dos dedos. */
export function vistaEscritorio(html: string, ancho = 1280): string {
  const meta = `<meta name="viewport" content="width=${ancho}, user-scalable=yes">`;
  const sin = html.replace(/<meta[^>]+name=["']?viewport["']?[^>]*>/gi, '');
  const at = sin.search(/<head[^>]*>/i);
  if (at < 0) return `${meta}${sin}`;
  const fin = sin.indexOf('>', at) + 1;
  return `${sin.slice(0, fin)}${meta}${sin.slice(fin)}`;
}
