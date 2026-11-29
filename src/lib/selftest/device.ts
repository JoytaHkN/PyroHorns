/**
 * Autoprueba en el teléfono (P38, P39): recorre las casillas que la app puede comprobar sola y las frases en simulación.
 * No llama, no crea y no abre nada.
 */
import { CLOUD_DEFAULT_ID, contextTokens, modelById } from '@/data/models';
import { checkDatabase } from '@/db/vault';
import type { ContactEntry } from '@/lib/assistant/contact-search';
import { searchContactIndex } from '@/lib/assistant/contact-search';
import { parseRoute } from '@/lib/assistant/intents';
import type { PhoneContact } from '@/lib/assistant/run';
import { APP_BUILD } from '@/lib/app-build';
import { diag, diagText } from '@/lib/diag-log';
import { collectFullReport } from '@/lib/diag-collect';
import { parseFull } from '@/lib/full-report';
import { errorSummary } from '@/lib/log';
import { SHARED_MODELS_DIR } from '@/lib/model-files';
import { locateModel } from '@/lib/native';
import { systemPrompt } from '@/lib/system-prompt';
import { dictationModel, LARGE_VOICE_MODEL, VOICE_MODEL, voiceModelInstalled, voiceModelPath } from '@/lib/voice/model';
import { refineTranscript } from '@/lib/voice/refine';
import { spanishVoiceAvailable } from '@/lib/voice/speak';
import { cleanTranscript } from '@/lib/voice/text';
import { whisperPrompt } from '@/lib/voice/vocabulary';
import { searchDuckDuckGo, webContext } from '@/lib/web-search';
import { parseBlocks, parseInline } from '@/components/markdown-parse';
import { createCloudProvider } from '@/providers/cloud';
import { isLoadedLlama, LlamaProvider } from '@/providers/llama';
import type { ProviderMessage } from '@/providers/types';
import { useChat } from '@/store/chat';
import { activeModelId, useSettings } from '@/store/settings';
import {
  calendarSummary,
  clearDiagTexts,
  contactDetails,
  contactIndex,
  contactNames,
  fullDiagnostics,
  hasAllFilesAccess,
  readTextFile,
  voiceSelfTest,
} from '@pyrohorns/llama';
import { GROUPS, itemById, type CheckKey, type Item } from './checklist';
import { combine, fold, listsResults, wordHits } from './measure';
import type { ItemResult, SelfTestRun } from './report';
import { needsContact, parseScript, redact, type Step } from './script';
import { passes, simulateStep, type SimDeps } from './simulate';

export const SCRIPT_PATH = `${SHARED_MODELS_DIR}/pruebas/guion.txt`;
/** Cargan modelos grandes: van al final, por si Android cierra la app (lo ya probado queda guardado). */
const HEAVY: ReadonlySet<CheckKey> = new Set<CheckKey>(['dory', 'nemotron']);

interface Generated {
  text: string;
  firstMs: number | null;
  ms: number;
  tokens: number;
  /** Cuánto tardó en parar tras pedírselo. */
  stopMs: number;
}

interface Context {
  /** Modelo del chat (o LFM3 si es de la nube). */
  model: string;
  index: ContactEntry[];
  /** Contacto de prueba: un favorito con teléfono, o el primero que lo tenga. Su nombre no va al informe. */
  contact: string | null;
}

const result = (ok: boolean | null, ...lines: string[]): ItemResult => ({ ok, lines });

const preview = (text: string, max = 160) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
};

const speed = (g: Generated) => `primer fragmento ${g.firstMs ?? '-'} ms · ${g.tokens} en ${g.ms} ms`;

/** El modelo del chat; si es de la nube, LFM3 (la autoprueba es del teléfono). */
function testModel(): string {
  const id = activeModelId(useSettings.getState());
  return modelById(id).cloud ? 'lfm3-1.7b' : id;
}

async function generate(modelId: string, messages: ProviderMessage[], maxTokens: number): Promise<Generated> {
  const ctrl = new AbortController();
  const started = Date.now();
  let firstMs: number | null = null;
  let stoppedAt = 0;
  let tokens = 0;
  let text = '';
  try {
    const options = { modelId, mode: 'general' as const, deep: false, contextTokens: contextTokens(modelById(modelId), false), signal: ctrl.signal };
    for await (const ev of LlamaProvider.stream(messages, options)) {
      if (ev.type === 'error') throw new Error(ev.message);
      if (ev.type !== 'token' && ev.type !== 'thinking_delta') continue;
      firstMs ??= Date.now() - started;
      tokens++;
      if (ev.type === 'token') text += ev.text;
      if (tokens >= maxTokens && !stoppedAt) {
        stoppedAt = Date.now();
        ctrl.abort();
      }
    }
  } catch (e) {
    if (!(e instanceof Error && e.name === 'AbortError')) throw e;
  }
  return { text, firstMs, ms: Date.now() - started, tokens, stopMs: stoppedAt ? Date.now() - stoppedAt : 0 };
}

