/** Progreso y apariencia del Estudio de Ciberseguridad: color por área, avance por temas, racha de días y mini quiz. Puro. */
export interface Area {
  id: string;
  label: string;
  emoji: string;
  colors: [string, string];
}

const AREAS: { id: string; label: string; emoji: string; colors: [string, string]; test: RegExp }[] = [
  { id: 'redes', label: 'Redes', emoji: '🌐', colors: ['#5ab8ff', '#2b6fe0'], test: /red(es)?\b|cisco|tcp|enrutam|wifi|inal[aá]mbr|telecom/i },
  { id: 'so', label: 'Sistemas', emoji: '🖥️', colors: ['#3ddc84', '#169c58'], test: /sistema(s)? operativo|linux|windows|servidor|virtualiz|hardware|soporte/i },
  { id: 'datos', label: 'Datos', emoji: '🗄️', colors: ['#ffc94d', '#f59a1b'], test: /base(s)? de datos|sql|datos\b|big data|an[aá]lisis/i },
  { id: 'prog', label: 'Código', emoji: '💻', colors: ['#c18bff', '#7b4dff'], test: /program|algoritm|software|desarrollo|web|python|java|c[oó]digo|devops/i },
  { id: 'seg', label: 'Seguridad', emoji: '🛡️', colors: ['#ff6b8b', '#d6285a'], test: /segur|hacking|pentest|ciber|forense|malware|criptograf|vulnerab|incidente|riesgo/i },
  { id: 'ley', label: 'Gestión y leyes', emoji: '⚖️', colors: ['#ff8a3d', '#e8452a'], test: /ley|legal|norma|gesti[oó]n|auditor|gobierno|[eé]tica|proyecto|empresa|iso/i },
  { id: 'otros', label: 'General', emoji: '📘', colors: ['#9aa6b8', '#5d6878'], test: /./ },
];

/** El área de una asignatura según su nombre (decide su color e icono). */
export function areaOf(name: string): Area {
  const hit = AREAS.find((a) => a.test.test(name)) ?? AREAS[AREAS.length - 1]!;
  return { id: hit.id, label: hit.label, emoji: hit.emoji, colors: hit.colors };
}

export interface Stats {
  done: number;
  total: number;
  pct: number;
}

export function topicStats(studied: string[] | undefined, topics: string[]): Stats {
  const set = new Set(studied ?? []);
  const done = topics.filter((t) => set.has(t)).length;
  return { done, total: topics.length, pct: topics.length ? Math.round((done / topics.length) * 100) : 0 };
}

export function overallStats(studied: Record<string, string[]>, subjects: { id: string; topics: string[] }[]): Stats {
  let done = 0;
  let total = 0;
  for (const s of subjects) {
    const st = topicStats(studied[s.id], s.topics);
    done += st.done;
    total += st.total;
  }
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** Días seguidos estudiando; cuenta si el último fue hoy o ayer (todavía no se rompió). */
export function streakOf(days: string[], today: number): number {
  const set = new Set(days);
  let day = today;
  if (!set.has(dayKey(day))) day -= 86_400_000;
  let n = 0;
  while (set.has(dayKey(day))) {
    n++;
    day -= 86_400_000;
  }
  return n;
}

/** Suma el día (sin repetir) y guarda solo los últimos 90. */
export const withDay = (days: string[], today: number): string[] => [...new Set([...days, dayKey(today)])].sort().slice(-90);

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const shuffle = <T,>(list: T[], seed: number): T[] => {
  const out = [...list];
  const r = rng(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
};

export interface QuizItem {
  q: string;
  options: string[];
  answer: number;
}

/** Preguntas de opción múltiple hechas con las tarjetas: la respuesta correcta y 3 respuestas de otras tarjetas como distractores. */
export function buildQuiz(cards: { q: string; a: string }[], n: number, seed: number): QuizItem[] {
  const pool = shuffle(cards, seed);
  const items: QuizItem[] = [];
  for (const card of pool) {
    if (items.length >= n) break;
    const others = shuffle(
      cards.filter((c) => c.a !== card.a).map((c) => c.a),
      seed + items.length + 1,
    ).slice(0, 3);
    if (others.length < 2) continue;
    const options = shuffle([card.a, ...others], seed + 17 + items.length);
    items.push({ q: card.q, options, answer: options.indexOf(card.a) });
  }
  return items;
}

/** Puntos de una sesión: 10 por tarjeta que sabías y 20 por pregunta acertada. */
export const xpFor = (knew: number, correct: number): number => knew * 10 + correct * 20;
