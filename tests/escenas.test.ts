// Escenas de inglés: el texto revisado con reglas (a/an, entonación, pronunciación escrita) y la lógica de puntos, nivel y racha.
import { SCENES, TOPICS, sceneById, type Line } from '@/data/escenas';
import { MISSION_BONUS, judge, levelOf, recommended, required, sceneResult, shown, stepXp, streak, verdict, weekScenes } from '@/lib/escenas';
import { check, done } from './helpers';

const AUX = /^(do|does|did|can|could|would|will|shall|may|might|is|are|am|was|were|have|has|should)$/i;
const WH = /^(what|where|when|who|why|how|which|whose)$/i;
const words = (t: string) => shown(t).replace(/[.,!?;:]/g, ' ').split(/\s+/).filter(Boolean);
/** Dónde termina una frase y cuál es su última parte (después de la última coma): decide si sube o baja. */
function tune(text: string): '↗' | '↘' {
  const sentences = text.trim().split(/(?<=[.!?])\s+/);
  const last = sentences[sentences.length - 1]!;
  // «, please» al final no cuenta: decide el resto de la pregunta.
  const clause = last.replace(/,\s*please\??$/i, '?').split(',').pop()!.trim();
  const first = (clause.split(/\s+/)[0] ?? '').replace(/[^A-Za-z]/g, '');
  if (!last.endsWith('?')) return '↘';
  return WH.test(first) ? '↘' : AUX.test(first) ? '↗' : '↘';
}
const VOWEL_SOUND_EXCEPT = /^(hour|honest|honor)/i;
const CONSONANT_SOUND_EXCEPT = /^(uni|use|one|eur)/i;

const lines: { where: string; line: Line }[] = [];
for (const s of SCENES) {
  s.steps.forEach((st, i) => {
    lines.push({ where: `${s.id}/${i + 1} personaje`, line: st.npc });
    st.answers.forEach((a, j) => lines.push({ where: `${s.id}/${i + 1} respuesta ${j + 1}`, line: a }));
  });
}

check(SCENES.length >= 6 && new Set(SCENES.map((s) => s.id)).size === SCENES.length, 'escenas con identificador único');
check(SCENES.every((s) => s.steps.length >= 3 && s.steps.every((st) => st.answers.length >= 3) && s.words.length >= 4 && s.mission.endsWith('.')), 'cada escena: pasos, 3 respuestas por paso, palabras y misión');
check(TOPICS.every((t) => SCENES.some((s) => s.topics.includes(t.id))), 'cada interés tiene al menos una escena');
check(sceneById('cafe')?.emoji === '☕' && sceneById('nada') === undefined, 'buscar escena');

for (const { where, line } of lines) {
  const en = shown(line.text);
  check(/^[A-Z[]/.test(line.text) && /[.!?]$/.test(en), `${where}: empieza con mayúscula y termina con signo`);
  check(!/\s{2}|\s[.,!?]|[a-z][A-Z]/.test(en), `${where}: sin espacios dobles ni signos sueltos`);
  check(line.es.length > 5 && /^[¡¿A-ZÁÉÍÓÚ]/.test(line.es) && /[.!?)]$/.test(line.es), `${where}: la traducción empieza con mayúscula y cierra con signo`);
  check((line.es.match(/¿/g) ?? []).length === (line.es.match(/\?/g) ?? []).length && (line.es.match(/¡/g) ?? []).length === (line.es.match(/!/g) ?? []).length, `${where}: signos ¿? y ¡! en pareja`);
  // La pronunciación escrita tiene tantos grupos como palabras y termina con la flecha que corresponde.
  const groups = line.say.replace(/[↗↘]/g, '').trim().split(/\s+/).filter(Boolean);
  check(groups.length === words(line.text).length, `${where}: pronunciación con ${words(line.text).length} palabras (tiene ${groups.length})`);
  check(line.say.endsWith(tune(line.text)), `${where}: entonación ${tune(line.text)}`);
  // a / an según el sonido de la palabra que sigue.
  const ws = words(line.text);
  ws.forEach((w, i) => {
    const next = ws[i + 1];
    if (!next) return;
    const vowelSound = /^[aeiou]/i.test(next) ? !CONSONANT_SOUND_EXCEPT.test(next) : VOWEL_SOUND_EXCEPT.test(next);
    if (w.toLowerCase() === 'a') check(!vowelSound, `${where}: «a ${next}»`);
    if (w.toLowerCase() === 'an') check(vowelSound, `${where}: «an ${next}»`);
  });
}
// Verbos en tercera persona: cada «I», «you», «we» y «they» lleva el verbo sin -s, y «he/she/it» con -s.
for (const { where, line } of lines) {
  const ws = words(line.text).map((w) => w.toLowerCase());
  ws.forEach((w, i) => {
    const v = ws[i + 1];
    if (!v) return;
    if (['i', 'you', 'we', 'they'].includes(w) && /^(has|does|goes|likes|loves|wants|needs|comes|looks|feels|hurts)$/.test(v)) check(false, `${where}: «${w} ${v}» no concuerda`);
    if (['he', 'she'].includes(w) && /^(have|do|go|like|love|want|need|come|look|feel|hurt)$/.test(v)) check(false, `${where}: «${w} ${v}» no concuerda`);
  });
}
check(true, 'concordancia sujeto-verbo revisada');