const ask = (modelId: string, content: string): ProviderMessage[] => [
  { role: 'system', content: systemPrompt(modelId) },
  { role: 'user', content },
];

const hasModel = (modelId: string) => !!locateModel(modelById(modelId).file);

async function heavy(modelId: string, question: string): Promise<ItemResult> {
  if (!hasModel(modelId)) return result(null, `${modelById(modelId).name}: no está el archivo del modelo`);
  const g = await generate(modelId, ask(modelId, question), 120);
  const ok = !!g.text.trim() && !/primera respuesta/i.test(g.text);
  return result(ok, `${modelById(modelId).name}: ${speed(g)}`, `«${preview(g.text)}»`);
}

/** El mismo audio (voz del sistema) pasa por cada modelo de voz instalado; cuenta el que se usa para dictar. */
async function transcribe(phrase: string, judge: (heard: string) => { ok: boolean; note: string }): Promise<ItemResult> {
  if (!voiceModelInstalled()) return result(null, 'modelo de voz sin instalar');
  const models = [VOICE_MODEL, ...(voiceModelInstalled(LARGE_VOICE_MODEL) ? [LARGE_VOICE_MODEL] : [])];
  const names = await contactNames(25).catch(() => [] as string[]);
  const out = JSON.parse(await voiceSelfTest(phrase, models.map((m) => voiceModelPath(m)), 4, whisperPrompt(names))) as {
    seconds: number;
    results: { text: string; transcribeMs: number }[];
  };
  const used = dictationModel().file;
  let ok: boolean | null = null;
  const lines = models.map((m, i) => {
    const r = out.results[i]!;
    const heard = cleanTranscript(r.text);
    const verdict = judge(heard ? refineTranscript(heard).text : '');
    if (m.file === used) ok = verdict.ok;
    // whisper recibe los favoritos como pista y podría colar uno en lo oído: no va al informe (S9).
    const note = names.reduce((text, name) => redact(text, name), verdict.note);
    return `${m === VOICE_MODEL ? 'base' : 'small'}${m.file === used ? ' (en uso)' : ''}: ${verdict.ok ? 'bien' : 'mal'} · ${r.transcribeMs} ms · ${note}`;
  });
  return result(ok, ...lines, `audio de ${out.seconds.toFixed(1)} s`);
}

const said = (phrase: string, minimum: number) =>
  transcribe(phrase, (heard) => {
    const { hits, total } = wordHits(phrase, heard);
    return { ok: hits >= total * minimum, note: `${hits}/${total} palabras · «${heard}»` };
  });

/** ¿Lo oído lleva al contacto? La nota no repite lo oído: podría ser un nombre mal escrito (S9). */
const reaches = (c: Context, heard: string) =>
  searchContactIndex(heard.replace(/[^\p{L}\p{N} ]/gu, ' ').trim(), c.index).some((x) => x.name === c.contact);

