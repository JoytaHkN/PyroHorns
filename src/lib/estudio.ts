import { QUIZ_ASK, SLIDES_ASK } from './cuaderno';

/**
 * «Estudio» (la idea de NotebookLM, notex y NotebookLM-Lite, hecha dentro del teléfono): a partir de una biblioteca, el modelo local
 * escribe resúmenes, guías, preguntas, glosarios, cuestionarios, líneas de tiempo, esquemas y tarjetas. Puro: prompts y lectura de
 * lo que devuelve el modelo.
 */
export type ArtifactId = 'audio' | 'duo' | 'resumen' | 'informe' | 'blog' | 'tabla' | 'presentacion' | 'libre' | 'guia' | 'preguntas' | 'glosario' | 'cuestionario' | 'tiempo' | 'esquema' | 'tarjetas' | 'diagrama';

/**
 * Formato pedido al modelo para «diagrama» (ver parseDiagram en cuaderno/diagram.tsx): el modelo elige UNO de los
 * cuatro formatos y escribe solo líneas con ese prefijo, para poder dibujarlo sin ambigüedad.
 */
const DIAGRAM_ASK =
  'Elige el formato que mejor represente el tema y escribe SOLO líneas con ese formato exacto, sin explicaciones ni títulos:\n' +
  '- Flujo (pasos en orden): una línea por paso, así: "PASO: texto del paso".\n' +
  '- Comparación (dos cosas): primera línea "VS: NombreA | NombreB"; luego una línea por punto, así: "A: texto" o "B: texto".\n' +
  '- Pirámide (de lo general a lo específico): una línea por nivel, de arriba a abajo, así: "NIVEL: texto".\n' +
  '- Ciclo (etapas que se repiten): una línea por etapa en el orden en que ocurren, así: "CICLO: texto" (mínimo 3 líneas).\n' +
  'Entre 4 y 7 líneas en total. No mezcles formatos.';

export interface ArtifactKind {
  id: ArtifactId;
  label: string;
  emoji: string;
  /** Qué entrega, para elegir sin adivinar. */
  what: string;
  /** Instrucción para el modelo, en español. */
  ask: string;
  maxTokens: number;
}

export const ARTIFACTS: ArtifactKind[] = [
  { id: 'audio', label: 'Resumen en audio', emoji: '🎧', what: 'Una explicación hablada para escuchar', ask: 'Explica el material como si se lo contaras en voz alta a un compañero de estudio: frases cortas, sin listas, títulos ni símbolos, entre 150 y 200 palabras.', maxTokens: 500 },
  { id: 'duo', label: 'Audio a dos voces', emoji: '🎙️', what: 'Dos presentadores conversan sobre tus fuentes', ask: '', maxTokens: 900 },
  { id: 'resumen', label: 'Resumen', emoji: '📝', what: 'Lo más importante en pocas líneas', ask: 'Escribe un resumen claro en 8 a 10 líneas con lo más importante.', maxTokens: 400 },
  { id: 'informe', label: 'Informe ejecutivo', emoji: '📋', what: 'Ideas clave, hallazgos y conclusiones', ask: 'Escribe un informe ejecutivo con estos títulos: «## Idea central», «## Hallazgos clave» (4 a 6 puntos), «## Conclusiones» y «## Qué hacer ahora» (3 puntos).', maxTokens: 700 },
  { id: 'blog', label: 'Artículo', emoji: '✍️', what: 'Un texto para leer, con título y subtítulos', ask: 'Escribe un artículo divulgativo con un título atractivo (línea «# »), una introducción, 3 secciones con subtítulo («## ») y un cierre. Tono cercano.', maxTokens: 800 },
  { id: 'tabla', label: 'Tabla de datos', emoji: '📊', what: 'Lo comparable ordenado en filas y columnas', ask: 'Organiza los datos, conceptos o comparaciones del material en una tabla Markdown (3 a 5 columnas, hasta 8 filas) con encabezados claros. Debajo, una frase que explique cómo leerla.', maxTokens: 700 },
  { id: 'presentacion', label: 'Presentación', emoji: '🖼️', what: 'Diapositivas con notas para presentar', ask: SLIDES_ASK, maxTokens: 1000 },
  { id: 'libre', label: 'Pídele lo que quieras', emoji: '💬', what: 'Escribe tú la petición', ask: '', maxTokens: 800 },
  { id: 'guia', label: 'Guía de estudio', emoji: '📖', what: 'Temas con sus puntos clave', ask: 'Escribe una guía de estudio: los temas principales como títulos y, debajo de cada uno, 2 a 4 puntos clave.', maxTokens: 600 },
  { id: 'preguntas', label: 'Preguntas frecuentes', emoji: '❓', what: '6 preguntas con respuesta', ask: 'Escribe 6 preguntas frecuentes con su respuesta breve. Formato: «P: pregunta» y debajo «R: respuesta».', maxTokens: 600 },
  { id: 'glosario', label: 'Glosario', emoji: '🔤', what: 'Palabras difíciles explicadas', ask: 'Escribe un glosario de 8 a 12 términos importantes, cada uno en una línea: «término: definición breve».', maxTokens: 500 },
  { id: 'cuestionario', label: 'Cuestionario', emoji: '✅', what: 'Opción múltiple con pista, explicación y puntaje', ask: QUIZ_ASK, maxTokens: 1000 },
  { id: 'tiempo', label: 'Línea de tiempo', emoji: '🕒', what: 'Los hechos o pasos en orden', ask: 'Ordena en una línea de tiempo los hechos o pasos importantes, uno por línea, con su fecha o número de paso si lo hay.', maxTokens: 400 },
  { id: 'esquema', label: 'Esquema (mapa mental)', emoji: '🗺️', what: 'El tema y sus ramas', ask: 'Organiza el material por temas para un mapa mental. Escribe de 3 a 4 secciones. Cada sección empieza con una línea "## " y un título de 1 a 4 palabras; debajo, de 2 a 3 puntos que empiecen con "- ", de menos de 10 palabras.', maxTokens: 400 },
  { id: 'tarjetas', label: 'Tarjetas de repaso', emoji: '🃏', what: '10 tarjetas para memorizar', ask: 'Crea 10 tarjetas de repaso. Formato exacto, una por par de líneas: «P: pregunta» y «R: respuesta», breves.', maxTokens: 700 },
  { id: 'diagrama', label: 'Diagrama', emoji: '📐', what: 'Flujo, comparación, pirámide o ciclo, según el tema', ask: DIAGRAM_ASK, maxTokens: 600 },
];

