import { CAPTURE_JS, GALLERY_DL_VERSION, browserNavAllowed, cookieAllowed, galleryRunScript, parseCapture, extensionFor, extractImageUrls, fileNameFor, largestFromSrcset, normalizePageUrl, rememberSaved, resolveUrl, savedSummary, urlHash } from '../src/lib/imagenes-web';
import { check, done } from './helpers';

const page = 'https://ej.com/galeria/index.html';
const html = `
<head><meta property="og:image" content="/og.jpg"><link rel="image_src" href="cover.png"></head>
<img src="a.jpg"><img src='/b.png' alt=x><img data-src="lazy.webp" src="data:image/gif;base64,AAA">
<img srcset="small.jpg 320w, big.jpg 1200w, mid.jpg 640w">
<picture><source srcset="p1.avif 1x, p2.avif 2x"></picture>
<a href="full/foto.JPG?x=1">ver</a><a href="/otra.html">no</a>
<div style="background-image:url('/bg.png')"></div><img src="a.jpg">`;
const urls = extractImageUrls(html, page);
check(urls.includes('https://ej.com/og.jpg'), 'og');
check(urls.includes('https://ej.com/galeria/a.jpg') && urls.includes('https://ej.com/b.png'), 'relativa');
check(urls.includes('https://ej.com/galeria/lazy.webp') && !urls.some((u) => u.startsWith('data:')), 'lazy y data: fuera');
check(urls.includes('https://ej.com/galeria/big.jpg') && !urls.includes('https://ej.com/galeria/small.jpg'), 'srcset grande');
check(urls.includes('https://ej.com/galeria/p2.avif'), 'source 2x');
check(urls.includes('https://ej.com/galeria/full/foto.JPG?x=1') && !urls.some((u) => u.endsWith('otra.html')), 'enlace a imagen');
check(urls.includes('https://ej.com/bg.png'), 'fondo css');
check(urls.filter((u) => u.endsWith('/a.jpg')).length === 1, 'sin repetidas');
check(extractImageUrls('<base href="https://cdn.x.org/z/"><img src="q.png">', page)[0] === 'https://cdn.x.org/z/q.png', 'base href');
check(resolveUrl('javascript:x', page) === null && resolveUrl('', page) === null, 'resolve rechaza');
check(largestFromSrcset('a.jpg, b.jpg 2x') === 'b.jpg', 'srcset');
check(extensionFor('image/png; x=1', 'https://a/b') === 'png', 'ext tipo');
check(extensionFor(null, 'https://a/b.webp?z') === 'webp' && extensionFor(null, 'https://a/b') === 'jpg' && extensionFor('text/html', 'https://a/b.jpeg') === 'jpg', 'ext url');
check(fileNameFor('https://ej.com/a/Mi%20foto.png', 'png', 'www.ej.com') === `ej_com-${urlHash('https://ej.com/a/Mi%20foto.png')}-Mi_foto.png`, 'nombre');
check(fileNameFor('https://ej.com/', 'jpg', 'ej.com') === `ej_com-${urlHash('https://ej.com/')}.jpg`, 'nombre sin ruta');
// D1: dos descargas del mismo sitio con imágenes distintas nunca repiten nombre (antes «sitio-001» se repetía y la galería devolvía la vieja).
{
  const first = ['https://ej.com/a/foto.jpg', 'https://ej.com/b/foto.jpg', 'https://ej.com/foto.jpg?v=2'];
  const second = ['https://ej.com/c/foto.jpg', 'https://ej.com/foto.jpg?v=3', 'https://cdn.ej.com/a/foto.jpg'];
  const names = [...first, ...second].map((u) => fileNameFor(u, 'jpg', 'ej.com'));
  check(new Set(names).size === names.length, 'nombres únicos entre descargas del mismo sitio');
  const many = Array.from({ length: 500 }, (_, i) => fileNameFor(`https://ej.com/img/${i}.jpg?w=${i % 7}`, 'jpg', 'ej.com'));
  check(new Set(many).size === 500, '500 direcciones, 500 nombres');
  check(fileNameFor(first[0]!, 'jpg', 'ej.com') === fileNameFor(first[0]!, 'jpg', 'ej.com'), 'la misma dirección da el mismo nombre (no se duplica)');
  check(urlHash('a') !== urlHash('b') && /^[0-9a-f]{8}$/.test(urlHash('x')), 'huella de 8 cifras hex');
  check(JSON.stringify(rememberSaved(['a', 'b'], ['b', 'c'])) === JSON.stringify(['a', 'b', 'c']) && rememberSaved(['a', 'b', 'c'], ['d'], 2).join() === 'c,d', 'recordar guardadas con tope');
  check(savedSummary({ done: 5, total: 6, added: 3, existing: 1, failed: 1 }) === '5 de 6 · 3 nuevas · 1 ya estaban · 1 fallaron', 'contador separa nuevas y existentes');
}
// D2: la cookie solo al mismo sitio.
check(cookieAllowed('https://ej.com/a.jpg', 'https://ej.com/g') && cookieAllowed('https://img.ej.com/a.jpg', 'https://ej.com/g'), 'cookie: mismo sitio y subdominio');
check(cookieAllowed('https://ej.com/a.jpg', 'https://www.ej.com/g') && cookieAllowed('https://cdn.ej.com/a.jpg', 'https://www.ej.com/g'), 'cookie: www y su dominio');
check(!cookieAllowed('https://tracker.com/a.jpg', 'https://ej.com/g') && !cookieAllowed('https://ej.com.evil.net/a.jpg', 'https://ej.com/g') && !cookieAllowed('https://notej.com/a.jpg', 'https://ej.com/g'), 'cookie: nunca a terceros');
check(!cookieAllowed('http://ej.com/a.jpg', 'https://ej.com/g') && cookieAllowed('http://ej.com/a.jpg', 'http://ej.com/g'), 'cookie: no por http si la página era https');
check(!cookieAllowed('https://io/a.jpg', 'https://www.io/g'), 'www con solo dos etiquetas no se recorta');
check(!cookieAllowed('nada', 'https://ej.com'), 'cookie: dirección inválida');
// D4: el navegador de captura solo https (http si la página abierta ya era http).
check(browserNavAllowed('https://x.com/a', 'https://ej.com') && !browserNavAllowed('http://x.com/a', 'https://ej.com') && browserNavAllowed('http://x.com/a', 'http://ej.com'), 'navegador: https y http solo si se pidió');
check(!browserNavAllowed('intent://scan#Intent;end', 'https://ej.com') && !browserNavAllowed('file:///sdcard/x', 'http://ej.com') && !browserNavAllowed('javascript:alert(1)', 'https://ej.com'), 'navegador: sin otros esquemas');
check(normalizePageUrl('ejemplo.com/x') === 'https://ejemplo.com/x' && normalizePageUrl('a b') === null && normalizePageUrl('ftp://x.com') === null && normalizePageUrl('localhost') === null, 'normaliza');
const g = galleryRunScript("https://x.com/a'b", '/sdcard/Pictures/PyroHorns/Descargas');
check(g.includes(`gallery-dl==${GALLERY_DL_VERSION}`) && g.includes("'https://x.com/a'\\''b'"), 'gallery-dl: versión fijada y dirección escapada');
check(galleryRunScript('https://x.com', '$HOME/descargas-web').includes('"$HOME/descargas-web"'), 'gallery-dl: $HOME se expande');
const cap = parseCapture(JSON.stringify({ type: 'imgs', urls: ['/a.jpg', 'a.jpg', 'data:x', 'https://c.com/z.png'], page: 'https://ej.com/p/', cookie: 'k=1' }));
check(cap?.type === 'imgs' && cap.urls.length === 3 && cap.cookie === 'k=1', 'captura: absolutas, sin repetidas ni data:');
check(parseCapture('basura') === null && parseCapture('{"type":"x"}') === null, 'captura: ignora mensajes ajenos');
check(CAPTURE_JS.includes('scrollTo') && CAPTURE_JS.includes('ReactNativeWebView'), 'captura: recorre y avisa');
done();