const CHECKS: Record<CheckKey, (c: Context) => Promise<ItemResult>> = {
  version: async () => result(true, APP_BUILD),
  installed: async (c) => {
    const model = hasModel(c.model);
    const voice = voiceModelInstalled();
    return result(model && voice, `modelo del chat: ${model ? 'sí' : 'no'} · voz base: ${voice ? 'sí' : 'no'} · voz grande: ${voiceModelInstalled(LARGE_VOICE_MODEL) ? 'sí' : 'no'}`);
  },
  data: async () => {
    const db = await checkDatabase();
    const chat = useChat.getState();
    return result(
      db.integrity === 'ok',
      `versión ${db.version} · integridad ${db.integrity} · ${chat.conversations.length} conversaciones · ${chat.items.length} notas y tareas`,
      `copias previas: ${db.copies.length ? db.copies.join(', ') : 'ninguna (no ha hecho falta)'}`,
    );
  },
  permissions: async (c) => {
    const permissions = parseFull(await fullDiagnostics(1))?.permissions ?? {};
    const missing = Object.entries(permissions).filter(([, granted]) => !granted).map(([name]) => name);
    return result(missing.length ? null : true, missing.length ? `sin conceder: ${missing.join(', ')}` : 'todos concedidos', `${c.index.length} contactos a la vista`);
  },
  selfTest: async () => result(true, 'esta ejecución'),
  stream: async (c) => {
    if (!hasModel(c.model)) return result(false, 'no está el archivo del modelo');
    const g = await generate(c.model, [{ role: 'user', content: 'Di en una frase qué eres.' }], 24);
    const live = g.firstMs !== null && g.tokens >= 5 && g.firstMs < g.ms * 0.8;
    return result(live, `${speed(g)} · ${live ? 'llega en directo' : 'NO llega en directo'}`);
  },
  reuse: async (c) => {
    const loaded = isLoadedLlama(c.model, contextTokens(modelById(c.model), false));
    const g = await generate(c.model, ask(c.model, 'Di hola.'), 8);
    return result(loaded && g.tokens > 0, `${loaded ? 'seguía cargado' : 'NO seguía cargado'} · ${speed(g)}`);
  },
  stop: async (c) => {
    const g = await generate(c.model, ask(c.model, 'Cuenta con detalle la historia de la computación.'), 8);
    return result(!!g.text && g.stopMs < 3000, `parada a los ${g.tokens} fragmentos en ${g.stopMs} ms · ${g.text ? 'quedó texto' : 'sin texto'}`);
  },
  markdown: async () => {
    const blocks = parseBlocks('## Título\n\nUna *palabra* en cursiva.');
    const ok = blocks[0]?.kind === 'heading' && blocks[1]?.kind === 'para' && parseInline(blocks[1].text).some((x) => x.kind === 'italic');
    return result(ok, ok ? 'el lector reconoce título y cursiva' : 'el lector no reconoce el formato');
  },
  dory: () => heavy('dory-4b', 'Hola, ¿qué puedes hacer?'),
  nemotron: () => heavy('nemotron-nano-4b', 'Dame un script para renombrar archivos.'),
  calendar: async () => {
    const x = JSON.parse(await calendarSummary()) as { total: number; writable: number; visible: number };
    return result(x.visible > 0, `${x.total} calendarios · ${x.writable} con escritura · ${x.visible} visibles`);
  },
  web: async (c) => {
    const results = await searchDuckDuckGo('Linux');
    const first = ask(c.model, `${webContext(results, new Date())}\n\nPregunta: ¿Qué es Linux?`);
    const one = await generate(c.model, first, 32);
    const two = await generate(c.model, [...first, { role: 'assistant', content: one.text }, { role: 'user', content: '¿Y para qué sirve?' }], 24);
    return result(results.length > 0 && one.tokens > 0 && two.tokens > 0, `${results.length} resultados · respuesta y turno siguiente sin cierre (${two.tokens} fragmentos)`);
  },
  ownWords: async (c) => {
    const question = 'cuáles son los comandos más usados de Linux';
    const results = await searchDuckDuckGo(question);
    const g = await generate(c.model, ask(c.model, `${webContext(results, new Date())}\n\nPregunta: ${question}`), 150);
    const lists = listsResults(g.text, results);
    return result(!!g.text.trim() && !lists, `${lists ? 'enumera los resultados' : 'no enumera los resultados'} · ${speed(g)}`, `«${preview(g.text, 400)}»`);
  },
  cloudNoKey: async () => {
    const cloud = createCloudProvider(
      async () => {
        throw new Error('no debía salir a la red');
      },
      async () => null,
    );
    try {
      const options = { modelId: CLOUD_DEFAULT_ID, mode: 'general' as const, deep: false, contextTokens: 1024 };
      for await (const _ of cloud.stream([{ role: 'user', content: 'hola' }], options)) break;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return result(message.startsWith('Falta la clave'), message);
    }
    return result(false, 'no avisó');
  },
  tts: async () => {
    const ok = await spanishVoiceAvailable();
    return result(ok, ok ? 'hay voz del sistema en español' : 'no hay voz en español');
  },
  voiceName: async (c) =>
    c.contact
      ? transcribe(c.contact, (heard) => {
          const ok = reaches(c, heard);
          return { ok, note: ok ? 'lleva al contacto' : 'no lleva al contacto' };
        })
      : result(null, 'no hay un contacto con teléfono para probar'),
  voiceCall: async (c) =>
    c.contact
      ? transcribe(`Llama a ${c.contact}`, (heard) => {
          const route = parseRoute(heard, new Date());
          const ok = route?.kind === 'action' && route.action.type === 'call' && reaches(c, route.action.name);
          return { ok, note: ok ? 'llamada al contacto' : 'no reconoce la llamada o el nombre' };
        })
      : result(null, 'no hay un contacto con teléfono para probar'),
  voiceDentist: () =>
    transcribe('Agenda dentista mañana a las diez.', (heard) => {
      const route = parseRoute(heard, new Date());
      const title = route?.kind === 'action' && route.action.type === 'event' ? route.action.title : null;
      return { ok: !!title && fold(title) === 'dentista', note: `título «${title ?? '-'}» · «${heard}»` };
    }),
  voiceWords: () => said('El niño realiza la tarea para el colegio pasado mañana.', 1),
  voiceLong: () =>
    said(
      'Mañana por la tarde tengo que pasar por la farmacia antes de ir a buscar a los niños. También quiero comprar leche, huevos y pan integral para el desayuno.',
      0.9,
    ),
  toggleTexts: async () => {
    const settings = useSettings.getState();
    if (settings.diagTexts) return result(null, '«Incluir textos» está encendido: no lo toco (apagarlo borraría tus textos)');
    const marker = `marca-autoprueba-${Date.now()}`;
    let on = false;
    try {
      settings.setDiagTexts(true);
      diagText('enviado', marker);
      on = !!parseFull(await fullDiagnostics(1))?.texts?.includes(marker);
    } finally {
      useSettings.getState().setDiagTexts(false);
      clearDiagTexts();
    }
    const off = !parseFull(await fullDiagnostics(1))?.texts?.includes(marker);
    return result(on && off, `encendido ${on ? 'guarda' : 'NO guarda'} · al apagar ${off ? 'se borra' : 'NO se borra'}`);
  },
  fullReport: async () => {
    const report = await collectFullReport();
    return result(!!report, report ? `${report.split('\n').length} líneas` : 'no se pudo generar');
  },
};

