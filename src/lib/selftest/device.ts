/**
 * Autoprueba en el teléfono (P38–P40): recorre las casillas que la app puede comprobar sola y las frases en simulación.
 * Usa conversaciones, una nota y un evento de prueba que borra, y al final abre Reloj, Calendario y marcador (con 000, sin
 * llamar): elegido por el usuario el 2026-11-29.
 */
import { router } from 'expo-router';
import { AppState, Platform } from 'react-native';
import { CLOUD_DEFAULT_ID, contextTokens, modelById } from '@/data/models';
import { checkDatabase } from '@/db/vault';
import type { ContactEntry } from '@/lib/assistant/contact-search';
import { hasStrongContact, searchContactIndex } from '@/lib/assistant/contact-search';
import { parseRoute } from '@/lib/assistant/intents';
import type { PhoneContact, SavedEvent } from '@/lib/assistant/run';
import { APP_BUILD } from '@/lib/app-build';
import { activateNativeLlama, confirmAction, currentAgent, revertAction, send, setProvider, stop } from '@/lib/engine';
import { describeDevice, parseDeviceStatus } from '@/lib/bench';
import { diag, diagText, recentEvents } from '@/lib/diag-log';
import { collectFullReport } from '@/lib/diag-collect';
import { parseFull, stamp } from '@/lib/full-report';
import { errorSummary } from '@/lib/log';
import { SHARED_MODELS_DIR, plainPath } from '@/lib/model-files';
import { OCR_QUESTION } from '@/lib/vision';
import { VISION_TEST_PNG_BASE64, VISION_TEST_WORDS } from './vision-image';
import { CONDITIONS, sampleFile, sampleId } from './samples';
import { CONTACT_FILE, SAMPLES_DIR } from './samples-dir';
import { locateMmproj, locateModel } from '@/lib/native';
import { systemPrompt } from '@/lib/system-prompt';
import { dictationModel, dictationName, LARGE_VOICE_MODEL, VOICE_MODEL, voiceModelInstalled, voiceModelPath } from '@/lib/voice/model';
import { dictationInstalled, dictationModelDir } from '@/lib/voice/dictation-models';
import { DICTATION_MODELS } from '@/data/dictation';
import { editDistance, refineTranscript } from '@/lib/voice/refine';
import { Directory, File, Paths } from 'expo-file-system';
import { listFolder, readText, transfer } from '@/lib/files/fs';
import { noteQuery } from '@/lib/assistant/notes-query';
import { agendaAnswer } from '@/lib/assistant/agenda';
import { groupByDay, toCalendarEvents } from '@/lib/events';
import { backlinks, linksOf } from '@/lib/note-links';
import { notesAnswer, searchNotes } from '@/lib/notes';
import { replyFrom } from '@/lib/voice/sentences';
import { createVoiceSession, type VoiceDeps, type VoicePhase } from '@/lib/voice/session';
import { appVoiceDir, appVoiceInstalled, ensureBundledVoice, pronunciationDir } from '@/lib/voice/app-voices';
import { brokenAppVoices, listSpanishVoices, spanishVoiceAvailable } from '@/lib/voice/speak';
import { APP_VOICES, BUNDLED_VOICE } from '@/data/voices';
import { cleanTranscript } from '@/lib/voice/text';
import { pickByContacts } from '@/lib/voice/names';
import { ttsLines, type TtsReport } from '@/lib/voice/voices';
import { whisperPrompt } from '@/lib/voice/vocabulary';
import { searchDuckDuckGo, webContext } from '@/lib/web-search';
import { parseBlocks, parseInline } from '@/components/markdown-parse';
import { createCloudProvider } from '@/providers/cloud';
import { describeWithLlama, isLoadedLlama, LlamaProvider } from '@/providers/llama';
import type { ProviderMessage } from '@/providers/types';
import { uid, useChat } from '@/store/chat';
import { activeModelId, useSettings } from '@/store/settings';
import {
  a11yCapture,
  a11yClick,
  a11yEnabled,
  a11yNodes,
  a11ySetText,
  a11yTap,
  addEvent,
  calendarSummary,
  deleteEvent,
  dialNumber,
  openCalendarAt,
  requestCalendarPermission,
  showAlarms,
  clearDiagTexts,
  contactDetails,
  contactIndex,
  contactNames,
  fullDiagnostics,
  hasAllFilesAccess,
  isAssistant,
  frameStats,
  readDeviceStatus,
  orbStatus,
  isWorking,
  readTextFile,
  fileSize,
  voiceSelfTest,
  ttsReport,
  voiceMeasure,
} from '@pyrohorns/llama';
import { GROUPS, itemById, type CheckKey, type Item } from './checklist';
import { combine, commandMenuShown, copyNextToMessage, fold, listsResults, mascotClearOfBar, notesBelowTermux, wordHits } from './measure';
import { useEngine } from '@/store/engine';
import { useGuide } from '@/store/guide';
import type { ItemResult, SelfTestRun } from './report';
import { needsContact, parseScript, redact, type Step } from './script';
import { passes, simulateStep, type SimDeps } from './simulate';

export const SCRIPT_PATH = `${SHARED_MODELS_DIR}/pruebas/guion.txt`;
/** Cargan modelos grandes: van al final, por si Android cierra la app (lo ya probado queda guardado). */
const HEAVY: ReadonlySet<CheckKey> = new Set<CheckKey>(['dory', 'nemotron', 'vision']);
/** Solo en la completa: pasan desde hace muchas compilaciones (P72). La visión (P77) es nueva: va también en la rápida, al final. */
const FULL_ONLY: ReadonlySet<CheckKey> = new Set<CheckKey>(['dory', 'nemotron']);
/** Sacan de la app: van los últimos y esperan a que se vuelva con «atrás». */
const OUTSIDE: ReadonlySet<CheckKey> = new Set<CheckKey>(['captures', 'clock', 'openCalendar', 'dialer']);

