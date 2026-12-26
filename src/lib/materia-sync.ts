/**
 * Revisa una carpeta de Drive (solo lectura), trae lo nuevo, lo agrega a la asignatura y genera el material extra aparte.
 * Nunca escribe en el Drive ni toca los originales: lo generado queda en el Cuaderno de la asignatura, marcado como automático.
 */
import { chunksOfDoc, uid, useChat } from '@/store/chat';
import { useCuadernos, type StudioItem } from '@/store/cuadernos';
import { MAX_MADE, useMateriaNube, type DriveLink } from '@/store/materia-nube';
import { File } from 'expo-file-system';
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { MALLA } from '@/data/ciber';
import { modelById } from '@/data/models';
import { keepWorking } from './background';
import { artifactPrompt, ARTIFACTS, cleanArtifact, pickContext, type ArtifactId } from './estudio';
import { longAnswer } from './engine';
import { runJob } from './linux-job';
import { errorSummary } from './log';
import { addMaterial } from './materia-import';
import { fetchScript, fileList, libraryFor, listFile, localDir, madeKey, manifestFile, manifestScript, parseManifest, plan, signature, sourceOf } from './materia-nube';

/** Lo que se puede generar solo (no entra lo que pide una conversación: audio, presentación, «pídele lo que quieras»). */
export const AUTO_KINDS: ArtifactId[] = ['resumen', 'cuestionario', 'tarjetas', 'glosario', 'guia', 'preguntas', 'esquema', 'tiempo', 'informe'];
export const DEFAULT_KINDS: ArtifactId[] = ['resumen', 'cuestionario', 'tarjetas'];

/** Tope de lo que se le da al modelo por documento. */
const CONTEXT = 3500;

let running = false;
export const syncing = () => running;

export interface Hooks {
  status: (text: string) => void;
  stopped: () => boolean;
  /** Para cortar la generación y las órdenes en curso. */
  signal: AbortSignal;
  onCancel: (cancel: () => void) => void;
}

const known = () => MALLA.flatMap((b) => b.subjects.map((s) => s.name));
const baseName = (path: string) => path.split('/').pop() ?? path;

/** Revisa una carpeta; devuelve el resumen de lo que pasó. */
export async function syncLink(link: DriveLink, hooks: Hooks): Promise<string> {
  if (running) throw new Error('Ya hay una revisión en marcha.');
  running = true;
  const done = keepWorking('Actualizando tu materia…', '/materia-drive');
  const lines: string[] = [];
  try {
    const state = linuxState('debian');
    if (!state.installed) throw new Error('Hace falta Debian: instálalo en Explorar → Terminal.');
    const root = `file://${state.workspace}`;

    hooks.status('Mirando la carpeta de Drive…');
    const listed = await runJob(manifestScript(link.folderId, link.key), false, 'Mirando tu Drive…', undefined, hooks.onCancel);
    if (listed.code === 130) return 'Detenido.';
    if (listed.code !== 0) throw new Error(driveError(listed.output));
    const remote = parseManifest(await new File(`${root}/${manifestFile(link.key)}`).text());
    const todo = plan(remote, link.seen);
    lines.push(`En la carpeta: ${remote.length} archivos.`);

    const seen = { ...link.seen };
    if (todo.fetch.length) {
      // La lista tiene que estar escrita antes de que rclone la lea.
      await new File(`${root}/${listFile(link.key)}`).write(fileList(todo.fetch));
      hooks.status(`Trayendo ${todo.fetch.length} archivo(s) nuevos o cambiados…`);
      const got = await runJob(fetchScript(link.folderId, link.key), false, 'Trayendo tu materia…', (l) => /Transferred:|Checks:/.test(l) && hooks.status(`Trayendo… ${l.replace(/^.*?(Transferred:)/, '$1').slice(0, 80)}`), hooks.onCancel);
      if (got.code === 130) return 'Detenido.';
      if (got.code !== 0) throw new Error(driveError(got.output));

      // Cada archivo va a su asignatura (según el modo).
      const byLibrary = new Map<string, typeof todo.fetch>();
      for (const r of todo.fetch) {
        const lib = libraryFor(r.path, link.mode, link.library, known());
        byLibrary.set(lib, [...(byLibrary.get(lib) ?? []), r]);
      }
      let added = 0;
      const problems: string[] = [];
      for (const [library, items] of byLibrary) {
        if (hooks.stopped()) break;
        const files = items
          .map((r) => ({ r, file: new File(`${root}/${localDir(link.key)}/${r.path}`) }))
          .filter((x) => x.file.exists)
          .map((x) => ({ name: baseName(x.r.path), uri: x.file.uri, source: sourceOf(link.key, x.r.path), stamp: signature(x.r) }));
        const report = await addMaterial(library, files, hooks.status, hooks.stopped);
        added += report.added;
        problems.push(...report.failed.slice(0, 3), ...report.unreadable.slice(0, 3).map((u) => `${u.name}: ${u.why}`));
        for (const r of items) seen[r.path] = signature(r);
      }
      lines.push(`Material agregado: ${added}${todo.same ? ` (${todo.same} ya estaban)` : ''}.`);
      if (problems.length) lines.push(`Sin leer: ${problems.slice(0, 5).join(' · ')}`);
    } else {
      lines.push(todo.skipped.length ? `Sin novedades (${todo.skipped.length} archivos que no sé leer).` : 'Sin novedades.');
    }
    if (todo.skipped.length && todo.fetch.length) lines.push(`No leídos (formato o tamaño): ${todo.skipped.length}.`);
    useMateriaNube.getState().patch(link.id, { seen });

    if (!hooks.stopped() && link.generators.length) lines.push(await generate({ ...link, seen }, hooks));
    useMateriaNube.getState().patch(link.id, { last: Date.now() });
    return lines.join('\n');
  } finally {
    running = false;
    done();
  }
}

