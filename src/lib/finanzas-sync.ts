/**
 * Pide los movimientos a Claude Code o Codex (dentro del Debian de la app) y los importa sin repetir. Lo usan el botón de «Más» y la
 * actualización automática al abrir la app. La lógica de qué ventana pedir está en `finanzas-auto.ts`.
 */
import { hasAllFilesAccess } from '@pyrohorns/llama';
import { linuxRun, linuxState } from '@pyrohorns/llama/src/terminal';
import { Directory, File } from 'expo-file-system';
import { Platform } from 'react-native';
import { uid, useChat } from '@/store/chat';
import { useFinanzas } from '@/store/finanzas';
import { useSettings } from '@/store/settings';
import { keepWorking } from './background';
import { diag } from './diag-log';
import { accountForNotice } from './cuentas';
import { cardsIn, movements } from './finanzas';
import { after, authProblem, nextWindow, windowText, type AutoAgent, type Entry, type Window } from './finanzas-auto';
import { agentCommand, dedupe, extractJson, parseIncoming } from './finanzas-import';
import { modelPrompt } from './finanzas-modelo';
import { longAnswer } from './engine';
import { cleanArtifact } from './estudio';
import { modelById } from '@/data/models';
import { mailRejected, syncMail, takeNotices, type ModelParse } from './bank-sync';
import { errorSummary } from './log';
import { whenReady } from './ready';

export interface Imported {
  added: number;
  repeated: number;
  skipped: number;
}

/**
 * Mete los movimientos de un JSON o CSV, sin repetir lo que ya está. La cuenta sale de los 4 últimos dígitos de su tarjeta o cuenta (los del
 * propio movimiento o, si no los trae, `cards`, los del aviso de donde salió) y, si no, del nombre del banco.
 */
export function importMovements(text: string, cards: readonly string[] = []): Imported {
  const now = useChat.getState().money;
  const { items, skipped } = parseIncoming(text, movements(now));
  const { fresh, repeated } = dedupe(items, movements(now));
  for (const it of fresh) {
    const account = accountForNotice(now, it.account, it.card ? [it.card] : cards, it.creditCard);
    useChat.getState().saveMoney({
      id: uid(),
      type: 'mov',
      kind: it.kind,
      amount: it.amount,
      who: it.who,
      account: it.account,
      ...(account ? { accountId: account.id } : {}),
      category: it.category,
      at: it.at,
      ...(it.place ? { place: it.place } : {}),
      ...(it.detail ? { detail: it.detail } : {}),
    });
  }
  return { added: fresh.length, repeated, skipped };
}

const folder = () => new Directory(`file://${linuxState('debian').workspace}/finanzas`);
const dataFiles = (): File[] => {
  const dir = folder();
  return dir.exists ? dir.list().filter((f): f is File => f instanceof File && /\.(json|csv)$/i.test(f.name)) : [];
};

/** Lo que dejó el agente en `/workspace/finanzas`. Devuelve null si no hay archivos. */
export function importWorkspace(): (Imported & { files: number }) | null {
  const files = dataFiles();
  if (!files.length) return null;
  const total = { added: 0, repeated: 0, skipped: 0, files: files.length };
  for (const f of files) {
    const r = importMovements(f.textSync());
    total.added += r.added;
    total.repeated += r.repeated;
    total.skipped += r.skipped;
  }
  return total;
}

/** Quita lo que quedó de una vez anterior: si el agente falla, no se vuelve a importar lo viejo como si fuera nuevo. */
export function clearWorkspace(): void {
  for (const f of dataFiles()) f.delete();
}

let running = false;
let cancelled = false;
export const fetching = () => running;
export const cancelFetch = () => {
  cancelled = true;
};
/**
 * El botón de «Más» usa la misma carpeta que la actualización automática (la vacía y la lee). Las órdenes de Linux ya no esperan
 * en fila unas a otras, así que las dos no pueden correr a la vez: quien toma el turno lo devuelve al terminar.
 */
export function claimFetch(): boolean {
  if (running) return false;
  running = true;
  return true;
}
export function releaseFetch(): void {
  running = false;
}

/** Una petición: corre el agente con la ventana, importa y devuelve cómo fue. */
async function ask(agent: Exclude<AutoAgent, 'off'>, w: Window, auto: boolean): Promise<Entry> {
  const base = { at: Date.now(), from: w.from, to: w.to, agent, auto };
  try {
    clearWorkspace();
    const share = useSettings.getState().modelAccess === 'all' && hasAllFilesAccess();
    // El año completo se pide de a un mes: 15 minutos alcanzan; si no, se corta y se reintenta.
    const out = await linuxRun(agentCommand(agent, windowText(w.from, w.to)), share, 900);
    if (out.includes('FALTA')) {
      useFinanzas.getState().set({ autoFetch: 'off' });
      return { ...base, added: 0, ok: false, note: agent === 'claude' ? 'falta Claude Code' : 'falta Codex' };
    }
    const got = importWorkspace();
    if (!got && authProblem(out)) {
      // Sin sesión o sin plan: no se reintenta en cada apertura. El correo y las notificaciones siguen funcionando solos.
      useFinanzas.getState().set({ autoFetch: 'off' });
      return { ...base, added: 0, ok: false, note: `${agent === 'claude' ? 'Claude' : 'Codex'} sin sesión o sin plan: apagué esta opción` };
    }
    if (!got) return { ...base, added: 0, ok: false, note: out.split('\n').filter(Boolean).pop()?.slice(0, 90) ?? 'sin respuesta' };
    return { ...base, added: got.added, ok: true };
  } catch (e) {
    return { ...base, added: 0, ok: false, note: errorSummary(e).slice(0, 90) };
  }
}

