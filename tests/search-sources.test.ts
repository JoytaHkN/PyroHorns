// P53: Exa, Wikipedia y la cadena «Automática». Respuestas inventadas.
import { parseExa, searchExa, searchResults, type Searchers } from '@/lib/search/sources';
import { SearchError } from '@/lib/web-search';
import { check, done } from './helpers';

const sse = `event: message\ndata: ${JSON.stringify({
  result: { content: [{ type: 'text', text: 'Title: Partido\nURL: https://a.example/x\nPublished: 2026-11-29T19:43:46.000Z\nAuthor: N/A\nHighlights:\n# Ganó 5-1\nGoles de [alguien]\n---\nTitle: Otro\nURL: https://b.example\nPublished: N/A\nHighlights:\nTexto' }] },
})}\n\n`;

(async () => {
  const parsed = parseExa(sse);
  check(parsed.length === 2 && parsed[0]!.title === 'Partido' && parsed[0]!.url === 'https://a.example/x', 'lee los bloques de Exa');
  check(parsed[0]!.snippet === '(2026-11-29) Ganó 5-1 Goles de alguien', 'resumen limpio y con fecha');
  check(parseExa('no es json').length === 0, 'respuesta rara');

  let sent = '';
  await searchExa('consulta secreta', undefined, async (_url, init) => {
    sent = init.body ?? '';
    return { status: 200, text: async () => sse };
  });
  check(sent.includes('web_search_exa') && sent.includes('consulta secreta'), 'la consulta va en el cuerpo');
  const limit = await searchExa('consulta secreta', undefined, async () => ({ status: 429, text: async () => '' })).catch((e: Error) => e);
  check(limit instanceof SearchError && limit.message.includes('límite') && !limit.message.includes('secreta'), 'límite, sin la consulta (S9)');


  const tried: string[] = [];
  const fail = (name: string) => async () => {
    tried.push(name);
    throw new SearchError(`${name} falló`);
  };
  const ok = (name: string) => async () => {
    tried.push(name);
    return [{ title: name, url: 'https://x.example', snippet: '' }];
  };
  const searchers = (s: Partial<Searchers>): Searchers => ({ Exa: fail('Exa'), DuckDuckGo: ok('DuckDuckGo'), ...s });
  check((await searchResults('auto', 'q', undefined, searchers({}))).via === 'DuckDuckGo' && tried.join() === 'Exa,DuckDuckGo', 'automática: sigue hasta que uno responde');
  tried.length = 0;
  check((await searchResults('auto', 'q', undefined, searchers({ Exa: ok('Exa') }))).via === 'Exa' && tried.join() === 'Exa', 'primero Exa');
  const only = await searchResults('ddg', 'q', undefined, searchers({ DuckDuckGo: fail('DuckDuckGo') })).catch((e: Error) => e.message);
  check(only === 'DuckDuckGo falló', 'con un buscador elegido no se prueba otro');
  done();
})();
