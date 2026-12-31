/**
 * Arma el «Apunte maestro» tras subir una clase: elige un modelo de la nube sin clave (o el servidor de OpenCode), integra el material
 * nuevo con lo anterior y, si se pide, lo complementa con internet sin salirse de lo que dice el material. Ver `apunte-maestro.ts`.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { CLOUD_COMPANIES } from '@/data/cloud-catalog';
import { CLOUD_MODELS } from '@/data/models';
import { addFiles } from '@/lib/doc-index';
import { cliInstalled, openCodeStatus } from '@pyrohorns/llama/src/terminal';
import { chunksOfDoc, useChat } from '@/store/chat';
import { useApuntes } from '@/store/apuntes';
import { useLocalAgents } from '@/store/local-agents';
import { CLOUD_LIMITS, PHONE_LIMITS, classLabel, cleanWeb, masterFile, mergePrompt, parseMerge, splitMaterial, webPrompt, webTopics, withVersion, type Limits, type MasterState } from './apunte-maestro';
import { diag } from './diag-log';
import { longAnswer } from './engine';
import { errorSummary } from './log';
import { folderName } from './materia';
import { ensureOpenCodeServer, refreshOpenCodeModels } from './opencode-local';
import { CONTEXTO_TELEFONO, ESTUDIO_AUTO, esAgente } from './estudio-modelo';
import { turnosDe } from './estudio-run';
import { modeloDe } from '@/store/estudio-modelo';
import { activeModelId, useSettings } from '@/store/settings';
import { searchDuckDuckGo } from './web-search';

export const MASTER_SOURCE = 'apunte-maestro';
const FREE_OPENCODE = /(^|-)free$|^big-pickle$/i;

export type ModelPick = { ok: true; id: string; label: string; limits: Limits; spaceMs: number } | { ok: false; need: 'network' | 'opencode'; why: string };

async function reaches(url: string, ms = 5000): Promise<boolean> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), ms);
  try {
    await fetch(url, { method: 'HEAD', signal: abort.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** ¿Hay internet (datos o wifi)? */
export const online = (): Promise<boolean> => reaches('https://www.gstatic.com/generate_204');

/**
 * El modelo del apunte. P061 (D): primero el elegido para la asignatura (en «Automático», OpenCode con la suscripción y luego Claude
 * Code); si no hay ninguno, como antes: la nube sin clave que responda, o uno gratis de OpenCode si ya está encendido, o pide encenderlo.
 */
export async function pickMasterModel(subject = ''): Promise<ModelPick> {
  if (!(await online())) return { ok: false, need: 'network', why: 'Sin internet: el apunte maestro se arma cuando haya datos o wifi.' };
  const auto = modeloDe(subject) === ESTUDIO_AUTO;
  const turno = turnosDe(subject).find((t) => (auto ? t.modelId && esAgente(t.modelId) : true));
  if (turno) {
    const grande = turno.contexto > CONTEXTO_TELEFONO;
    return { ok: true, id: turno.modelId ?? activeModelId(useSettings.getState()), label: turno.etiqueta, limits: grande ? CLOUD_LIMITS : PHONE_LIMITS, spaceMs: 0 };
  }
  for (const company of CLOUD_COMPANIES.filter((c) => c.keyless)) {
    const model = CLOUD_MODELS.find((m) => m.cloud?.provider === company.id);
    if (!model) continue;
    if (await reaches(new URL(company.chatUrl).origin)) return { ok: true, id: model.id, label: `${model.name} (${company.name}, sin clave)`, limits: CLOUD_LIMITS, spaceMs: company.id === 'pollinations' ? 46_000 : 0 };
  }
  const free = useLocalAgents.getState().openCode.find((m) => m.providerId === 'opencode' && m.modelId && FREE_OPENCODE.test(m.modelId));
  if (free && cliInstalled('opencode') && openCodeStatus().running) return { ok: true, id: free.id, label: `${free.name} (OpenCode, gratis)`, limits: CLOUD_LIMITS, spaceMs: 0 };
  return { ok: false, need: 'opencode', why: 'No hay un modelo en la nube sin clave disponible. Para armar el apunte hay que activar el servidor de OpenCode (usa sus modelos gratis).' };
}

/** Enciende el servidor de OpenCode y trae sus modelos; después hay que volver a llamar a `pickMasterModel`. */
export async function activateOpenCode(): Promise<void> {
  await ensureOpenCodeServer();
  await refreshOpenCodeModels();
}

/** Texto de los documentos que todavía no están en el apunte maestro. */
export async function newMaterialText(subject: string): Promise<{ text: string; ids: string[] }> {
  const done = new Set(useApuntes.getState().bySubject[subject]?.integrated ?? []);
  const fresh = useChat.getState().docs.filter((d) => d.library === subject && d.scope === 'notebook' && !done.has(d.id) && d.source !== MASTER_SOURCE);
  const parts: string[] = [];
  for (const d of fresh) {
    const chunks = (await chunksOfDoc(d.id)).sort((a, b) => a.pos - b.pos);
    if (chunks.length) parts.push(`### ${d.name}\n${chunks.map((c) => c.text).join('\n')}`);
  }
  return { text: parts.join('\n\n'), ids: fresh.map((d) => d.id) };
}

