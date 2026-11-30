/**
 * Con qué se busca en internet (P53, decidido el 2026-11-30: A, B y C para compararlos). DuckDuckGo da resultados que resume
 * el modelo del teléfono; los demás dan la respuesta ya redactada por Google. Lógica sin el móvil.
 */
export type SearchEngine = 'auto' | 'exa' | 'ddg' | 'gemini' | 'google-app' | 'google-browser';

/** Vías que dan resultados y los resume el modelo del teléfono. */
export const givesResults = (e: SearchEngine) => e === 'exa' || e === 'ddg';

export const SEARCH_ENGINES: readonly { id: SearchEngine; name: string; detail: string }[] = [
  { id: 'auto', name: 'Automática', detail: 'Si hay clave de Google, Gemini; si no (o si falla), Exa, y si falla, DuckDuckGo y Wikipedia, resumidos por tu modelo.' },
  { id: 'exa', name: 'Exa + modelo del teléfono', detail: 'Sin cuenta ni clave, rápido. La búsqueda va a la empresa Exa; su límite gratuito no está publicado.' },
  { id: 'ddg', name: 'DuckDuckGo + modelo del teléfono', detail: 'Sin cuenta ni clave. Del teléfono solo sale la búsqueda; la resume tu modelo.' },
  { id: 'gemini', name: 'Gemini con búsqueda de Google (B)', detail: 'Vía oficial, con tu clave de Google AI Studio. Respuesta y fuentes dentro de la app. La pregunta va a Google, que en el nivel gratuito puede usarla para mejorar sus productos.' },
  { id: 'google-app', name: 'Google dentro de la app (C, experimental)', detail: 'Un navegador oculto abre la búsqueda con IA y copia el texto. Va contra las condiciones de Google, puede fallar o pedir verificación, y se rompe si Google cambia la página.' },
  { id: 'google-browser', name: 'Preguntar en Google (A)', detail: 'Abre tu navegador con la pregunta. La respuesta se ve allí; la app no la lee.' },
];

export const engineName = (id: string) => SEARCH_ENGINES.find((e) => e.id === id)?.name ?? 'Automática';

/** El único nivel gratuito con búsqueda de Google es el de los modelos 2.5 (página de precios, 2026-11-30). */
export const GEMINI_DEFAULT_MODEL = 'gemini-2.5-flash-lite';

/** Búsqueda con IA de Google: solo la pregunta, sin identificadores de sesión. */
export const googleUrl = (question: string) => `https://www.google.com/search?udm=50&hl=es&q=${encodeURIComponent(question.trim().slice(0, 500))}`;

export interface WebAnswer {
  text: string;
  sources: { title: string; url: string }[];
}

/** Error con un mensaje para mostrar tal cual; nunca incluye la pregunta (S9). */
export class AnswerError extends Error {
  override name = 'SearchError';
}

type Post = (url: string, init: { method: 'POST'; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

interface GeminiReply {
  candidates?: {
    content?: { parts?: { text?: string; thought?: boolean }[] };
    groundingMetadata?: { groundingChunks?: { web?: { uri?: string; title?: string } }[] };
  }[];
}

export function parseGemini(data: unknown): WebAnswer {
  const candidate = (data as GeminiReply)?.candidates?.[0];
  const text = (candidate?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('').trim();
  const sources = (candidate?.groundingMetadata?.groundingChunks ?? [])
    .map((c) => ({ title: c.web?.title ?? '', url: c.web?.uri ?? '' }))
    .filter((s) => /^https?:\/\//i.test(s.url))
    .slice(0, 5);
  if (!text) throw new AnswerError('Gemini no devolvió respuesta.');
  return { text, sources };
}

export async function askGemini(question: string, key: string, model: string, post: Post, today: Date, signal?: AbortSignal): Promise<WebAnswer> {
  const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  let res: Awaited<ReturnType<Post>>;
  try {
    res = await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.trim())}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: `Busca en Google y responde en español en 2 a 4 frases claras, empezando por el dato pedido. Si no está confirmado, dilo. Hoy es ${date}.` }] },
        contents: [{ role: 'user', parts: [{ text: question }] }],
        tools: [{ google_search: {} }],
      }),
      ...(signal ? { signal } : {}),
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new AnswerError('No se pudo conectar con Gemini. Revisa la conexión.');
  }
  if (!res.ok) {
    // El motivo que da Google (p. ej. «API key not valid»), sin la pregunta ni la clave.
    const reason = await res
      .json()
      .then((d) => String((d as { error?: { message?: string } })?.error?.message ?? ''))
      .catch(() => '');
    const why = reason ? ` Google dice: «${reason.split(question).join('…').split(key).join('…').slice(0, 160)}»` : '';
    if (res.status === 400 || res.status === 401) throw new AnswerError(`Gemini rechazó la clave o la petición (error ${res.status}). Revisa la clave en Agente en la nube → Google.${why}`);
    if (res.status === 403 || res.status === 404) throw new AnswerError(`Tu clave no puede usar ese modelo (error ${res.status}). Los 2.5, con búsqueda gratis, solo sirven a quien ya los usaba; con facturación activada, escribe otro en Búsqueda en internet.${why}`);
    if (res.status === 429) throw new AnswerError('Se agotó el cupo de Gemini por ahora (error 429).');
    throw new AnswerError(`Gemini respondió con el error ${res.status}.${why}`);
  }
  return parseGemini(await res.json());
}

/** Rótulos de la página de Google que no son respuesta. */
const CHROME = /^(modo ia|todo|im[aá]genes|v[ií]deos?|noticias|shopping|maps|libros|m[aá]s|iniciar sesi[oó]n|filtros|herramientas|accesibilidad|ir al contenido.*|saltar al contenido.*|enlaces de accesibilidad|haz una pregunta|pregunta lo que quieras|compartir|copiar|enviar comentarios|búsqueda de google|google)$/i;
const FOOTER = /(las respuestas de (la )?ia pueden contener errores|la ia puede cometer errores|ai responses may include mistakes|pol[ií]tica de privacidad)/i;

/** Texto visible de la página → la respuesta, o un error que explica por qué no la hay. */
export function cleanGoogle(url: string, page: string, question: string): string {
  if (/\/sorry\//.test(url) || /tr[aá]fico inusual|unusual traffic/i.test(page)) {
    throw new AnswerError('Google pide comprobar que no eres un robot. No se intenta esquivar: usa «Preguntar en Google».');
  }
  if (/consent\.google\./.test(url) || /antes de (ir a|continuar a) google/i.test(page)) {
    throw new AnswerError('Google pide aceptar sus cookies. Usa «Preguntar en Google».');
  }
  const out: string[] = [];
  const asked = question.trim().toLowerCase();
  for (const raw of page.split('\n')) {
    const line = raw.trim();
    if (FOOTER.test(line)) break;
    if (!line || CHROME.test(line) || line.toLowerCase() === asked || /^hola,.*|qu[eé] tienes en mente/i.test(line)) continue;
    out.push(line);
  }
  const text = out.join('\n').slice(0, 1800).trim();
  if (text.length < 60) throw new AnswerError('Google no mostró una respuesta (puede pedir iniciar sesión o no ofrecer el modo IA). Usa «Preguntar en Google».');
  return text;
}