interface Generated {
  text: string;
  firstMs: number | null;
  ms: number;
  tokens: number;
}

interface Context {
  /** Modelo del chat (o LFM3 si es de la nube). */
  model: string;
  index: ContactEntry[];
  /** Contacto de prueba: un favorito con teléfono, o el primero que lo tenga. Su nombre no va al informe. */
  contact: string | null;
}

const result = (ok: boolean | null, ...lines: string[]): ItemResult => ({ ok, lines });

/** El único número que usa la Autoprueba (pedido por el usuario). El marcador solo lo escribe: nunca llama. */
const TEST_NUMBER = '000';

/** Abre otra app y espera a que se vuelva. true si de verdad se salió de PyroHorns. */
function visit(open: () => Promise<void>): Promise<boolean> {
  return new Promise((resolve, reject) => {
    let left = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const end = () => {
      clearTimeout(timer);
      sub.remove();
    };
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') left = true;
      else if (left) {
        end();
        resolve(true);
      }
    });
    // Si en 8 s no se ha salido de la app, es que no se abrió nada.
    timer = setTimeout(() => {
      if (left) return;
      end();
      resolve(false);
    }, 8000);
    open().catch((e) => {
      end();
      reject(e);
    });
  });
}

/** Carpeta de las capturas de esta ejecución (P45). */
let shots = '';
const capture = (name: string, delayMs: number, comeBack: boolean) =>
  a11yCapture(`${shots}/${name}.png`, delayMs, useSettings.getState().a11yEverywhere, comeBack);
const captured = (app: string) => app !== 'none' && !app.startsWith('skip:');
const seen = (app: string) =>
  app === 'none' ? 'sin captura: no se puso delante ninguna otra app' : captured(app) ? `capturada (${app})` : `sin captura: ${app.slice(5) || 'otra app'} no está entre las permitidas`;

async function opened(what: string, open: () => Promise<void>, name: string): Promise<ItemResult> {
  // Con el control automático se captura y se vuelve solo; sin él, se vuelve con «atrás».
  const auto = a11yEnabled();
  // La captura termina después de volver a la app: hay que esperarla aparte para saber qué fotografió.
  let shot: Promise<string> | null = null;
  const left = await visit(async () => {
    await open();
    if (auto) {
      shot = capture(name, 2000, true);
      await shot;
    }
  });
  const app = shot ? await (shot as Promise<string>) : null;
  const ok = left && app !== 'none';
  return result(ok, `${ok ? 'se abrió' : 'NO se abrió'} ${what}${app === null ? '' : ` · ${seen(app)}`}`);
}

/** Recorre las pantallas de la app, las captura y abre el menú. */
async function tour(): Promise<ItemResult> {
  if (!a11yEnabled()) return result(null, 'control automático apagado: actívalo en la pantalla de la Autoprueba');
  if (!hasAllFilesAccess()) return result(null, 'sin «Todo el almacenamiento» no se pueden guardar las capturas');
  const lines: string[] = [];
  let ok = true;
  const shot = async (name: string, delayMs = 1500) => {
    const app = await capture(name, delayMs, false);
    ok &&= captured(app);
    lines.push(`${name}: ${seen(app)}`);
  };
  for (const screen of ['chat', 'settings', 'models', 'cloud', 'agenda'] as const) {
    router.push(`/${screen}`);
    await shot(screen);
    if (screen === 'chat') {
      const menu = await tap('Abrir menú');
      ok &&= menu;
      if (menu) {
        await shot('menu', 900);
        await tap('Cerrar menú');
      } else lines.push('menú: no se pudo tocar');
    }
    router.back();
  }
  return result(ok, ...lines, `en ${shots.replace(`${SHARED_MODELS_DIR}/`, '')}`);
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** P99: lo que toca la Autoprueba se enseña un momento con el anillo de la guía antes de pulsarlo. */
async function tap(label: string): Promise<boolean> {
  useGuide.getState().showTap(label);
  await pause(500);
  return a11yClick(label);
}

/**
 * P97: casillas de pantalla automáticas (11, 29, 32, 45, 46) con el control por accesibilidad: abre un chat nuevo, toca o
 * escribe y lee lo que se ve. Sin el control, quedan para marcar a mano.
 */
async function onScreen(run: () => Promise<ItemResult>): Promise<ItemResult> {
  if (!a11yEnabled()) return result(null, 'control automático apagado: márcala a mano o actívalo en la pantalla de la Autoprueba');
  const chat = useChat.getState();
  const open = chat.activeId;
  router.push('/chat');
  chat.select(null);
  await pause(1200);
  try {
    return await run();
  } finally {
    await a11ySetText('Mensaje', '').catch(() => false);
    useChat.getState().select(open);
    router.back();
  }
}

const SCREEN_CHECKS = {
  atMenu: () =>
    onScreen(async () => {
      await a11ySetText('Mensaje', '@');
      await pause(700);
      const ok = commandMenuShown(a11yNodes());
      return result(ok, ok ? 'al escribir «@» sale el menú de comandos' : 'al escribir «@» no salió el menú');
    }),
  keyboardBar: () =>
    onScreen(async () => {
      await tap('Mensaje');
      await pause(1500);
      const ok = mascotClearOfBar(a11yNodes());
      return result(ok, ok === null ? 'no se encontró la barra del mensaje' : ok ? 'con el teclado, la mascota no tapa la barra' : 'la mascota tapa la barra');
    }),
  notesInMenu: () =>
    onScreen(async () => {
      if (!(await tap('Abrir menú'))) return result(false, 'no se pudo abrir el menú');
      await pause(900);
      const ok = notesBelowTermux(a11yNodes());
      await tap('Cerrar menú');
      return result(ok, ok === null ? 'no se vieron «Notas» y «Termux»' : ok ? '«Notas» está debajo de «Termux»' : '«Notas» no está debajo de «Termux»');
    }),
  compactChat: async () => {
    if (!a11yEnabled()) return result(null, 'control automático apagado: márcala a mano');
    const chat = useChat.getState();
    const open = chat.activeId;
    const id = chat.newConversation(currentAgent());
    chat.rename(id, 'Autoprueba');
    chat.addMessage(id, { id: uid(), role: 'user', content: 'Prueba de la Autoprueba', createdAt: Date.now() });
    chat.select(id);
    router.push('/chat');
    await pause(1500);
    try {
      const ok = copyNextToMessage(a11yNodes(), 'Prueba de la Autoprueba');
      return result(ok, ok === null ? 'no se vio el mensaje o su «Copiar»' : ok ? '«Copiar» junto al mensaje' : '«Copiar» lejos del mensaje');
    } finally {
      useChat.getState().select(open);
      useChat.getState().remove(id);
      router.back();
    }
  },
  noDoubleTap: () =>
    onScreen(async () => {
      const mascot = a11yNodes().find((n) => n.t === 'PyroHorns');
      if (!mascot) return result(null, 'no se vio la mascota para tocar al lado');
      await a11yTap(mascot.x + mascot.w / 2, mascot.y + mascot.h + 30, 2);
      await pause(900);
      const engine = useEngine.getState();
      const ok = !engine.listening;
      return result(ok, ok ? 'el doble toque no hizo nada' : 'el doble toque empezó a escuchar');
    }),
};

/**
 * Conversación de prueba: no cambia la que está abierta y se borra al terminar. Con un modelo de la nube elegido no se usa,
 * para no enviar nada fuera.
 */
async function scratch(run: (convId: string) => Promise<ItemResult>): Promise<ItemResult> {
  if (modelById(activeModelId(useSettings.getState())).cloud) return result(null, 'el chat está en un modelo de la nube: no se prueba');
  const chat = useChat.getState();
  const open = chat.activeId;
  const id = chat.newConversation(currentAgent());
  chat.rename(id, 'Autoprueba');
  chat.select(open);
  try {
    return await run(id);
  } finally {
    stop(id);
    useChat.getState().remove(id);
  }
}

const lastReply = (convId: string) =>
  useChat.getState().conversations.find((c) => c.id === convId)?.messages.filter((m) => m.role === 'assistant').pop();

/** Envía y detiene en cuanto la respuesta tiene `characters` letras. */
async function sendAndStop(convId: string, text: string, characters: number, web = false): Promise<void> {
  const unwatch = useChat.subscribe(() => {
    if ((lastReply(convId)?.content.length ?? 0) >= characters) stop(convId);
  });
  try {
    await send(text, convId, { web });
  } finally {
    unwatch();
  }
}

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
      if (tokens >= maxTokens) ctrl.abort();
    }
  } catch (e) {
    if (!(e instanceof Error && e.name === 'AbortError')) throw e;
  }
  return { text, firstMs, ms: Date.now() - started, tokens };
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

