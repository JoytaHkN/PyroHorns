// P53: vías de búsqueda con la respuesta hecha.
import { AnswerError, askGemini, cleanGoogle, googleUrl, parseGemini } from '@/lib/search/engines';
import { check, done } from './helpers';

const fails = (fn: () => unknown) => {
  try {
    fn();
    return null;
  } catch (e) {
    return e as Error;
  }
};

(async () => {
  check(googleUrl(' qué es Linux ') === 'https://www.google.com/search?udm=50&hl=es&q=qu%C3%A9%20es%20Linux', 'solo sale la pregunta');
  const page = ['Modo IA', 'Todo', 'Imágenes', '¿Quién ganó?', 'La Universidad de Chile ganó 5 a 1 a Deportes Concepción en la fecha 29 de la Liga de Primera.', 'Las respuestas de la IA pueden contener errores', 'Privacidad'].join('\n');
  check(cleanGoogle('https://www.google.com/search?q=x', page, '¿Quién ganó?').startsWith('La Universidad de Chile ganó 5 a 1'), 'quita rótulos, pregunta y pie');
  check(cleanGoogle('https://www.google.com/search?q=x', page, 'x').includes('Liga de Primera'), 'conserva la respuesta');
  check(fails(() => cleanGoogle('https://www.google.com/sorry/index', 'x', 'q'))?.message.includes('robot') === true, 'verificación: se avisa y no se esquiva');
  check(fails(() => cleanGoogle('https://consent.google.com/x', 'x', 'q'))?.message.includes('cookies') === true, 'consentimiento');
  check(fails(() => cleanGoogle('https://www.google.com/search', 'Modo IA\nTodo', 'q')) instanceof AnswerError, 'sin respuesta');

  const data = { candidates: [{ content: { parts: [{ text: 'pensando', thought: true }, { text: 'Ganó la U.' }] }, groundingMetadata: { groundingChunks: [{ web: { uri: 'https://a.example', title: 'a.example' } }, { web: { uri: 'ftp://x' } }] } }] };
  const parsed = parseGemini(data);
  check(parsed.text === 'Ganó la U.' && parsed.sources.length === 1, 'texto y fuentes de Gemini');

  let sent: { url: string; key: string | undefined; body: string } | null = null;
  await askGemini('pregunta secreta', 'CLAVE', 'gemini-2.5-flash-lite', async (url, init) => {
    sent = { url, key: init.headers['x-goog-api-key'], body: init.body };
    return { ok: true, status: 200, json: async () => data };
  }, new Date(2026, 10, 30));
  const s = sent as unknown as { url: string; key: string; body: string };
  check(s.key === 'CLAVE' && !s.url.includes('CLAVE') && s.url.endsWith('gemini-2.5-flash-lite:generateContent') && s.body.includes('google_search'), 'la clave va en la cabecera, con búsqueda de Google');
  const error = await askGemini('pregunta secreta', 'k', 'm', async () => ({ ok: false, status: 429, json: async () => ({}) }), new Date()).catch((e: Error) => e);
  check(error instanceof AnswerError && error.message.includes('429') && !error.message.includes('secreta'), 'S9: el error no incluye la pregunta');
  done();
})();
