/**
 * El trabajo de «Fotos pro» en curso, fuera de la pantalla: «Mejorar» puede tardar 10 minutos y la persona sale y vuelve. Así el
 * aviso de trabajo (servicio en primer plano) sigue hasta que Debian termina, y al volver se ven el avance y el resultado.
 */
import { addAgentListener, agentRunning, agentStart, agentStop, linuxState } from '@pyrohorns/llama/src/terminal';
import { Directory, File } from 'expo-file-system';
import { create } from 'zustand';
import { hostPath } from '@/lib/attachments';
import { keepWorking } from '@/lib/background';
import { diag } from '@/lib/diag-log';
import { appIn, appOut, errorLines, fotoEnd, fotoLine, isPhoto, PHONE_IN, PHONE_OUT, progressText, runScript, toolOf, type FotoTool, type MarcaBusca } from '@/lib/fotos-pro';
import { JOB_PREFIX } from '@/lib/linux-job';
import { amigable } from '@/lib/error-amigable';
import { unloadLlamaModel } from '@/providers/llama';
import { useLocalServers, waitForServer } from '@/store/local-servers';

export const fotoJobId = (tool: FotoTool): string => `${JOB_PREFIX}fotos-pro:${tool}`;

/** Carpeta de Debian (`/workspace/…`) vista desde la app; null si Debian no está instalado. */
export function appDir(linuxPath: string): Directory | null {
  const ws = linuxState('debian').workspace;
  return ws ? new Directory(`file://${hostPath(linuxPath, ws)}`) : null;
}

/** Las fotos de una carpeta de la app, la más nueva primero. */
export function photosIn(linuxPath: string): string[] {
  try {
    const dir = appDir(linuxPath);
    if (!dir?.exists) return [];
    return dir
      .list()
      .filter((f): f is File => f instanceof File && isPhoto(f.name))
      .sort((a, b) => (b.modificationTime ?? 0) - (a.modificationTime ?? 0))
      .map((f) => f.uri);
  } catch {
    return [];
  }
}