/**
 * El mismo audio (voz del sistema) pasa por cada modelo de dictado instalado: whisper base y grande y, desde P48,
 * Canary, Parakeet y Moonshine. Cuenta el que se usa para dictar.
 */
/** Contacto que el usuario nombró al grabar (P62); su nombre no va al informe. */
let recordedContact: string | null = null;
/** Lo que el usuario escribió en «Grabar frases» (puede ser más corto que el nombre del contacto). */
let typedContact: string | null = null;

async function transcribe(phrase: string, judge: (heard: string) => { ok: boolean; note: string }): Promise<ItemResult> {
  if (!voiceModelInstalled()) return result(null, 'modelo de voz sin instalar');
  const models = [
    { name: 'base', path: voiceModelPath(VOICE_MODEL) },
    ...(voiceModelInstalled(LARGE_VOICE_MODEL) ? [{ name: 'small', path: voiceModelPath(LARGE_VOICE_MODEL) }] : []),
    ...DICTATION_MODELS.filter((m) => dictationInstalled(m.id)).map((m) => ({ name: m.id, path: dictationModelDir(m.id) })),
  ];
  // P62: con grabaciones del usuario se prueban las dos (silencio y ruido); sin ellas, la voz sintética del teléfono.
  const id = sampleId(phrase, recordedContact);
  const recorded = id
    ? CONDITIONS.map((c) => ({ input: sampleFile(SAMPLES_DIR, id, c.key), label: c.heard })).filter((x) => fileSize(x.input) > 44)
    : [];
  if (!recorded.length) return heardBy(phrase, models, judge);
  const parts: ItemResult[] = [];
  for (const r of recorded) {
    const part = await heardBy(r.input, models, judge);
    parts.push({ ok: part.ok, lines: [`${r.label}:`, ...part.lines] });
  }
  const ok = parts.some((p) => p.ok === false) ? false : parts.every((p) => p.ok) ? true : null;
  return result(ok, ...parts.flatMap((p) => p.lines));
}

