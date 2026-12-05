/**
 * P95-b: datos para enseñar a LFM3 a pasar frases a acciones (LoRA). Etiquetador: la propia planilla de la app aplicada a una frase
 * «canónica» construida con los datos de MASSIVE (hora, fecha, título…); el ejemplo de entrenamiento es la frase NATURAL original
 * con esa acción. Más llamadas sintéticas (con lo que la voz oye mal), giros chilenos y las órdenes reales anonimizadas.
 * Las 20 frases de validación (`tests/data/ordenes-validacion.tsv`) quedan fuera para medir.
 * Uso (en la caché): npx tsx scripts/lora/build-dataset.ts <massive es-ES.jsonl> <carpeta de salida>
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { assistContext, type Action } from '@/lib/assistant/actions';
import { parseRoute } from '@/lib/assistant/intents';
import { systemPrompt } from '@/lib/system-prompt';

const NOW = new Date(2026, 11, 5, 10, 0);
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };

/** El bloque que debe escribir el modelo para esa acción (el mismo formato que lee `extractActions` y fija la gramática M6-2). */
export function block(a: Action): string | null {
  switch (a.type) {
    case 'alarm': return `tipo: alarma\nhora: ${pad(a.hour)}:${pad(a.minute)}\n${a.label ? `etiqueta: ${a.label}\n` : ''}`;
    case 'event': return `tipo: evento\ntitulo: ${a.title}\ninicio: ${iso(a.start)}\nduracion: ${a.minutes}\n`;
    case 'note': return `tipo: nota\ntexto: ${a.text}\n`;
    case 'task': return `tipo: tarea\ntexto: ${a.text}\n${a.due ? `fecha: ${iso(a.due)}\n` : ''}`;
    case 'timer': return `tipo: temporizador\nminutos: ${Math.max(1, Math.round(a.seconds / 60))}\n`;
    case 'call': return `tipo: llamar\nnombre: ${a.name}\n`;
    default: return null;
  }
}

const SAY: Record<string, string> = { alarm: 'Pongo la alarma.', event: 'Lo agendo.', note: 'Lo anoto.', task: 'Anoto la tarea.', timer: 'Pongo el temporizador.', call: 'Te comunico.' };

type Example = { user: string; assistant: string; source: string };
const examples: Example[] = [];
const seen = new Set<string>();
const key = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function add(user: string, canonical: string, source: string) {
  const r = parseRoute(canonical, NOW);
  if (r?.kind !== 'action') return false;
  const b = block(r.action);
  if (!b || seen.has(key(user))) return false;
  seen.add(key(user));
  examples.push({ user, assistant: `${SAY[r.action.type] ?? 'Hecho.'}\n\`\`\`accion\n${b}\`\`\``, source });
  return true;
}
function reply(user: string, text: string, source: string) {
  if (seen.has(key(user))) return;
  seen.add(key(user));
  examples.push({ user, assistant: text, source });
}

const [massivePath, outDir] = process.argv.slice(2);
if (!massivePath || !outDir) throw new Error('Uso: build-dataset.ts <es-ES.jsonl> <salida>');
const holdout = new Set(
  readFileSync('tests/data/ordenes-validacion.tsv', 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => key(l.split('\t')[0]!)),
);