function driveError(output: string): string {
  if (/didn't find section|no remote|config/i.test(output)) return 'Google Drive no está conectado: conéctalo en Nubes (mejor en solo lectura).';
  if (/404|not found|notFound/i.test(output)) return 'No encuentro esa carpeta con tu cuenta. ¿Está compartida contigo o es tuya?';
  if (/403|rateLimit|quota/i.test(output)) return 'Google limitó las consultas por ahora. Prueba más tarde.';
  return output.split('\n').slice(-3).join(' ').slice(0, 200) || 'Falló la lectura del Drive.';
}

/** Genera lo que falta (un material por documento y por tipo), de a uno y guardándolo al terminar cada uno. */
async function generate(link: DriveLink, hooks: Hooks): Promise<string> {
  const picked = link.modelId;
  const model = picked ? modelById(picked) : null;
  const jobs: { library: string; path: string; sig: string; kind: ArtifactId; docId: string; docName: string }[] = [];
  const docs = useChat.getState().docs;
  for (const [path, sig] of Object.entries(link.seen)) {
    const library = libraryFor(path, link.mode, link.library, known());
    const mine = docs.filter((d) => d.library === library && d.scope === 'notebook' && (d.source === sourceOf(link.key, path) || d.source === `materia:${baseName(path)}` || d.name.startsWith(`${baseName(path)} (`)));
    for (const d of mine.slice(0, 1)) for (const kind of link.generators) if (!link.made[madeKey(library, path, sig, kind)]) jobs.push({ library, path, sig, kind, docId: d.id, docName: d.name });
  }
  if (!jobs.length) return 'Nada nuevo que generar.';
  let made = 0;
  let failed = '';
  const marks: Record<string, 1> = {};
  for (const [i, job] of jobs.entries()) {
    if (hooks.stopped()) break;
    const kind = ARTIFACTS.find((a) => a.id === job.kind)!;
    hooks.status(`Creando ${kind.label.toLowerCase()} de ${job.docName} (${i + 1} de ${jobs.length})…`);
    try {
      const context = pickContext((await chunksOfDoc(job.docId)).map((c) => c.text), CONTEXT);
      if (!context.trim()) continue;
      const raw = await longAnswer(artifactPrompt(kind, context, job.library), { maxChars: kind.maxTokens * 5, signal: hooks.signal, ...(picked ? { modelId: picked } : {}), allowCloud: !!model?.cloud });
      if (raw === null) {
        failed = 'El modelo del chat es de la nube: elige uno del teléfono o uno de la nube para esta carpeta.';
        break;
      }
      const text = cleanArtifact(raw);
      if (!text) continue;
      const item: StudioItem = { id: uid(), kind: kind.id, title: `${kind.label} · ${job.docName}`, text, sources: [job.docName], at: Date.now(), auto: true };
      useCuadernos.getState().patch(job.library, (b) => ({ studio: [item, ...b.studio].slice(0, 300) }));
      marks[madeKey(job.library, job.path, job.sig, job.kind)] = 1;
      made++;
      // Se guarda de a poco: si Android cierra la app, lo hecho no se repite.
      const current = useMateriaNube.getState().links.find((l) => l.id === link.id);
      if (current) useMateriaNube.getState().patch(link.id, { made: trim({ ...current.made, ...marks }) });
    } catch (e) {
      if (hooks.signal.aborted) break;
      failed = errorSummary(e);
      break;
    }
  }
  return `Material extra creado: ${made}${failed ? `. Se detuvo: ${failed}` : hooks.stopped() ? ' (detenido)' : ''}.`;
}

const trim = (made: Record<string, 1>): Record<string, 1> => {
  const keys = Object.keys(made);
  return keys.length <= MAX_MADE ? made : Object.fromEntries(keys.slice(-MAX_MADE).map((k) => [k, 1 as const]));
};