/** Transcribe una frase (sintetizada) o una grabación (ruta .wav) con cada modelo de dictado. */
async function heardBy(input: string, models: { name: string; path: string }[], judge: (heard: string) => { ok: boolean; note: string }): Promise<ItemResult> {
  const names = await contactNames(25).catch(() => [] as string[]);
  const out = JSON.parse(await voiceSelfTest(input, models.map((m) => m.path), 4, whisperPrompt(names))) as {
    seconds: number;
    engine?: string;
    /** La grabación no tenía voz: no se transcribió, como al dictar. */
    gated?: boolean;
    results: { text: string; transcribeMs: number; error?: string }[];
  };
  const used = dictationName();
  let ok: boolean | null = null;
  // Canary, Parakeet y Moonshine repasan los nombres con whisper base, como al dictar (P48).
  const index = await contactIndex()
    .then((json) => JSON.parse(json) as ContactEntry[])
    .catch(() => [] as ContactEntry[]);
  const has = (name: string) => hasStrongContact(name, index);
  const base = cleanTranscript(out.results[0]!.text);
  const lines = models.map((m, i) => {
    const r = out.results[i]!;
    const own = cleanTranscript(r.text);
    const heard = i > 0 && DICTATION_MODELS.some((d) => d.id === m.name) ? pickByContacts(own, base, has) : own;
    const verdict = judge(heard ? refineTranscript(heard).text : '');
    if (m.name === used) ok = verdict.ok;
    // whisper recibe los favoritos como pista y podría colar uno en lo oído: no va al informe (S9).
    const note = [...names, recordedContact ?? ''].reduce((text, name) => redact(text, name), r.error ? `error: ${r.error}` : verdict.note);
    return `${m.name}${m.name === used ? ' (en uso)' : ''}: ${verdict.ok ? 'bien' : 'mal'} · ${r.transcribeMs} ms${heard !== own ? ' + nombre repasado con whisper' : ''} · ${note}`;
  });
  if (out.gated) lines.push('sin voz en la grabación: no se transcribe (como en la app)');
  return result(ok, ...lines, `audio de ${out.seconds.toFixed(1)} s · whisper ${out.engine === 'rapida' ? 'rápido (dotprod)' : (out.engine ?? '?')}`);
}

const said = (phrase: string, minimum: number) =>
  transcribe(phrase, (heard) => {
    const { hits, total } = wordHits(phrase, heard);
    return { ok: hits >= total * minimum, note: `${hits}/${total} palabras · «${heard}»` };
  });

const letters = (s: string) => fold(s).replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();

/** Parecido de letras (0–1) entre lo oído y lo que el usuario escribió o el nombre del contacto. */
const similarity = (a: string, b: string) => {
  const x = letters(a);
  const y = letters(b);
  return 1 - editDistance(x, y) / Math.max(x.length, y.length, 1);
};

/** Qué se oyó respecto del nombre, sin repetir ninguno de los dos (S9): palabras y porcentaje de letras. */
function likeness(heard: string, name: string, typed: string | null): string {
  const words = (s: string) => (letters(s) ? letters(s).split(' ').length : 0);
  const base = `oyó ${words(heard)} palabras; el contacto tiene ${words(name)}`;
  return typed ? `${base}; parecido ${Math.round(100 * similarity(heard, typed))} % con lo que escribiste` : `${base}; parecido ${Math.round(100 * similarity(heard, name))} %`;
}

/**
 * Con grabaciones (P62) el usuario dijo el nombre que escribió, que puede ser más corto que el contacto entero. Si lo oído se
 * parece a eso, el dictado acertó aunque haya varios contactos con ese comienzo y la búsqueda no deje primero al elegido.
 */