// Calificar.
const cafe = sceneById('cafe')!;
const step1 = cafe.steps[0]!;
check(judge('i would like a latte please', step1).ok, 'la respuesta dicha bien se acepta (sin mayúsculas ni signos)');
check(judge('could i have a latte please', step1).index === 1, 'elige la respuesta más parecida');
check(!judge('I want pizza', step1).ok && !judge('', step1).ok, 'otra cosa o silencio: no se acepta');
const meet = sceneById('conocer')!.steps[0]!;
check(judge('nice to meet you my name is Daniela', meet).ok && judge('nice to meet you my name is Pedro', meet).ok, 'tu nombre es libre');
check(required('My name is [Alex].') === 'My name is .', 'las palabras libres no se exigen');
check(shown('I am [Alex].') === 'I am Alex.', 'las palabras libres se muestran sin corchetes');

// Puntos.
check(stepXp({ ok: true, tries: 1, hint: false, peek: false }) === 20, 'paso perfecto: 20');
check(stepXp({ ok: true, tries: 3, hint: true, peek: true }) === 10 && stepXp({ ok: false, tries: 3, hint: true, peek: true }) === 2, 'paso con ayuda: 10; fallado: 2');
const perfect = sceneResult([1, 2, 3].map(() => ({ ok: true, tries: 1, hint: false, peek: false })));
check(perfect.mission && perfect.stars === 3 && perfect.xp === 60 + MISSION_BONUS, 'escena perfecta: misión, 3 estrellas y bonus');
const helped = sceneResult([1, 2, 3].map(() => ({ ok: true, tries: 2, hint: true, peek: true })));
check(helped.mission && helped.stars === 1, 'con toda la ayuda: misión cumplida con 1 estrella');
const failed = sceneResult([{ ok: true, tries: 1, hint: false, peek: false }, { ok: false, tries: 3, hint: true, peek: true }]);
check(!failed.mission && failed.stars === 0 && failed.xp === 20 + 2, 'un paso fallado: sin misión ni estrellas');
check(sceneResult([]).stars === 0, 'sin pasos no hay misión');

// Nivel, racha, meta semanal y sugerencia.
check(levelOf(0).level === 1 && levelOf(49).level === 1 && levelOf(50).level === 2 && levelOf(200).level === 3, 'niveles: 50 y 200 puntos');
check(levelOf(100).into === 50 && levelOf(100).need === 150, 'avance dentro del nivel');
const act = { '2026-12-10': { xp: 30, scenes: 1 }, '2026-12-11': { xp: 40, scenes: 2 }, '2026-12-12': { xp: 0, scenes: 0 } };
check(streak(act, '2026-12-11') === 2 && streak(act, '2026-12-12') === 2, 'racha de 2 días (hoy sin practicar no la rompe)');
check(streak(act, '2026-12-13') === 0 && streak({}, '2026-12-12') === 0, 'dos días sin practicar: racha 0');
check(streak({ '2026-12-31': { xp: 5, scenes: 0 }, '2027-01-01': { xp: 5, scenes: 0 } }, '2027-01-01') === 2, 'la racha cruza el cambio de año');
check(weekScenes(act, '2026-12-12') === 3 && weekScenes(act, '2026-12-20') === 0, 'escenas de los últimos 7 días');
const order = recommended(['viajes'], { cafe: { best: 70, stars: 3, plays: 1 } });
check(order[0]!.topics.includes('viajes') && order[order.length - 1]!.id === 'cafe', 'primero tus intereses sin cumplir, al final lo ya cumplido');
check(verdict({ mission: false, xp: 5, stars: 0 }, undefined).includes('repite') && verdict({ mission: true, xp: 80, stars: 3 }, { best: 60, stars: 2, plays: 1 }).includes('récord'), 'frase de resultado');
check(verdict({ mission: true, xp: 50, stars: 1 }, undefined).includes('tres estrellas'), 'invita a repetir para las tres estrellas');
done();
