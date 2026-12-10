/** La rutina de 30 minutos de inglés: tres pasos y las órdenes para el modelo local. Puro. */
export const STEPS = [
  { title: '1 · Escuchar', how: 'Pon 3 canciones en inglés que te gusten, en tu app de música. No importa si no entiendes casi nada: anota aquí las palabras que no conozcas.' },
  { title: '2 · Gramática y escritura', how: 'Busca cada palabra y escribe una oración tuya, de algo de tu día. El diccionario te da el significado y el modelo local corrige la oración.' },
  { title: '3 · Hablar', how: 'Di tus oraciones y después úsalas en una conversación. Si puedes, dale 20 minutos.' },
] as const;

export const STEP_SECONDS = 600;

/** Técnica 4/3/2 (Paul Nation): contar lo mismo en 4, 3 y 2 minutos para soltar la lengua. */
export const FOUR_THREE_TWO = [240, 180, 120] as const;

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

type Message = { role: 'system' | 'user' | 'assistant'; content: string };

// Probado el 2026-12-10 con Qwen3 1.7B: pedir en una sola orden responder, corregir y explicar fallaba. Una tarea por llamada, con
// ejemplos, corrige 5 de 6 oraciones y contesta con naturalidad; las explicaciones y los significados no eran fiables: no se piden.
const FIX_SYSTEM = 'You correct the grammar of English sentences written by Spanish speakers. Reply with the corrected sentence only, nothing else. If it is already correct, repeat it unchanged.';
const FIX_EXAMPLES = [
  ['She go to the work every day', 'She goes to work every day.'],
  ['I have 20 years', 'I am 20 years old.'],
  ['Can you help me, please?', 'Can you help me, please?'],
  ['He is engineer', 'He is an engineer.'],
  ['I am agree', 'I agree.'],
] as const;

export function fixMessages(sentence: string): Message[] {
  return [
    { role: 'system', content: FIX_SYSTEM },
    ...FIX_EXAMPLES.flatMap(([wrong, right]): Message[] => [{ role: 'user', content: wrong }, { role: 'assistant', content: right }]),
    { role: 'user', content: sentence },
  ];
}

/** La primera línea de lo que respondió, sin comillas ni etiquetas. */
export const firstLine = (raw: string) => (raw.replace(/<think>[\s\S]*?<\/think>|<\/?think>/g, '').trim().split('\n')[0] ?? '').replace(/^["«“]+|["»”]+$/g, '').trim();

const bare = (text: string) => text.toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** La corrección, o null si el modelo no cambió ninguna palabra (los signos y las mayúsculas no cuentan al hablar). */
export function correction(said: string, raw: string): string | null {
  const fixed = firstLine(raw);
  return fixed && bare(fixed) !== bare(said) ? fixed : null;
}

export const dictionaryUrl = (word: string) => `https://www.wordreference.com/es/translation.asp?tranword=${encodeURIComponent(word.trim())}`;

export interface Turn {
  me: string;
  reply: string;
  /** La oración bien dicha; null si el modelo no encontró errores. */
  fixed: string | null;
}

/** Solo las últimas vueltas: el contexto del modelo del teléfono es corto. */
export function talkMessages(role: string, opener: string, words: string[], turns: Turn[], said: string): Message[] {
  const system =
    `You are ${role}. The user is a beginner learning English. Reply in simple English with one or two short sentences that react to what the user said, then ask one new question.` +
    (words.length ? ` If it fits naturally, use some of these words: ${words.slice(0, 8).join(', ')}.` : '');
  return [
    { role: 'system', content: system },
    { role: 'assistant', content: opener },
    ...turns.slice(-3).flatMap((t): Message[] => [{ role: 'user', content: t.me }, { role: 'assistant', content: t.reply }]),
    { role: 'user', content: said },
  ];
}