const heardAsTyped = (heard: string) => !!typedContact && similarity(heard, typedContact) >= 0.8;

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
    // Con el móvil caliente o en ahorro de batería todo va más lento: se anota para poder compararlo.
    return result(live, `${speed(g)} · ${live ? 'llega en directo' : 'NO llega en directo'}`, describeDevice(parseDeviceStatus(readDeviceStatus())));
  },
  reuse: async (c) => {
    const loaded = isLoadedLlama(c.model, contextTokens(modelById(c.model), false));
    const g = await generate(c.model, ask(c.model, 'Di hola.'), 8);
    return result(loaded && g.tokens > 0, `${loaded ? 'seguía cargado' : 'NO seguía cargado'} · ${speed(g)}`);
  },
  stop: () =>
    scratch(async (id) => {
      await sendAndStop(id, 'Cuéntame con detalle la historia de la computación.', 40);
      const reply = lastReply(id);
      const ok = reply?.status === 'stopped' && reply.content.length >= 40;
      return result(ok, `en el chat: estado «${reply?.status ?? '-'}» · se conservan ${reply?.content.length ?? 0} letras`);
    }),
  // F28-2: crea un evento en la agenda propia, lo lee como lo haría el asistente («¿qué tengo mañana?») y lo borra.
  // P77: ve la imagen incluida («PYRO 2026») con Qwen3-VL (MiniCPM-V no devolvió texto en la 244) o MiniCPM-V si están en el teléfono con su complemento, y la transcribe.
  vision: async () => {
    const model = ['qwen3-vl-4b-q4', 'minicpm-v-1b'].map((id) => modelById(id)).find((m) => hasModel(m.id) && locateMmproj(m));
    if (!model) return result(null, 'no hay un modelo de visión con su complemento (mmproj) en el teléfono: no se prueba');
    const mmproj = locateMmproj(model)!;
    const file = new File(Paths.cache, `autoprueba-vision-${Date.now()}.png`);
    try {
      file.create({ overwrite: true });
      await file.write(Uint8Array.from(atob(VISION_TEST_PNG_BASE64), (ch) => ch.charCodeAt(0)));
      const started = Date.now();
      const text = await describeWithLlama({ modelId: model.id, contextTokens: contextTokens(model, false) }, mmproj, plainPath(file.uri), OCR_QUESTION, 64);
      const seen = fold(text);
      const missing = VISION_TEST_WORDS.filter((w) => !seen.includes(w));
      return result(missing.length === 0, `${model.name}: ${missing.length === 0 ? 'leyó el texto de la imagen' : `NO leyó ${missing.join(', ')}`} · ${((Date.now() - started) / 1000).toFixed(1)} s`, `«${preview(text)}»`);
    } finally {
      try {
        file.delete();
      } catch {
        // ya no estaba
      }
    }
  },
  agendaOwn: async () => {
    const chat = useChat.getState();
    const marker = `autoprueba${Date.now()}`;
    const id = uid();
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(10, 0, 0, 0);
    const dayStart = new Date(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate()).getTime();
    try {
      chat.saveEvent({ id, title: `Evento ${marker}`, start: tomorrow.getTime(), end: tomorrow.getTime() + 3_600_000, createdAt: Date.now() });
      const events = useChat.getState().events;
      const answer = agendaAnswer({ from: dayStart, to: dayStart + 86_400_000, label: 'Mañana' }, toCalendarEvents(events));
      const read = answer.includes(marker);
      const listed = groupByDay(events, new Date()).some((g) => g.events.some((e) => e.id === id));
      chat.removeEvent(id);
      const gone = !useChat.getState().events.some((e) => e.id === id);
      return result(read && listed && gone, `el asistente lo lee ${read ? 'bien' : 'MAL'} · sale en la agenda ${listed ? 'bien' : 'MAL'} · borrado ${gone ? 'bien' : 'MAL'}`);
    } finally {
      if (useChat.getState().events.some((e) => e.id === id)) useChat.getState().removeEvent(id);
    }
  },
  // P29-F1: en una carpeta de pruebas de la caché (con rutas normales; con el selector del sistema se usa la misma API), lista, lee,
  // copia sin pisar («(2)»), mueve (el original desaparece) y borra. Elegir una carpeta del sistema es a mano (casilla 99).
  files: async () => {
    const base = new Directory(Paths.cache, `autoprueba-archivos-${Date.now()}`);
    try {
      base.create();
      const from = new Directory(base, 'origen');
      const to = new Directory(base, 'destino');
      from.create();
      to.create();
      const source = new File(from, 'prueba.txt');
      source.create();
      await source.write('hola archivos');
      const listed = listFolder(from.uri).map((e) => e.name).join() === 'prueba.txt';
      const first = await transfer('copy', source.uri, to.uri);
      const second = await transfer('copy', source.uri, to.uri);
      const read = (await readText(new File(to, first).uri)) === 'hola archivos';
      const third = await transfer('move', source.uri, to.uri);
      const gone = !new File(from, 'prueba.txt').exists;
      const names = [first, second, third].join();
      const ok = listed && read && gone && names === 'prueba.txt,prueba (2).txt,prueba (3).txt';
      return result(ok, `lista ${listed ? 'bien' : 'MAL'} · lee ${read ? 'bien' : 'MAL'} · copia sin pisar ${names === 'prueba.txt,prueba (2).txt,prueba (3).txt' ? 'bien' : 'MAL'} · mover ${gone ? 'bien' : 'MAL'}`);
    } finally {
      try {
        base.delete();
      } catch {
        // ya no estaba
      }
    }
  },
  // F28-1 + P30-1: crea una nota con título, la encuentra por el buscador y por «busca en mis notas», la edita y la borra.
  notes: async () => {
    const chat = useChat.getState();
    const marker = `autoprueba${Date.now()}`;
    const id = uid();
    const lines: string[] = [];
    try {
      chat.saveItem({ id, kind: 'note', title: 'Nota de la autoprueba', text: `texto con ${marker} para buscar`, createdAt: Date.now(), updatedAt: Date.now() });
      const stored = () => useChat.getState().items;
      const byBox = searchNotes(stored(), marker).length === 1;
      const ask = noteQuery(`busca en mis notas ${marker}`);
      const answered = ask !== null && notesAnswer(ask, stored()).includes('Nota de la autoprueba');
      chat.saveItem({ ...stored().find((i) => i.id === id)!, text: `texto cambiado ${marker}x`, updatedAt: Date.now() });
      const edited = stored().find((i) => i.id === id)?.text.includes('cambiado') === true && searchNotes(stored(), `${marker}x`).length === 1;
      lines.push(`buscador ${byBox ? 'bien' : 'NO encuentra'} · «busca en mis notas» ${answered ? 'bien' : 'NO responde'} · edición ${edited ? 'bien' : 'NO se guarda'}`);
      chat.removeItem(id);
      const gone = !stored().some((i) => i.id === id);
      lines.push(`borrada ${gone ? 'bien' : 'NO'}`);
      // F28-3: una segunda nota que enlaza a la primera con [[título]] aparece como retroenlace.
      const first = uid();
      const second = uid();
      chat.saveItem({ id: first, kind: 'note', title: `Destino ${marker}`, text: 'a donde se enlaza', createdAt: Date.now() });
      chat.saveItem({ id: second, kind: 'note', text: `Origen con [[Destino ${marker}]] y [[No existe ${marker}]]`, createdAt: Date.now() });
      let linked = false;
      try {
        const all = useChat.getState().items;
        const target = all.find((i) => i.id === first)!;
        const origin = all.find((i) => i.id === second)!;
        linked = backlinks(all, target).some((i) => i.id === second) && linksOf(all, origin).resolved.some((i) => i.id === first) && linksOf(all, origin).missing.length === 1;
      } finally {
        chat.removeItem(first);
        chat.removeItem(second);
      }
      lines.push(`enlaces y retroenlaces ${linked ? 'bien' : 'MAL'}`);
      return result(byBox && answered && edited && gone && linked, ...lines);
    } finally {
      if (useChat.getState().items.some((i) => i.id === id)) useChat.getState().removeItem(id);
    }
  },
  note: () =>
    scratch(async (id) => {
      if (useSettings.getState().assistant === 'off') return result(null, 'el asistente está apagado');
      await send('anota nota de la autoprueba', id);
      let reply = lastReply(id);
      let call = reply?.toolCalls?.[0];
      if (reply && call?.status === 'pending') {
        await confirmAction(id, reply.id, call.id);
        reply = lastReply(id);
        call = reply?.toolCalls?.[0];
      }
      const ref = call?.ref;
      const saved = !!ref && useChat.getState().items.some((i) => i.id === ref);
      if (reply && call) await revertAction(id, reply.id, call.id);
      const removed = !!ref && !useChat.getState().items.some((i) => i.id === ref);
      return result(saved && removed, `nota ${saved ? 'guardada' : 'NO guardada'} y ${removed ? 'deshecha' : 'NO deshecha'}`);
    }),
  proposalWaits: () =>
    scratch(async (id) => {
      if (useSettings.getState().assistant !== 'auto') return result(null, 'solo se comprueba con el asistente en Automático');
      // Un «modelo» fijo que propone un evento: así no depende de lo que se le ocurra al modelo real.
      setProvider({
        id: 'autoprueba',
        async *stream() {
          const day = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
          yield { type: 'token' as const, text: '```accion\ntipo: evento\ntitulo: Reunión de prueba\ninicio: ' + day + ' 10:00\n```' };
          yield { type: 'done' as const };
        },
      });
      try {
        await send('necesito que organices una reunión con el equipo el viernes', id);
      } finally {
        activateNativeLlama();
      }
      // P89: en Automático el evento del modelo se crea solo; la prueba lo deshace al momento para no dejarlo en tu calendario.
      const reply = lastReply(id);
      const call = reply?.toolCalls?.find((x) => x.name === 'event');
      const made = call?.status === 'done';
      if (made && reply) await revertAction(id, reply.id, call.id);
      const undone = lastReply(id)?.toolCalls?.find((x) => x.name === 'event')?.status === 'undone';
      return result(made && undone, `evento propuesto: ${call ? (made ? (undone ? 'se creó solo y se deshizo' : 'se creó solo, pero NO se deshizo: bórralo a mano') : call.status) : 'no se reconoció'}`);
    }),
  webChat: () =>
    scratch(async (id) => {
      await sendAndStop(id, '¿Qué es Linux?', 60, true);
      const reply = lastReply(id);
      const sources = reply?.web?.sources?.length ?? 0;
      // El turno siguiente a una búsqueda es el que llegó a cerrar la app.
      await sendAndStop(id, '¿Y para qué sirve?', 20);
      const next = lastReply(id);
      const ok = sources > 0 && !!reply?.content && !!next?.content && next.status !== 'error';
      return result(ok, `en el chat: ${sources} fuentes · respuesta de ${reply?.content.length ?? 0} letras · turno siguiente ${next?.content ? 'sin cierre' : 'sin respuesta'}`);
    }),
  voiceLoop: () =>
    scratch(async (id) => {
      // El ciclo del modo de voz con el modelo real; el micrófono y la lectura son de mentira.
      const phases: VoicePhase[] = [];
      let listens = 0;
      let count = 0;
      let firstSaidAt = 0;
      let answeredAt = 0;
      let said = 0;
      let again!: () => void;
      const listenedAgain = new Promise<void>((resolve) => (again = resolve));
      let session: ReturnType<typeof createVoiceSession> | null = null;
      const deps: VoiceDeps = {
        listen: () => {
          if (++listens > 1) {
            again();
            return new Promise(() => {});
          }
          session?.recorded();
          return Promise.resolve({ text: 'Cuéntame un chiste largo con varias frases.' });
        },
        stopMic: () => {},
        discardMic: () => {},
        async send(text) {
          count = useChat.getState().conversations.find((x) => x.id === id)?.messages.length ?? 0;
          await send(text, id);
          answeredAt = Date.now();
        },
        reply: () => {
          const conv = useChat.getState().conversations.find((x) => x.id === id);
          return conv ? replyFrom(conv.messages, count) : null;
        },
        watch: (onChange) => useChat.subscribe(onChange),
        say: (_, done) => {
          said++;
          firstSaidAt ||= Date.now();
          done();
        },
        hush: () => {},
        cancel: () => stop(id),
        foreground: () => Promise.resolve(),
      };
      let failure = '';
      session = createVoiceSession(deps, (patch) => {
        if (patch.phase) phases.push(patch.phase);
        if (patch.error) {
          failure = patch.error;
          again();
        }
      });
      session.start();
      await listenedAgain;
      session.close();
      const cycle = (['listening', 'transcribing', 'thinking', 'speaking'] as const).every((p) => phases.includes(p)) && listens > 1;
      const early = said > 1 ? firstSaidAt < answeredAt : null;
      return result(
        failure || !cycle || early === false ? false : early,
        failure || `ciclo ${cycle ? 'completo y vuelve a escuchar' : 'incompleto'} · ${said} frases · ${early === null ? 'una sola frase: no se puede medir' : early ? 'empieza a leer antes de terminar' : 'lee solo al terminar'}`,
      );
    }),
  noVoice: () =>
    transcribe('', (heard) => ({ ok: !heard, note: heard ? `con música oyó «${heard}»` : 'con música sin voz no escribe nada' })),
  orb: async () => {
    const lines = orbStatus().split('\n').filter(Boolean);
    if (!lines.length) return result(null, 'el orbe aún no se ha dibujado: abre el chat y vuelve a ejecutar');
    return result(lines.every((l) => l.startsWith('bien')) ? true : lines.some((l) => !l.startsWith('bien')) ? false : null, ...lines);
  },
  frames: async () => {
    const x = JSON.parse(frameStats()) as { frames: number; slow: number; p90: number; worst: number };
    const share = x.frames ? (100 * x.slow) / x.frames : 0;
    // P48: por pantalla, con el peor fotograma de cada una (lo registra el cambio de pantalla).
    const screens = new Map<string, { frames: number; slow: number; worst: number }>();
    for (const line of recentEvents()) {
      if (!line.startsWith('pantalla fluidez ')) continue;
      const f = Object.fromEntries(line.split(' ').slice(2).map((kv) => kv.split('=') as [string, string]));
      const s = screens.get(f.pantalla!) ?? { frames: 0, slow: 0, worst: 0 };
      screens.set(f.pantalla!, { frames: s.frames + Number(f.imagenes), slow: s.slow + Number(f.lentas), worst: Math.max(s.worst, Number(f.peor)) });
    }
    // La pantalla de la Autoprueba no cuenta: mientras corre carga modelos y transcribe, y sus tirones no son los de la app (Autoprueba 296).
    const used = [...screens].filter(([path]) => path !== '/autoprueba');
    const usedFrames = used.reduce((t, [, s]) => t + s.frames, 0);
    const usedShare = usedFrames ? (100 * used.reduce((t, [, s]) => t + s.slow, 0)) / usedFrames : share;
    const perScreen = [...screens]
      .sort((a, b) => b[1].worst - a[1].worst)
      .map(([path, s]) => `${path}: ${s.frames} imágenes · ${s.slow} lentas · peor ${s.worst >= 100 ? '100 ms o más' : `${s.worst} ms`}`);
    return result(
      x.frames < 100 ? null : usedShare < 10,
      `${usedFrames || x.frames} imágenes en las pantallas de la app (sin la Autoprueba) · ${usedShare.toFixed(1)} % lentas (más de 32 ms) · en total 9 de cada 10 en ${x.p90} ms o menos · peor ${x.worst} ms`,
      ...(perScreen.length ? perScreen : ['sin datos por pantalla todavía: recorre la app antes de la Autoprueba']),
    );
  },
  workService: async () => {
    const ok = isWorking();
    return result(ok, ok ? 'el servicio en primer plano está en marcha' : 'el servicio en primer plano NO está en marcha');
  },
  assistant: async () => {
    const held = isAssistant();
    return result(held ? true : null, held ? 'PyroHorns es el asistente del teléfono' : 'PyroHorns no está elegido como asistente del teléfono');
  },
  voiceLarge: async () => {
    if (!voiceModelInstalled(LARGE_VOICE_MODEL)) return result(null, 'modelo grande sin instalar');
    const phrase = 'Mañana tengo una reunión con el equipo.';
    const out = JSON.parse(await voiceSelfTest(phrase, [voiceModelPath(LARGE_VOICE_MODEL)], 4, whisperPrompt([]))) as {
      results: { text: string; transcribeMs: number }[];
    };
    const r = out.results[0]!;
    const { hits, total } = wordHits(phrase, r.text);
    return result(hits === total, `instalado · ${hits}/${total} palabras en ${r.transcribeMs} ms · ${dictationModel() === LARGE_VOICE_MODEL ? 'activado' : 'sin activar'}`);
  },
  markdown: async () => {
    const blocks = parseBlocks('## Título\n\nUna *palabra* en cursiva.');
    const ok = blocks[0]?.kind === 'heading' && blocks[1]?.kind === 'para' && parseInline(blocks[1].text).some((x) => x.kind === 'italic');
    return result(ok, ok ? 'el lector reconoce título y cursiva' : 'el lector no reconoce el formato');
  },
  dory: () => heavy('dory-4b', 'Hola, ¿qué puedes hacer?'),
  nemotron: () => heavy('nemotron-nano-4b', 'Dame un script para renombrar archivos.'),
  calendarEvent: async () => {
    const x = JSON.parse(await calendarSummary()) as { total: number; writable: number; visible: number };
    const summary = `${x.total} calendarios · ${x.writable} con escritura · ${x.visible} visibles`;
    if (!(await requestCalendarPermission())) return result(null, summary, 'sin permiso de calendario');
    // Un año adelante: ni su aviso suena antes de borrarlo.
    const start = new Date();
    start.setFullYear(start.getFullYear() + 1);
    start.setHours(10, 0, 0, 0);
    const saved = JSON.parse(await addEvent('Autoprueba PyroHorns (se borra)', start.getTime(), start.getTime() + 15 * 60_000)) as SavedEvent;
    const removed = await deleteEvent(saved.id).then(
      () => true,
      () => false,
    );
    return result(
      saved.visible && removed,
      `evento de prueba guardado en «${saved.calendar}»${saved.visible ? '' : ' (calendario oculto)'} y ${removed ? 'borrado' : 'NO borrado: bórralo a mano (dentro de un año)'}`,
      summary,
    );
  },
  clock: () => opened('Reloj (lista de alarmas, sin crear ninguna)', showAlarms, 'reloj'),
  openCalendar: () => opened('Calendario en el 17 de septiembre', () => openCalendarAt(new Date(new Date().getFullYear(), 8, 17, 12).getTime()), 'calendario'),
  dialer: () => opened(`marcador con ${TEST_NUMBER}, sin llamar`, () => dialNumber(TEST_NUMBER), 'marcador'),
  captures: () => tour(),
  ...SCREEN_CHECKS,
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
    const system = await spanishVoiceAvailable();
    const voices = await listSpanishVoices();
    const { speechVoice, speechRate, speechPitch } = useSettings.getState();
    const phrase = 'Hola, soy PyroHorns. Así suena mi voz.';
    // P47: cada voz de PyroHorns instalada genera la frase (sin sonar); es lo que decide la casilla en el teléfono.
    const own: string[] = [];
    let ownOk = Platform.OS !== 'android';
    if (Platform.OS === 'android') {
      try {
        await ensureBundledVoice();
        for (const v of APP_VOICES.filter((x) => appVoiceInstalled(x.id))) {
          for (const sp of v.speakers) {
            // Cada voz por separado: una que falle no impide medir las demás.
            try {
              const m = JSON.parse(await voiceMeasure(appVoiceDir(v.id), pronunciationDir(), phrase, sp.sid)) as { ms: number; seconds: number };
              if (v.id === BUNDLED_VOICE) ownOk = m.seconds > 1;
              own.push(`voz de PyroHorns ${v.id} (${sp.label}): ${m.seconds.toFixed(1)} s de audio en ${m.ms} ms`);
            } catch (e) {
              if (v.id === BUNDLED_VOICE) ownOk = false;
              own.push(`voz de PyroHorns ${v.id} (${sp.label}): ${errorSummary(e)}`);
            }
          }
        }
        const broken = brokenAppVoices();
        if (broken.length) own.push(`fallaron al leer en esta sesión: ${broken.join(', ')}`);
      } catch (e) {
        ownOk = false;
        own.push(`voces de PyroHorns: ${errorSummary(e)}`);
      }
    }
    let engine: string[] = [];
    try {
      engine = ttsLines(JSON.parse(await ttsReport(phrase)) as TtsReport);
    } catch (e) {
      engine = [`no se pudo leer el motor de voz: ${errorSummary(e)}`];
    }
    return result(
      ownOk,
      ...own,
      `elegida: ${speechVoice ?? 'la incluida'} · velocidad ${speechRate} · tono ${speechPitch}`,
      `${system ? 'hay' : 'no hay'} voz del teléfono en español · ${voices.length} en la lista: ${voices.map((v) => v.id).join(', ') || '—'}`,
      ...engine,
    );
  },
  voiceName: async (c) =>
    c.contact
      ? transcribe(c.contact, (heard) => {
          const found = reaches(c, heard);
          const ok = found || heardAsTyped(heard);
          const note = found ? 'lleva al contacto' : ok ? `nombre bien oído, pero la búsqueda no deja ahí al contacto (${likeness(heard, c.contact ?? '', typedContact)})` : `no lleva al contacto (${likeness(heard, c.contact ?? '', typedContact)})`;
          return { ok, note };
        })
      : result(null, 'no hay un contacto con teléfono para probar'),
  voiceCall: async (c) =>
    c.contact
      ? transcribe(`Llama a ${c.contact}`, (heard) => {
          const route = parseRoute(heard, new Date());
          const call = route?.kind === 'action' && route.action.type === 'call' ? route.action : null;
          const found = !!call && reaches(c, call.name);
          const ok = found || (!!call && heardAsTyped(call.name));
          // Sin repetir lo oído (puede ser un nombre, S9): solo qué parte falló.
          const why = call ? `entiende la llamada, pero el nombre no lleva al contacto (${likeness(call.name, c.contact ?? '', typedContact)})` : `no entiende la orden (${heard.split(/\s+/).length} palabras; ${/^\W*llama/i.test(heard) ? 'empieza por «llama»' : 'no empieza por «llama»'})`;
          return { ok, note: found ? 'llamada al contacto' : ok ? `llamada con el nombre bien oído, pero la búsqueda no deja ahí al contacto (${likeness(call!.name, c.contact ?? '', typedContact)})` : why };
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
/** ¿Carga un modelo grande (Nemotron Nano, Dory)? Solo la prueba completa los carga: cada uno suma 4–5 GB a la memoria. */
export const isHeavyItem = (item: Item) => !!item.auto?.check && FULL_ONLY.has(item.auto.check);

export async function runSelfTest(run: SelfTestRun, onUpdate: (run: SelfTestRun, current: string) => void, full = false): Promise<void> {
  const model = testModel();
  shots = `${SHARED_MODELS_DIR}/diagnosticos/capturas-${stamp(new Date(run.at)).replace(' ', '_').replace(/:/g, '')}`;
  const index = await contactIndex()
    .then((json) => JSON.parse(json) as ContactEntry[])
    .catch(() => [] as ContactEntry[]);
  const usable = (x: ContactEntry) => !!x.phone && x.name.length >= 4;
  const typed = hasAllFilesAccess() ? (await readTextFile(CONTACT_FILE).catch(() => '')).trim() : '';
  recordedContact = (typed && searchContactIndex(typed, index)[0]?.name) || null;
  typedContact = recordedContact ? typed : null;
  const contact = recordedContact ?? (index.find((x) => x.starred && usable(x)) ?? index.find(usable))?.name ?? null;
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

  const items = GROUPS.flatMap((g) => g.ids.map(itemById)).filter((item) => item.auto && (full || !isHeavyItem(item)));
  const isIn = (set: ReadonlySet<CheckKey>, item: Item) => !!item.auto?.check && set.has(item.auto.check);
  const first = items.filter((i) => !isIn(HEAVY, i) && !isIn(OUTSIDE, i));
  const ordered = [...first, ...items.filter((i) => isIn(HEAVY, i)), ...items.filter((i) => isIn(OUTSIDE, i))];
  const custom = hasAllFilesAccess() ? parseScript(await readTextFile(SCRIPT_PATH).catch(() => '')) : [];
  const total = ordered.length + custom.length;
  const done = new Map<CheckKey, ItemResult>();
  let current = run;
  let n = 0;
  const light = first.length;

  const runCustom = async () => {
    for (const step of custom) {
      onUpdate(current, `${++n}/${total} · ${step.line}`);
      const r = await runSteps([step], context, deps);
      current = { ...current, custom: [...current.custom, r] };
    }
  };
  for (const [i, item] of ordered.entries()) {
    if (i === light) await runCustom();
    onUpdate(current, `${++n}/${total} · ${item.id}. ${item.title}${isIn(OUTSIDE, item) && !a11yEnabled() ? ' · cuando se abra, vuelve con «atrás»' : ''}`);
    current = { ...current, auto: { ...current.auto, [item.id]: await runItem(item, context, deps, done) } };
  }
  if (light === ordered.length) await runCustom();
  onUpdate(current, '');
  diag('autoprueba', 'fin', { fallan: Object.values(current.auto).filter((x) => x.ok === false).length });
}
