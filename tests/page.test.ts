// P97: leer la página del primer resultado solo si se pide.
import { fetchPage, pageText, wantsPage } from '@/lib/search/page';
import { check, done } from './helpers';

check(wantsPage('léeme la página de la noticia') && wantsPage('explícame en detalle qué pasó') && wantsPage('abre el artículo'), 'se pide leer la página');
check(!wantsPage('qué es Linux') && !wantsPage('resultado del partido de ayer'), 'sin pedirlo, no');
const html = '<html><head><style>x{}</style><script>alert(1)</script></head><body><nav>menú</nav><h1>Título</h1><p>Hola &amp; adiós</p></body></html>';
check(pageText(html) === 'Título\nHola & adiós', 'quita scripts, estilos, menú y etiquetas');
check(pageText('a'.repeat(5000)).length === 3001, 'recorta a 3000 letras');
const ok = async () => new Response(`<p>${'texto '.repeat(60)}</p>`, { headers: { 'content-type': 'text/html' } });
const pdf = async () => new Response('%PDF', { headers: { 'content-type': 'application/pdf' } });
void (async () => {
  check((await fetchPage('https://x.example', undefined, ok as typeof fetch))?.startsWith('texto') === true, 'descarga y limpia la página');
  check((await fetchPage('https://x.example', undefined, pdf as typeof fetch)) === null && (await fetchPage('file:///etc', undefined, ok as typeof fetch)) === null, 'solo HTML por http(s)');
  done();
})();