/**
 * Pide lo que falta, de a una ventana, anotando cada petición. `full` vuelve a pedir el año completo. Devuelve lo anotado.
 */
export async function syncFinanzas(agent: Exclude<AutoAgent, 'off'>, options: { force?: boolean; full?: boolean; auto?: boolean } = {}): Promise<Entry[]> {
  if (running || Platform.OS !== 'android' || !linuxState('debian').installed) return [];
  running = true;
  cancelled = false;
  const done = keepWorking('Actualizando tus finanzas…', '/finanzas');
  const out: Entry[] = [];
  try {
    if (options.full) useFinanzas.getState().set({ coveredUntil: 0 });
    for (let guard = 0; guard < 16 && !cancelled; guard++) {
      const f = useFinanzas.getState();
      const progress = { coveredUntil: f.coveredUntil, lastTry: f.lastTry, failures: f.failures };
      // Solo la primera ventana puede saltarse la espera mínima: las siguientes del año ya la cumplen porque se piden seguidas.
      const w = nextWindow(progress, Date.now(), options.force || guard > 0);
      if (!w) break;
      const entry = await ask(agent, w, !!options.auto);
      out.push(entry);
      useFinanzas.getState().note(entry);
      const next = after(progress, w, entry.ok, Date.now());
      useFinanzas.getState().set({ coveredUntil: next.coveredUntil, lastTry: next.lastTry, failures: next.failures });
      diag('finanzas_auto', entry.ok ? 'ok' : 'fallo', { agente: agent, nuevos: entry.added, nota: entry.note ?? '' });
      if (!entry.ok || !w.more) break;
    }
  } finally {
    running = false;
    done();
  }
  return out;
}

/** El modelo de respaldo para los avisos que las reglas no entienden; null si está apagado. */
export function parserFromSettings(): ModelParse | null {
  const { modelParser, parserModel } = useFinanzas.getState();
  if (!modelParser) return null;
  const cloud = parserModel ? !!modelById(parserModel).cloud : false;
  return async (raw, at) => {
    const answer = await longAnswer(modelPrompt(raw, at), { maxChars: 1200, ...(parserModel ? { modelId: parserModel } : {}), allowCloud: cloud });
    if (answer === null) throw new Error('El modelo del chat es de la nube: elige uno del teléfono o uno de la nube para leer los avisos.');
    const json = extractJson(cleanArtifact(answer));
    return json ? importMovements(json, cardsIn(raw)).added : 0;
  };
}

let reading = false;
let lastRead = 0;
/** El correo no se vuelve a leer más seguido que esto cuando lo pide la apertura de la app (cada vez que vuelves a ella). */
const MAIL_GAP_MS = 5 * 60_000;

/** Lo que llegó por notificaciones y por correo (IMAP), con reglas y, si hace falta, un modelo. Se anota en el registro si trajo algo o falló. */
export async function readMailAndNotices(auto: boolean): Promise<number> {
  if (reading || (auto && Date.now() - lastRead < MAIL_GAP_MS)) return 0;
  reading = true;
  lastRead = Date.now();
  const base = { at: Date.now(), from: useFinanzas.getState().lastTry || Date.now(), to: Date.now(), agent: 'correo' as const, auto };
  try {
    // Con las credenciales rechazadas, la lectura automática solo toma las notificaciones; la manual sí vuelve a intentar el correo.
    const added = takeNotices() + (auto && mailRejected() ? 0 : await syncMail(parserFromSettings() ?? undefined));
    if (added) useFinanzas.getState().note({ ...base, added, ok: true });
    return added;
  } catch (e) {
    useFinanzas.getState().note({ ...base, added: 0, ok: false, note: errorSummary(e).slice(0, 90) });
    return 0;
  } finally {
    reading = false;
  }
}

/** Al abrir la app: primero lo que avisan el banco y el correo (sin agente), y si está activado, lo que falta con Claude Code o Codex. */
export async function maybeAutoFinanzas(): Promise<void> {
  if (Platform.OS !== 'android' || running) return;
  // Sin esto, al arrancar se vería «nada pedido todavía» y se pediría el año entero otra vez.
  if (!(await whenReady([useFinanzas]))) return;
  await readMailAndNotices(true);
  const { autoFetch } = useFinanzas.getState();
  if (autoFetch === 'off') return;
  await syncFinanzas(autoFetch, { auto: true });
}