// 1. MASSIVE es-ES (CC-BY-4.0): la frase natural con la acción de su versión canónica.
const slotsOf = (annot: string) => Object.fromEntries([...annot.matchAll(/\[(\w+) : ([^\]]+)\]/g)].map((m) => [m[1]!, m[2]!.trim()]));
let fromMassive = 0;
/** Lo relativo o repetido no tiene una hora fija: el etiquetador lo resolvería mal («una hora antes» → 01:00). */
const RELATIVE = /\b(antes|despu[eé]s|cada|todos los|todas las|en (\d+|una|un|dos|tres|cuatro|cinco|diez|media) (hora|horas|minuto|minutos)|dentro de)\b/i;
const HOURISH = /\d|\b(una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|mediod[ií]a|medianoche)\b/i;
/** La hora resuelta tiene que encajar con «de la tarde/noche» o «de la mañana». */
function plausible(text: string, hour: number): boolean {
  if (/\b(tarde|noche|pm|p\.m\.)\b/i.test(text)) return hour >= 12;
  if (/\b(madrugada|am|a\.m\.)\b/i.test(text) || /de la ma[ñn]ana/i.test(text)) return hour < 12;
  return true;
}
const replies: Record<string, number> = {};
const capped = (user: string, text: string, max: number) => {
  if ((replies[text] ?? 0) >= max) return;
  replies[text] = (replies[text] ?? 0) + 1;
  reply(user, text, 'massive');
};
for (const line of readFileSync(massivePath, 'utf8').split('\n')) {
  if (!line.trim()) continue;
  const r = JSON.parse(line) as { intent: string; utt: string; annot_utt: string };
  if (holdout.has(key(r.utt)) || RELATIVE.test(r.utt)) continue;
  const s = slotsOf(r.annot_utt);
  const time = s.time && HOURISH.test(s.time) ? s.time.replace(/^(a )?las? /, '') : '';
  const when = [s.date, time ? `a las ${time}` : ''].filter(Boolean).join(' ');
  const route = (canonical: string) => {
    const x = parseRoute(canonical, NOW);
    return x?.kind === 'action' ? x.action : null;
  };
  if (r.intent === 'alarm_set' && time) {
    const a = route(`pon una alarma ${when}`);
    if (a?.type === 'alarm' && plausible(`${r.utt} ${s.time}`, a.hour)) fromMassive += +add(r.utt, `pon una alarma ${when}`, 'massive');
  } else if (r.intent === 'calendar_set' && time && s.event_name) {
    const a = route(`agenda ${s.event_name} ${when}`);
    const h = a?.type === 'event' ? new Date(a.start).getHours() : -1;
    // «a las cinco» sin mañana/tarde en un evento es ambiguo (seguramente tarde): se descarta en vez de adivinar.
    const ambiguous = h >= 1 && h <= 7 && !/\b(ma[ñn]ana|madrugada|am|a\.m\.|tarde|noche|pm|p\.\s?m\.)\b/i.test(`${r.utt} ${s.time}`);
    if (a?.type === 'event' && !ambiguous && plausible(`${r.utt} ${s.time}`, h)) fromMassive += +add(r.utt, `agenda ${s.event_name} ${when}`, 'massive');
  } else if (r.intent === 'calendar_set' && !s.time && !s.date) capped(r.utt, '¿Para qué día y a qué hora lo agendo?', 120);
  else if (r.intent === 'lists_createoradd' && s.item) fromMassive += +add(r.utt, `anota ${s.item}`, 'massive');
  else if (r.intent === 'alarm_query' || r.intent === 'alarm_remove') capped(r.utt, 'No veo tus alarmas desde aquí: ábrelas en el Reloj para revisarlas o quitarlas.', 120);
  else if (r.intent === 'calendar_remove') capped(r.utt, 'No borro eventos por mi cuenta: ábrelo en el calendario para quitarlo.', 80);
}

// 2. Llamadas sintéticas: verbos, giros y lo que la voz oye mal (de los informes reales), con nombres inventados.
const NAMES = ['Pao', 'Lu', 'Valeria', 'Muñoz', 'Rojas', 'la Flaca', 'mi mamá', 'la mami', 'el Pancho', 'Cielito', 'Tito', 'Javiera', 'Diego', 'Camila', 'don Raúl', 'la tía Rosa', 'el sargento Soto', 'el cabo primero Vera', 'Mario Rojas Soto', 'la Jose'];
const VERBS = ['llama a {n}', 'llámale a {n}', 'marca a {n}', 'márcale a {n}', 'llama por teléfono a {n}', 'Jama, {n}', 'Jamak, {n}', 'Clama por teléfono a {n}', 'Lama uh {n}', 'Podría chamar a {n}', 'Que llama a {n}', 'Sí llama a {n}', 'Te digo que llames a {n}', 'Mi llama a {n}', 'ya po llama a {n}', 'oye llámame a {n} al tiro', 'puedes llamar a {n}', 'necesito hablar con {n}, llámala', 'comunícame con {n}', 'ponme con {n} por teléfono'];
let calls = 0;
for (const n of NAMES) for (const v of VERBS) {
  const user = v.replace('{n}', n);
  const clean = n.replace(/^(la|el|mi|don)\s+/i, '');
  calls += +add(user, `llama a ${clean}`, 'llamadas');
}