/** Vacía una carpeta de la app (solo tiene copias) y la deja lista. */
export function emptyDir(linuxPath: string): Directory {
  const dir = appDir(linuxPath);
  if (!dir) throw new Error('Falta Debian (Explorar → Terminal Debian).');
  if (dir.exists) dir.delete();
  dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/** Lo último que procesó una herramienta con fotos de la galería: lo que entró y lo que salió. */
export interface FotoResult {
  before: string[];
  after: string[];
}
export const lastResult = (key: FotoTool): FotoResult => ({ before: photosIn(appIn(key)), after: photosIn(appOut(key)) });

export interface FotoRun {
  entrada: string;
  salida: string;
  pasos?: string[];
  detect?: MarcaBusca;
}

interface State {
  /** La herramienta de la tarjeta de abajo (en marcha o con su último mensaje). */
  tool: FotoTool | null;
  running: boolean;
  status: string;
  error: string;
  equipo: string;
  notes: string[];
  /** Por herramienta: así un trabajo que termina no pinta su resultado en el panel de otra. */
  results: Partial<Record<FotoTool, FotoResult>>;
}

export const useFotosPro = create<State>(() => ({ tool: null, running: false, status: '', error: '', equipo: '', notes: [], results: {} }));

const set = (patch: Partial<State>) => useFotosPro.setState(patch);
export const setFotoResult = (key: FotoTool, result: FotoResult | null) =>
  useFotosPro.setState((s) => {
    const results = { ...s.results };
    if (result) results[key] = result;
    else delete results[key];
    return { results };
  });

/** Cada arranque o «Detener» cambia el turno: lo que llegue de un trabajo anterior (eventos, esperas) ya no toca la pantalla. */
let turn = 0;
let job: { listener: { remove(): void }; done: (info?: { failed?: boolean; text?: string; skip?: boolean }) => void } | null = null;

function close(info?: { failed?: boolean; text?: string; skip?: boolean }): void {
  const j = job;
  job = null;
  j?.listener.remove();
  j?.done(info);
}

/** «Detener» (o «Cerrar» si ya terminó). El módulo nativo no avisa del final al detener: se cierra aquí. */
export function fotosHalt(): void {
  turn++;
  const { tool, running } = useFotosPro.getState();
  if (tool && running) {
    agentStop(fotoJobId(tool));
    useLocalServers.getState().unregister(fotoJobId(tool));
  }
  close({ skip: true });
  set({ tool: null, running: false, status: '' });
}

/** Un error antes de arrancar (al copiar las fotos, por ejemplo). */
export const fotosFail = (key: FotoTool, error: string) => set({ tool: key, running: false, status: '', equipo: '', notes: [], error });

/**
 * Instala si hace falta y lanza la herramienta. Devuelve false si no arrancó (otra en marcha, error o «Detener» a medias).
 * Con fotos de la carpeta de la app, al terminar deja el resultado en `results`.
 */
export async function fotosStart(key: FotoTool, run?: FotoRun): Promise<boolean> {
  if (useFotosPro.getState().running) return false;
  const my = ++turn;
  const alive = () => my === turn;
  const id = fotoJobId(key);
  const tool = toolOf(key);
  if (agentRunning(id)) agentStop(id);
  close({ skip: true });
  set({ tool: key, running: true, equipo: '', notes: [], error: '', status: 'Preparando… (la primera vez descarga modelos y puede tardar mucho)' });
  if (run?.salida === appOut(key)) setFotoResult(key, null);
  // Los modelos de fotos piden varios GB: el del chat se descarga antes para no quedarse sin memoria.
  if (key !== 'orientacion') await unloadLlamaModel().catch(() => {});
  if (!alive()) return false;
  const tail: string[] = [];
  const listener = addAgentListener((e) => {
    if (e.id !== id || !alive()) return;
    if (e.line === undefined) {
      // El error de verdad (traceback de Python, fallo de git…) llega aparte, en `e.error` (stderr).
      const why = errorLines(e.error, tail);
      const ok = !e.exit || e.exit === 130;
      const fromApp = ok && !tool.serves && run?.salida === appOut(key);
      const result = fromApp ? lastResult(key) : null;
      const end = fotoEnd({ ...(e.exit !== undefined ? { exit: e.exit } : {}), why, serves: tool.serves, salida: run?.salida ?? PHONE_OUT, fotos: result ? result.after.length : null });
      useLocalServers.getState().unregister(id);
      set({ running: false, status: end.status, error: end.error });
      if (result) setFotoResult(key, result);
      close(end.info);
      diag('fotos_pro', 'fin', { tool: key, code: e.exit ?? 0, ...(end.error ? { error: why.replace(/\s+/g, ' ').slice(-500) } : {}) });
      return;
    }
    tail.push(e.line);
    if (tail.length > 30) tail.shift();
    const ev = fotoLine(e.line);
    if (!ev) return;
    if (ev.kind === 'installing') set({ status: `Instalando ${ev.what} (solo la primera vez)…` });
    else if (ev.kind === 'device') set({ equipo: ev.device === 'cuda' ? 'GPU NVIDIA' : 'procesador (sin GPU)' });
    else if (ev.kind === 'warning') useFotosPro.setState((s) => (s.notes.includes(ev.text) ? {} : { notes: [...s.notes, ev.text] }));
    else if (ev.kind === 'working') set({ status: 'Procesando las fotos…' });
    else if (ev.kind === 'progress') set({ status: progressText(ev) });
    else if (ev.kind === 'ready') {
      // La página se ve dentro de la app (vista local compartida); el botón flotante queda mientras siga encendida.
      set({ status: 'Abriendo la página…' });
      useLocalServers.getState().register(id, tool.title, ev.url, true);
      void waitForServer(ev.url, alive).then((up) => {
        if (!alive()) return;
        if (up) set({ status: 'Encendida. Si cierras la vista, toca «Ver» para volver.' });
        else set({ status: '', error: 'El servidor no respondió en 2 minutos. Si sigue cargando, toca «Ver» en un momento.' });
      });
    }
  });
  job = { listener, done: keepWorking(`Fotos pro: ${tool.title}`, '', { notify: !tool.serves }) };
  const opts = { base: '$HOME/fotos-pro', entrada: run?.entrada ?? PHONE_IN, salida: run?.salida ?? PHONE_OUT, ...(run?.pasos ? { pasos: run.pasos } : {}), ...(run?.detect ? { detect: run.detect } : {}) };
  try {
    await agentStart(id, runScript(key, opts), true);
  } catch (e) {
    if (!alive()) return false;
    close({ skip: true });
    set({ running: false, status: '', error: amigable(e).texto });
    return false;
  }
  // «Detener» mientras arrancaba: el proceso pudo empezar después de la orden de parar.
  if (!alive()) {
    const now = useFotosPro.getState();
    if (!(now.running && now.tool === key)) agentStop(id);
    return false;
  }
  return true;
}