/** Tope de lo que se le da al modelo: más haría lenta la respuesta (el contexto es corto en el teléfono). */
export const CONTEXT_CHARS = 4500;

/** Fragmentos repartidos a lo largo de toda la biblioteca (no solo el principio) hasta llenar el tope. */
export function pickContext(texts: string[], limit = CONTEXT_CHARS): string {
  if (!texts.length) return '';
  const total = texts.reduce((n, t) => n + t.length, 0);
  if (total <= limit) return texts.join('\n\n');
  const step = Math.max(1, Math.floor(texts.length / Math.max(1, Math.floor(limit / 700))));
  const out: string[] = [];
  let size = 0;
  for (let i = 0; i < texts.length && size < limit; i += step) {
    const piece = texts[i]!.slice(0, Math.min(texts[i]!.length, limit - size));
    out.push(piece);
    size += piece.length;
  }
  return out.join('\n\n');
}

export function artifactPrompt(kind: ArtifactKind, context: string, subject: string): string {
  return (
    `Material de estudio sobre «${subject}»:\n"""\n${context}\n"""\n\n` +
    `${kind.ask} Usa solo el material de arriba; si algo no está, no lo inventes. Responde en español, sin introducción.`
  );
}

export interface Card {
  q: string;
  a: string;
}

/** Pares «P: … / R: …» (también «Pregunta/Respuesta»), aunque el modelo numere o ponga negritas. */
export function parseCards(text: string): Card[] {
  const cards: Card[] = [];
  let q: string | null = null;
  for (const raw of text.split('\n')) {
    const line = raw.replace(/^[\s\-*\d.)]+/, '').replace(/\*\*/g, '').trim();
    const ask = line.match(/^(?:P|Pregunta)\s*\d*\s*[:.)-]\s*(.+)$/i);
    const answer = line.match(/^(?:R|Respuesta)\s*[:.)-]\s*(.+)$/i);
    if (ask) q = ask[1]!.trim();
    else if (answer && q) {
      cards.push({ q, a: answer[1]!.trim() });
      q = null;
    }
  }
  return cards;
}

/** Lo que dejó el modelo, sin etiquetas de razonamiento. */
export const cleanArtifact = (raw: string) => raw.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/<\/?think>/g, '').trim();