async function runSteps(steps: Step[], c: Context, deps: SimDeps): Promise<ItemResult> {
  const oks: (boolean | null)[] = [];
  const lines: string[] = [];
  for (const step of steps) {
    if (needsContact(step) && !c.contact) {
      oks.push(null);
      lines.push(`${step.line}: no hay un contacto con teléfono para probar`);
      continue;
    }
    const outcome = await simulateStep(step, needsContact(step) ? c.contact : null, c.model, deps);
    const ok = passes(step, outcome);
    oks.push(ok);
    lines.push(`${ok === false ? '✗ ' : ''}${step.line} → ${outcome.kind}: ${outcome.detail}`);
  }
  return { ok: combine(oks), lines };
}

async function runItem(item: Item, c: Context, deps: SimDeps, done: Map<CheckKey, ItemResult>): Promise<ItemResult> {
  const parts: ItemResult[] = [];
  try {
    const key = item.auto?.check;
    if (key) {
      const part = done.get(key) ?? (await CHECKS[key](c));
      done.set(key, part);
      parts.push(part);
    }
    if (item.auto?.steps) parts.push(await runSteps(parseScript(item.auto.steps), c, deps));
  } catch (e) {
    parts.push(result(false, redact(errorSummary(e), c.contact)));
  }
  return { ok: combine(parts.map((p) => p.ok)), lines: parts.flatMap((p) => p.lines) };
}

/** Rellena `run.auto` y `run.custom`; `onUpdate` recibe una copia tras cada paso. */
export async function runSelfTest(run: SelfTestRun, onUpdate: (run: SelfTestRun, current: string) => void): Promise<void> {
  const model = testModel();
  const index = await contactIndex()
    .then((json) => JSON.parse(json) as ContactEntry[])
    .catch(() => [] as ContactEntry[]);
  const usable = (x: ContactEntry) => !!x.phone && x.name.length >= 4;
  const contact = (index.find((x) => x.starred && usable(x)) ?? index.find(usable))?.name ?? null;
  const context: Context = { model, index, contact };
  const deps: SimDeps = {
    contacts: async (name) => {
      const found = searchContactIndex(name, index);
      return found.length ? (JSON.parse(await contactDetails(found.map((x) => x.id))) as PhoneContact[]) : [];
    },
    generate: (messages, maxTokens) => generate(model, messages, maxTokens),
    search: (query) => searchDuckDuckGo(query),
    now: () => new Date(),
  };
  diag('autoprueba', 'inicio', { modelo: model });

  const items = GROUPS.flatMap((g) => g.ids.map(itemById)).filter((item) => item.auto);
  const isHeavy = (item: Item) => !!item.auto?.check && HEAVY.has(item.auto.check);
  const ordered = [...items.filter((i) => !isHeavy(i)), ...items.filter(isHeavy)];
  const custom = hasAllFilesAccess() ? parseScript(await readTextFile(SCRIPT_PATH).catch(() => '')) : [];
  const total = ordered.length + custom.length;
  const done = new Map<CheckKey, ItemResult>();
  let current = run;
  let n = 0;
  const light = ordered.filter((i) => !isHeavy(i)).length;

  const runCustom = async () => {
    for (const step of custom) {
      onUpdate(current, `${++n}/${total} · ${step.line}`);
      const r = await runSteps([step], context, deps);
      current = { ...current, custom: [...current.custom, r] };
    }
  };
  for (const [i, item] of ordered.entries()) {
    if (i === light) await runCustom();
    onUpdate(current, `${++n}/${total} · ${item.id}. ${item.title}`);
    current = { ...current, auto: { ...current.auto, [item.id]: await runItem(item, context, deps, done) } };
  }
  if (light === ordered.length) await runCustom();
  onUpdate(current, '');
  diag('autoprueba', 'fin', { fallan: Object.values(current.auto).filter((x) => x.ok === false).length });
}
