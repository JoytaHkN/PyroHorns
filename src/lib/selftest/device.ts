/**
 * Autoprueba en el teléfono (P38): revisa base, permisos, motor, voz, calendario, contactos e internet, y recorre el guion
 * en simulación. No llama, no crea y no abre nada.
 */
import { contextTokens, modelById } from '@/data/models';
import { checkDatabase } from '@/db/vault';
import type { ContactEntry } from '@/lib/assistant/contact-search';
import { searchContactIndex } from '@/lib/assistant/contact-search';
import type { PhoneContact } from '@/lib/assistant/run';
import { APP_BUILD } from '@/lib/app-build';
import { diag } from '@/lib/diag-log';
import { parseFull } from '@/lib/full-report';
import { errorSummary } from '@/lib/log';
import { SHARED_MODELS_DIR } from '@/lib/model-files';
import { locateModel } from '@/lib/native';
import { voiceModelInstalled, voiceModelPath } from '@/lib/voice/model';
import { spanishVoiceAvailable } from '@/lib/voice/speak';
import { whisperPrompt } from '@/lib/voice/vocabulary';
import { searchDuckDuckGo } from '@/lib/web-search';
import { LlamaProvider } from '@/providers/llama';
import { activeModelId, useSettings } from '@/store/settings';
import {
  calendarSummary,
  contactDetails,
  contactIndex,
  fullDiagnostics,
  hasAllFilesAccess,
  readTextFile,
  voiceSelfTest,
} from '@pyrohorns/llama';
import { formatSelfTest, type Check, type StepResult } from './report';
import { DEFAULT_SCRIPT, needsContact, parseScript } from './script';
import { passes, simulateStep, type Generation, type SimDeps } from './simulate';
import type { ProviderMessage } from '@/providers/types';

export const SCRIPT_PATH = `${SHARED_MODELS_DIR}/pruebas/guion.txt`;
const VOICE_PHRASE = 'Agenda dentista mañana a las diez.';

