import { extensionFor, extractImageUrls, fileNameFor, largestFromSrcset, normalizePageUrl, resolveUrl } from '../src/lib/imagenes-web';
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
check(fileNameFor('https://ej.com/a/Mi%20foto.png', 2, 'png', 'www.ej.com') === 'ej_com-003-Mi_foto.png', 'nombre');
check(fileNameFor('https://ej.com/', 0, 'jpg', 'ej.com') === 'ej_com-001.jpg', 'nombre sin ruta');
check(normalizePageUrl('ejemplo.com/x') === 'https://ejemplo.com/x' && normalizePageUrl('a b') === null && normalizePageUrl('ftp://x.com') === null && normalizePageUrl('localhost') === null, 'normaliza');
done();
