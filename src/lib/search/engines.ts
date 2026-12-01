/**
 * Con qué se busca en internet (P53, reducido el 2026-11-30 a petición del usuario). DuckDuckGo, Exa y Wikipedia dan resultados
 * que resume el modelo del teléfono; «Abrir en Google» abre el navegador con la pregunta (la app no lee la respuesta).
 */
export type SearchEngine = 'auto' | 'exa' | 'ddg' | 'google-browser';

export const SEARCH_ENGINES: readonly { id: SearchEngine; name: string; detail: string }[] = [
  { id: 'auto', name: 'Automática', detail: 'Exa; si falla, DuckDuckGo y Wikipedia. Tu modelo del teléfono resume los resultados.' },
  { id: 'exa', name: 'Exa + modelo del teléfono', detail: 'Sin cuenta ni clave, rápido. La búsqueda va a la empresa Exa; su límite gratuito no está publicado.' },
  { id: 'ddg', name: 'DuckDuckGo + modelo del teléfono', detail: 'Sin cuenta ni clave. Del teléfono solo sale la búsqueda; la resume tu modelo.' },
  { id: 'google-browser', name: 'Preguntar en Google (navegador)', detail: 'Abre tu navegador con la pregunta. La respuesta se ve allí; la app no la lee.' },
];

export const engineName = (id: string) => SEARCH_ENGINES.find((e) => e.id === id)?.name ?? 'Automática';

/** Vías que dan resultados y los resume el modelo del teléfono. */
export const givesResults = (e: SearchEngine) => e === 'exa' || e === 'ddg' || e === 'auto';

/** Búsqueda con IA de Google en el navegador: solo la pregunta, sin identificadores de sesión. */
export const googleUrl = (question: string) => `https://www.google.com/search?udm=50&hl=es&q=${encodeURIComponent(question.trim().slice(0, 500))}`;

export interface WebAnswer {
  text: string;
  sources: { title: string; url: string }[];
}

/** Error con un mensaje para mostrar tal cual; nunca incluye la pregunta (S9). */
export class AnswerError extends Error {
  override name = 'SearchError';
}