// 3. Giros chilenos y frases cotidianas (alarma, evento, nota, temporizador).
const CHILE: [string, string][] = [
  ['ponme la alarma pa las siete', 'pon una alarma a las 7'],
  ['despiértame a las seis y media po', 'pon una alarma a las 6:30'],
  ['déjame una alarma pa mañana a las ocho', 'pon una alarma a las 8'],
  ['oye ponme un despertador a las cinco', 'pon una alarma a las 5'],
  ['recuérdame mañana a las diez el dentista', 'agenda dentista mañana a las 10'],
  ['agéndame la once con la abuela el domingo a las cinco de la tarde', 'agenda once con la abuela el domingo a las 17'],
  ['pon en la agenda la reunión de la pega el lunes a las nueve', 'agenda reunión de la pega el lunes a las 9'],
  ['anota que le debo diez lucas al Pancho', 'anota le debo diez lucas al Pancho'],
  ['apunta comprar el pan', 'anota comprar el pan'],
  ['toma nota: pagar la luz', 'anota pagar la luz'],
  ['ponme un temporizador de diez minutos pa los tallarines', 'pon un temporizador de 10 minutos'],
  ['avísame en cinco minutos', 'avísame en 5 minutos'],
  ['un timer de media hora', 'pon un temporizador de 30 minutos'],
];
for (const [u, c] of CHILE) add(u, c, 'chile');

// 4. Órdenes reales del usuario (anonimizadas en el repo), con la acción que se esperaba.
for (const line of readFileSync('tests/data/ordenes-reales.tsv', 'utf8').split('\n')) {
  if (!line || line.startsWith('#')) continue;
  const [phrase, label] = line.split('\t') as [string, string];
  if (holdout.has(key(phrase))) continue;
  if (label.startsWith('llamar:')) add(phrase, `llama a ${label.slice(7)}`, 'reales');
  else if (label.startsWith('alarma:')) add(phrase, `pon una alarma a las ${label.slice(7)}`, 'reales');
  else if (label.startsWith('evento:')) {
    const [t, , h] = label.slice(7).split('|');
    add(phrase, `agenda ${t === '*' ? 'evento' : t} mañana a las ${h}`, 'reales');
  } else if (label.startsWith('nota:') && label !== 'nota:*') add(phrase, `anota ${label.slice(5)}`, 'reales');
}

// Mezcla estable y división 90/10.
const rnd = (() => { let x = 42; return () => ((x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); })();
examples.sort(() => rnd() - 0.5);
const system = systemPrompt('lfm3-1.7b');
const toJson = (e: Example) =>
  JSON.stringify({ messages: [{ role: 'system', content: system }, { role: 'user', content: `${assistContext(NOW)}\n\nPregunta: ${e.user}` }, { role: 'assistant', content: e.assistant }], source: e.source });
const cut = Math.floor(examples.length * 0.9);
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'train.jsonl'), examples.slice(0, cut).map(toJson).join('\n') + '\n');
writeFileSync(join(outDir, 'val.jsonl'), examples.slice(cut).map(toJson).join('\n') + '\n');
// Validación aparte (no entrenada): las órdenes de tests/data/ordenes-validacion.tsv que son acciones del modelo.
const NEXT: Record<string, number> = {};
const holdoutRows: string[] = [];
for (const line of readFileSync('tests/data/ordenes-validacion.tsv', 'utf8').split('\n')) {
  if (!line || line.startsWith('#')) continue;
  const [phrase, label] = line.split('\t') as [string, string];
  let canonical = '';
  if (label.startsWith('alarma:')) canonical = `pon una alarma a las ${label.slice(7)}`;
  else if (label.startsWith('llamar:')) canonical = `llama a ${label.slice(7)}`;
  else if (label.startsWith('evento:')) {
    const [t, d, h] = label.slice(7).split('|');
    const day = d === '+1' ? 'mañana' : `el ${['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][(NOW.getDay() + Number(d)) % 7]}`;
    canonical = `agenda ${t === '*' ? 'evento' : t} ${day} a las ${h}`;
  } else if (label.startsWith('nota:')) canonical = `anota ${phrase}`;
  const r = canonical ? parseRoute(canonical, NOW) : null;
  const b = r?.kind === 'action' ? block(r.action) : null;
  if (!b) continue;
  NEXT[label.split(':')[0]!] = (NEXT[label.split(':')[0]!] ?? 0) + 1;
  holdoutRows.push(JSON.stringify({ messages: [{ role: 'system', content: system }, { role: 'user', content: `${assistContext(NOW)}\n\nPregunta: ${phrase}` }, { role: 'assistant', content: `\`\`\`accion\n${b}\`\`\`` }] }));
}
writeFileSync(join(outDir, 'holdout.jsonl'), holdoutRows.join('\n') + '\n');
console.log(`holdout: ${holdoutRows.length} órdenes ${JSON.stringify(NEXT)}`);
const bySource = examples.reduce<Record<string, number>>((m, e) => ((m[e.source] = (m[e.source] ?? 0) + 1), m), {});
console.log(`${examples.length} ejemplos (${cut} entrenamiento, ${examples.length - cut} validación interna) · ${JSON.stringify(bySource)} · MASSIVE etiquetados: ${fromMassive} · llamadas: ${calls}`);