const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve) => {
  const t = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => (clearTimeout(t), resolve()), { once: true });
});

/** Guarda el apunte como archivo de la asignatura (reemplaza al anterior) para que el chat y «Resumen y tarjetas» lo usen. */
export async function publishMaster(subject: string, state: MasterState): Promise<void> {
  const text = masterFile(subject, state);
  if (!text) return;
  const folder = new Directory(Paths.document, 'materia', folderName(subject));
  folder.create({ idempotent: true, intermediates: true });
  const file = new File(folder, 'Apunte maestro.md');
  file.writeSync(text);
  const last = state.versions[state.versions.length - 1]!;
  await addFiles([{ name: 'Apunte maestro.md', uri: file.uri, source: MASTER_SOURCE, stamp: `${last.v}:${last.at}:${state.web?.at ?? 0}` }], subject, () => {}, () => false, 'notebook');
}

export interface RunHooks {
  status: (text: string) => void;
  signal?: AbortSignal;
}

/** Integra el material nuevo en el apunte; devuelve el resumen (versión y avisos). */
export async function integrate(o: { subject: string; topics: string[]; clase: number | null; material: string; ids: string[]; pick: Extract<ModelPick, { ok: true }> } & RunHooks): Promise<string> {
  const label = classLabel(o.clase);
  const pieces = splitMaterial(o.material, o.pick.limits.chunk);
  if (!pieces.length) return 'No encontré texto nuevo que integrar.';
  let state = useApuntes.getState().bySubject[o.subject];
  let warnings = 0;
  for (const [i, piece] of pieces.entries()) {
    if (o.signal?.aborted) break;
    o.status(`Armando el apunte (${i + 1} de ${pieces.length}) con ${o.pick.label}…`);
    if (i > 0) await wait(o.pick.spaceMs, o.signal);
    const previous = (state?.versions[state.versions.length - 1]?.text ?? '').slice(0, o.pick.limits.previous);
    const raw = await longAnswer(mergePrompt({ subject: o.subject, topics: o.topics, previous, material: piece, clase: label }), { maxChars: o.pick.limits.previous + 2500, modelId: o.pick.id, allowCloud: true, ...(o.signal ? { signal: o.signal } : {}) });
    const merged = parseMerge(raw ?? '');
    if (!merged.notes) throw new Error('El modelo no devolvió un apunte. Prueba otra vez.');
    state = withVersion(state, merged.notes, merged.warnings, label, Date.now());
    warnings = state.versions[state.versions.length - 1]!.warnings.length;
    useApuntes.getState().set(o.subject, state);
  }
  if (state) {
    state = { ...state, integrated: [...new Set([...(state.integrated ?? []), ...o.ids])] };
    useApuntes.getState().set(o.subject, state);
    await publishMaster(o.subject, state);
  }
  diag('apunte_maestro', 'listo', { trozos: pieces.length, avisos: warnings });
  return `Apunte maestro actualizado (${label}).${warnings ? ` ${warnings} aviso(s) de cambios entre clases.` : ' Sin contradicciones con las clases anteriores.'}`;
}

/** Complementa el apunte con internet: solo sobre temas que el apunte ya trata, aparte y marcado `[web]`; el apunte manda. */
export async function complementWeb(o: { subject: string; topics: string[]; pick: Extract<ModelPick, { ok: true }> } & RunHooks): Promise<string> {
  const state = useApuntes.getState().bySubject[o.subject];
  const notes = state?.versions[state.versions.length - 1]?.text;
  if (!state || !notes) return 'Todavía no hay apunte maestro que complementar.';
  const lines: string[] = [];
  const links: { title: string; url: string }[] = [];
  for (const topic of webTopics(notes, o.topics)) {
    if (o.signal?.aborted) break;
    o.status(`Buscando en internet: ${topic}…`);
    try {
      for (const r of await searchDuckDuckGo(`${o.subject} ${topic}`, o.signal)) {
        lines.push(`[${lines.length + 1}] ${r.title}. ${r.snippet}`);
        links.push({ title: r.title, url: r.url });
      }
    } catch (e) {
      diag('apunte_maestro', 'web_fallo', { error: errorSummary(e) });
    }
  }
  if (!lines.length) return 'No encontré nada en internet para complementar (el apunte queda como está).';
  o.status('Escribiendo el complemento…');
  const raw = await longAnswer(webPrompt({ subject: o.subject, notes, results: lines.join('\n').slice(0, 6000) }), { maxChars: 2500, modelId: o.pick.id, allowCloud: true, ...(o.signal ? { signal: o.signal } : {}) });
  const text = cleanWeb(raw ?? '');
  const next: MasterState = { ...state, web: { at: Date.now(), text, links: text ? links.slice(0, 6) : [] } };
  useApuntes.getState().set(o.subject, next);
  await publishMaster(o.subject, next);
  return text ? 'Complemento de internet agregado (marcado [web], aparte de tu material).' : 'Internet no aportó nada útil; el apunte queda igual.';
}