export interface Progress {
  current: string;
  checks: Check[];
  steps: StepResult[];
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** El modelo del chat; si es de la nube, LFM3 (la autoprueba es del teléfono). */
function testModel(): string {
  const id = activeModelId(useSettings.getState());
  return modelById(id).cloud ? 'lfm3-1.7b' : id;
}

async function generate(modelId: string, messages: ProviderMessage[], maxTokens: number): Promise<Generation> {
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

async function readContacts(): Promise<ContactEntry[]> {
  return JSON.parse(await contactIndex()) as ContactEntry[];
}

async function check(name: string, run: () => Promise<{ ok: boolean | null; detail: string }>): Promise<Check> {
  try {
    return { name, ...(await run()) };
  } catch (e) {
    return { name, ok: false, detail: errorSummary(e) };
  }
}

export async function runSelfTest(onProgress: (p: Progress) => void): Promise<string> {
  const checks: Check[] = [];
  const steps: StepResult[] = [];
  const modelId = testModel();
  const tell = (current: string) => onProgress({ current, checks: [...checks], steps: [...steps] });
  diag('autoprueba', 'inicio', { modelo: modelId });

  const reviews: [string, () => Promise<{ ok: boolean | null; detail: string }>][] = [
    [
      'Base de datos',
      async () => {
        const db = await checkDatabase();
        return {
          ok: db.integrity === 'ok',
          detail: `versión ${db.version} · integridad ${db.integrity} · copias previas: ${db.copies.length ? db.copies.join(', ') : 'ninguna (no ha hecho falta)'}`,
        };
      },
    ],
    [
      'Permisos',
      async () => {
        const permissions = parseFull(await fullDiagnostics(1))?.permissions ?? {};
        const missing = Object.entries(permissions).filter(([, granted]) => !granted).map(([name]) => name);
        return { ok: missing.length ? null : true, detail: missing.length ? `sin conceder: ${missing.join(', ')}` : 'todos concedidos' };
      },
    ],
    [
      `Motor (${modelById(modelId).name})`,
      async () => {
        if (!locateModel(modelById(modelId).file)) return { ok: false, detail: 'no está el archivo del modelo' };
        const g = await generate(modelId, [{ role: 'user', content: 'Di en una frase qué eres.' }], 24);
        const live = g.firstMs !== null && g.tokens >= 5 && g.firstMs < g.ms * 0.8;
        return { ok: live, detail: `primer fragmento ${g.firstMs ?? '-'} ms · ${g.tokens} en ${g.ms} ms · ${live ? 'llega en directo' : 'NO llega en directo'}` };
      },
    ],
    ['Voz del sistema en español', async () => ((await spanishVoiceAvailable()) ? { ok: true, detail: 'disponible' } : { ok: false, detail: 'no hay voz en español' })],
    [
      'Voz → texto (sin micrófono)',
      async () => {
        if (!voiceModelInstalled()) return { ok: null, detail: 'modelo de voz sin instalar' };
        const r = JSON.parse(await voiceSelfTest(VOICE_PHRASE, voiceModelPath(), 4, whisperPrompt([]))) as {
          text: string;
          synthMs: number;
          transcribeMs: number;
          seconds: number;
        };
        const heard = fold(r.text);
        const ok = ['agenda', 'dentista', 'manana'].every((w) => heard.includes(w));
        return { ok, detail: `audio ${r.seconds.toFixed(1)} s · transcripción ${r.transcribeMs} ms · «${r.text.trim()}»` };
      },
    ],
    [
      'Calendario (solo lectura)',
      async () => {
        const c = JSON.parse(await calendarSummary()) as { total: number; writable: number; visible: number };
        return { ok: c.visible > 0, detail: `${c.total} calendarios · ${c.writable} con escritura · ${c.visible} visibles` };
      },
    ],
    [
      'Contactos',
      async () => {
        const index = await readContacts();
        const sample = index.find((c) => c.name.length >= 5);
        const found = sample ? searchContactIndex(sample.name.slice(0, 3), index).length > 0 : null;
        return { ok: index.length ? found : null, detail: `${index.length} contactos · búsqueda por una parte: ${found === null ? 'sin probar' : found ? 'funciona' : 'no encuentra'}` };
      },
    ],
    [
      'Internet (DuckDuckGo)',
      async () => {
        const results = await searchDuckDuckGo('Linux');
        return { ok: results.length > 0, detail: `${results.length} resultados` };
      },
    ],
  ];
  for (const [name, run] of reviews) {
    tell(name);
    checks.push(await check(name, run));
  }

  const custom = hasAllFilesAccess() ? await readTextFile(SCRIPT_PATH).catch(() => '') : '';
  const script = parseScript(custom.trim() ? custom : DEFAULT_SCRIPT);
  const index = await readContacts().catch(() => [] as ContactEntry[]);
  const testContact =
    index.find((c) => c.starred && c.phone && c.name.length >= 4)?.name ?? index.find((c) => c.phone && c.name.length >= 4)?.name ?? null;
  const deps: SimDeps = {
    contacts: async (name) => {
      const found = searchContactIndex(name, index);
      return found.length ? (JSON.parse(await contactDetails(found.map((c) => c.id))) as PhoneContact[]) : [];
    },
    generate: (messages, maxTokens) => generate(modelId, messages, maxTokens),
    search: (query) => searchDuckDuckGo(query),
    now: () => new Date(),
  };
  for (const step of script) {
    tell(step.line);
    if (needsContact(step) && !testContact) {
      steps.push({ step, outcome: { kind: 'error', detail: 'no hay un contacto con teléfono para probar' }, ok: null });
      continue;
    }
    const outcome = await simulateStep(step, needsContact(step) ? testContact : null, modelId, deps);
    steps.push({ step, outcome, ok: passes(step, outcome) });
  }
  tell('');
  diag('autoprueba', 'fin', { fallan: [...checks, ...steps].filter((x) => x.ok === false).length });
  return formatSelfTest(APP_BUILD, new Date(), checks, steps, custom.trim() ? 'APK IA/pruebas/guion.txt' : 'guion incluido');
}
