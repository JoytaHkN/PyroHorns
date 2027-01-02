/**
 * «Taller»: las conversaciones con los agentes (Claude Code, Codex, OpenCode y Antigravity) de cada proyecto, todas desde
 * el chat y sin terminal. El historial de verdad lo guarda cada CLI; aquí se llevan los elementos que se pintan y el
 * proceso de cada turno.
 */
import { dejarSitioEnDebian } from '@/lib/procesos-debian';
import { TEXTO_REINTENTO, contarProcesosScript, debeReintentar, leerConteoProcesos, mensajeDeSalida, murioPorSenal } from '@/lib/salida-agente';
import { addAgentListener, agentRunning, agentSend, agentStart, agentStop, agyPrepare, cliInstalled, linuxRun } from '@pyrohorns/llama/src/terminal';
import { fetch as expoFetch } from 'expo/fetch';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { endWait } from '@/lib/quota-wait';
import { tallerRoute } from '@/lib/notice-route';
import { phoneNotice } from '@/lib/phone-notice';
import { initializeLine } from '@/lib/claude-usage';
import { agentScript, applyLine, emptyAgent, permissionLine, userLine, type AgentState } from '@/lib/agent-chat';
import { keepWorking, type DoneInfo } from '@/lib/background';
import { diag } from '@/lib/diag-log';
import { JOB_PREFIX } from '@/lib/linux-job';
import { errorSummary } from '@/lib/log';
import { CloudAgentError, runCloudAgent, type AgentFetch, type WireMsg } from '@/lib/cloud-agent';
import { proxyEnv } from '@/lib/metodologia';
import { getProxyKey } from '@/lib/metodologia-key';
import { hostPath, joinImageTexts, splitImageTexts } from '@/lib/attachments';
import { imageTextsOfRequest } from '@/lib/imagen-texto';
import { readAttachedImages } from '@/lib/ocr';
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { agyTurnScript, parseAgyLine } from '@/lib/local-agents';
import { modelById } from '@/data/models';
import { acquireAgy } from '@/lib/agy-local';
import { dshTurnScript, dshWorkshopEvents, parseDshLine } from '@/lib/dsh';
import { dshRouteFor } from '@/lib/dsh-route';
import { localServerInfos } from '@/store/model-servers';
import { resolveCloudApiModel } from '@/lib/claude-router';
import { orchestrator } from '@/lib/smo/orchestrator';
import { taskContinuity } from '@/lib/smo/continuity';
import { AGENT_QUOTA_PROVIDER, transferManager } from '@/lib/smo/transfer';
import {
  accountReliefNote,
  accountResumeMessage,
  aheadOfLimit,
  chooseRelief,
  claudeLimit,
  claudeDailyWindows,
  codexReachedUntil,
  codexReadAsUpdate,
  directFallbackNote,
  directMessage,
  directNote,
  handoffMessage,
  manualReliefNote,
  MAX_RELIEF_HOPS,
  mergeCodexUsage,
  noReliefAlert,
  noReliefNote,
  pendingRequest,
  redactSecrets,
  RELIEF_ORIGINS,
  reliefNote,
  SHARED_HISTORY_AGENTS,
  wantsOtherAccount,
  turnLimit,
  turnWork,
  type AheadHit,
  type LimitHit,
  type ReliefSkip,
  type TurnWork,
} from '@/lib/smo/agent-relief';
import { agentQuotaKey, probeOtherAccount, probeRelief } from '@/lib/agent-relief-probe';
import { canTriggerManualRelief, type ManualReliefAvailability, type ManualReliefState } from '@/lib/manual-relief';
import { useAgentCupo } from './agent-cupo';
import { notificationManager } from '@/lib/smo/notifications';
import { classifyHttpError, quotaManager } from '@/lib/smo/quota';
import { current, resetText } from '@/lib/claude-usage';
import { useSmoConfig } from './smo-config';
import { runOpenCodeTurn } from '@/lib/opencode-local';
import { agyWorkshopEvents, codexApprovalItem, codexEnvelope, codexError, codexFaltaCuenta, codexItemEvents, codexRequest, codexResult, openCodeToolEvent, type WorkshopEvent } from '@/lib/workshop-agents';
import { codexSinCuenta } from '@/data/agent-clis';
import { sessionOf, saveSession, useLocalAgents } from '@/store/local-agents';
import { CLOUD_COMPANIES } from '@/data/cloud-catalog';
import { MY_PC } from '@/data/my-pc';
import { runLocalAgent, type LocalMsg } from '@/lib/local-agent';
import { phoneGenerate, phoneModelProblem } from '@/lib/local-agent-engine';
import { LOCAL_MODELS } from '@/data/models';
import { agentCloudKey } from '@/lib/cloud';
import { accesoEfectivo } from '@/lib/permisos-agente';
import { usePermisosAgente } from './permisos-agente';
import { pendingRejection, useClaude } from './claude';
import { useConvs } from './taller-conversaciones';
import { instructionKey, withInstruction, tallerInstruction, workshopInstruction, type Access, type WorkshopOptions } from '@/lib/workshop';
import { type SessionIds } from '@/lib/taller-conversaciones';
import { useSettings, workshopOf } from './settings';
import { cuentaDe, cupoKey, dualOfAgent, otraCuenta, slotPrefix, SLOT_LABEL, type DualService, type Slot } from '@/lib/cuentas-dobles';
import { cambiarCuentaAgente } from './cuentas-estado';
import { metodoAgenteDelEnvio, metodoEnvio, metodoTrasTurno, useMetodo, type MetodoVia } from './metodo-proyecto';
import { refGoTrasLimiteGratis, refParaFase, sinSaldoOpenCode } from '@/lib/reparto-run';
import type { LocalAgentRef } from '@/data/models';
import { useQueue } from './queue';

export type WorkshopAgent = 'claude' | 'codex' | 'opencode' | 'agy' | 'dsh' | 'cloud' | 'local';

interface Store {
  chats: Record<string, AgentState>;
  /**
   * Manda un mensaje al agente del proyecto. `via` (P109): «usuario» puede empezar el Método de proyecto; «seguir» lleva la fase
   * si hay método pero no empieza uno (botones del método, vuelta del cupo); «app» va tal cual (órdenes como «/understand»).
   */
  /** `deUsuario`: lo escribió o tocó el usuario aunque siga la fase (respuestas de una tarjeta): reinicia los saltos manuales. */
  send: (path: string, text: string, share: boolean, via?: MetodoVia, deUsuario?: boolean) => void;
  /** Salto manual pedido con el botón flotante (R1–R5). Devuelve si pudo generarse o por qué no. */
  manualRelief: (path: string) => ManualReliefAvailability;
  answer: (path: string, toolId: string, allow: boolean) => void;
  stop: (path: string) => void;
  /** Cierra el proceso sin avisar: el siguiente mensaje lo abre de nuevo con las opciones actuales, retomando la conversación. */
  refresh: (path: string) => void;
  /** «Nueva conversación»: guarda la actual en la lista y empieza otra. Si no puede guardar, no borra nada. */
  reset: (path: string) => void;
  /** Vacía el chat vivo sin guardarlo (solo al eliminar la conversación que estaba abierta). */
  discard: (path: string) => void;
  /** Abre una conversación guardada: guarda la actual, restaura mensajes e ids de sesión. Falso si no pudo. */
  openConv: (path: string, id: string) => boolean;
  /** Tras cerrar la app el chat en vivo está vacío: recupera la conversación activa guardada para no perderla ni sobrescribirla. */
  restore: (path: string) => void;
  /** Pide a Codex sus modelos (enciende su servidor si hace falta) para el selector. */
  codexModels: (share: boolean) => void;
  /** Pide a Codex su uso del plan (enciende su servidor si hace falta) para el círculo del Taller. */
  refreshCodexUsage: (share: boolean) => Promise<void>;
}

export const AGENT_NAME: Record<WorkshopAgent, string> = { claude: 'Claude Code', codex: 'Codex', opencode: 'OpenCode', agy: 'Antigravity', dsh: 'DeepSeek Harness', cloud: 'API en la nube', local: 'Agente local' };

/** Las opciones del Taller de ESTE proyecto (agente, modelo, acceso…): cada uno trabaja con las suyas. */
const optsOf = (path?: string): WorkshopOptions => workshopOf(useSettings.getState(), path);
const agentOf = (path?: string): WorkshopAgent => optsOf(path).agent ?? 'claude';

/** Mientras trabaja, Android no debe cerrar la app. */
const working = new Map<string, (info?: DoneInfo) => void>();
/** Lo que cuenta el aviso «terminó» de un turno: el agente y el proyecto, y el comienzo de lo último que dijo (o el error). */
function finishedInfo(path: string): DoneInfo {
  const name = path.split('/').filter(Boolean).pop() ?? 'proyecto';
  const title = `${AGENT_NAME[agentOf(path)]} · ${name}`;
  const items = useAgent.getState().chats[path]?.items ?? [];
  const after = items.slice(items.map((x) => x.kind).lastIndexOf('user') + 1);
  const lastText = after.map((x) => x.kind).lastIndexOf('text');
  const lastNote = after.map((x) => x.kind).lastIndexOf('note');
  const note = lastNote >= 0 ? after[lastNote] : undefined;
  if (note?.kind === 'note' && lastNote > lastText) return /^Detenido/.test(note.text) ? { skip: true } : { title: `${title} · se detuvo`, text: note.text, failed: true };
  const text = lastText >= 0 ? after[lastText] : undefined;
  return { title, text: text?.kind === 'text' ? text.text : 'Terminó el turno.' };
}

/** Acceso con que corre el turno de cada conversación (clave → acceso): base de «solo una edita a la vez». */
const turnAccess = new Map<string, string>();
/** Acceso con que se abrió el proceso persistente de Claude Code de cada conversación. */
const startedAccess = new Map<string, string>();

const rest = (path: string) => {
  turnAccess.delete(path);
  const release = working.get(path);
  working.delete(path);
  release?.(finishedInfo(path));
};

const nextId = (s: AgentState) => `n${s.items.length}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/* ---------- Lo que está corriendo, por proyecto ---------- */

interface Running {
  agent: WorkshopAgent;
  /** Id del proceso nativo (Claude o Antigravity). */
  id?: string;
  /** Hilo de Codex del turno (para interrumpirlo sin apagar su servidor). */
  thread?: string;
  abort?: AbortController;
}
const running = new Map<string, Running>();
const pathOfProcess = new Map<string, string>();
const agyReleases = new Map<string, () => void>();

/* ---------- Relevo cuando un agente agota su cupo (P104) ---------- */

interface Relief {
  /** Cambia en cada relevo: lo que vuelva tarde de uno ya cerrado no hace nada. */
  token: number;
  /** El pedido del usuario que quedó pendiente. */
  request: string;
  /** Agentes que llegaron a su límite con este pedido, en orden (empieza por el que lo recibió primero). */
  limited: WorkshopAgent[];
  /**
   * El mensaje va directo al relevo sin pasar por el elegido (ya consta sin cupo o pasó del umbral): con qué vía se escribió (para
   * el Método de proyecto) y por qué. Null en el relevo de siempre, tras un turno que chocó con el límite.
   */
  direct: { via: MetodoVia; ahead: AheadHit } | null;
  /** Relevos ya probados con este pedido (como mucho MAX_RELIEF_HOPS). */
  tried: WorkshopAgent[];
  /** Lo que hizo el último que llegó al límite. */
  work: TurnWork;
  hit: LimitHit;
  /** El agente, modelo y proveedor de antes: si nadie puede seguir, se vuelve a ellos. */
  prev: Pick<WorkshopOptions, 'agent' | 'model' | 'cloudProvider'>;
  share: boolean;
  /** El agente al que se mandó el traspaso y cuyo turno se espera; null mientras se elige. */
  inFlight: WorkshopAgent | null;
  transferId: string | null;
  checkpointId: string | null;
  /** Lo pidió el usuario con el botón flotante (no hubo límite). */
  manual?: boolean;
  /** Spec 002, D: agentes cuya otra cuenta ya se probó con este pedido (una vez cada uno). */
  cuentas: WorkshopAgent[];
  /** Por qué no pudo seguir la otra cuenta (se suma al aviso de «nadie puede seguir»). */
  accountSkips: { name: string; why: string }[];
  /** Ya se siguió con la otra cuenta: si después nadie puede seguir, no se reintenta con el agente que se agotó. */
  switched?: boolean;
}
const reliefs = new Map<string, Relief>();
let reliefSeq = 0;
/**
 * Agentes ya usados en saltos manuales del pedido actual, por proyecto (R2 y R5). Se limpia al escribir un mensaje nuevo o al
 * detener/cambiar la conversación; mientras tanto ordena los saltos y no deja pasar de 3 agentes.
 */
const manualHops = new Map<string, WorkshopAgent[]>();
/** El agente que lleva el turno de cada conversación (el selector puede cambiar mientras tanto). */
const turnAgent = new Map<string, WorkshopAgent>();
/**
 * El mensaje del usuario (su id) con que ya empezó un relevo en cada conversación: el mismo turno no vuelve a disparar otro (un
 * proceso que avisa su error dos veces, o el aviso de «nadie puede seguir»).
 */
const reliefTurn = new Map<string, string>();
/** Procesos de Antigravity y DeepSeek Harness cuyo turno ya cerró con su resultado (el proceso sale un instante después). */
const endedProcs = new Set<string>();
/** Proveedor de la Nube o clave de cupo de cada agente (lo que se anota agotado), con la cuenta elegida (spec 002, D). */
const quotaKeyOf = (agent: WorkshopAgent, path?: string): string | undefined => (agent === 'cloud' ? (optsOf(path).cloudProvider ?? undefined) : agentQuotaKey(agent));
/** El id del último mensaje del usuario en la conversación. */
const lastUserId = (items: readonly AgentState['items'][number][]): string | undefined => [...items].reverse().find((x) => x.kind === 'user')?.id;
/** El último «compartir almacenamiento» con que se envió en cada proyecto (el relevo lo repite). */
const shares = new Map<string, boolean>();
/** P131: el mensaje del usuario al que ya se le reintentó tras un 137 (una sola vez por mensaje). */
const reintentadoPor = new Map<string, string>();

/* ---------- Codex: app-server JSON-RPC ---------- */

interface CodexState {
  id: string;
  alive: boolean;
  next: number;
  pending: Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>;
  /** Proyecto → hilo de Codex, y al revés (los avisos solo traen el hilo). */
  threads: Map<string, string>;
  projects: Map<string, string>;
}
let codex: CodexState | null = null;
/** La apertura en curso del servidor de Codex: dos chats que lo piden a la vez esperan la misma (antes el segundo se adelantaba al «initialize»). */
let codexReady: Promise<void> | null = null;
/** Spec 002: la cuenta con que se encendió el servidor de Codex (si cambia, se reabre). */
let codexSlot: Slot = 'app';
/** La cuenta elegida para ese agente (por defecto, la de la app). */
const slotOf = (service: DualService): Slot => cuentaDe(useSettings.getState().cuentaAgente, service);
/** La conversación de Antigravity es de cada cuenta: con la de la terminal se guarda aparte. */
const agyKey = (path: string): string => (slotOf('antigravity') === 'terminal' ? `taller:${path}:terminal` : `taller:${path}`);

/* ---------- Ayudas de pintado ---------- */

const textKeys = new Map<string, Map<string, string>>();
/** Permisos de OpenCode que esperan la respuesta del usuario. */
const openCodeAsks = new Map<string, { sessionId: string; permissionId: string; resolve: (decision: 'always' | 'reject') => void }>();
let listening = false;
/** «Nube (API)»: permisos pendientes y la conversación que se le manda, por proyecto. */
const cloudAsks = new Map<string, (allow: boolean) => void>();
const cloudHistory = new Map<string, { which: string; messages: WireMsg[] }>();
/** Agente local del teléfono: su conversación en texto (sin llamadas estructuradas), por proyecto. */
const localHistory = new Map<string, { which: string; messages: LocalMsg[] }>();
/** Hilo de Codex de una conversación reabierta: el primer mensaje intenta retomarlo. */
const codexResume = new Map<string, string>();
/** Prompt del sistema con que se abrió cada hilo de Codex (hilo → huella): si cambia, va delante del mensaje. */
const codexInstr = new Map<string, string>();
/** «Prompt del sistema» elegido en las opciones del Taller ('' si ninguno). */
const currentInstruction = (path?: string): string => tallerInstruction(optsOf(path));

/**
 * La guía va delante del mensaje solo en el primer turno de cada sesión (o si cambió): queda en el historial del agente y
 * repetirla en cada turno gastaba ≈ 1 100 caracteres por mensaje y adelantaba la compactación. Se repite al empezar una sesión
 * nueva o al reabrir la app.
 */
const instrSent = new Map<string, { key: string; session: string | undefined }>();
function instructionFor(runtime: string, conversation: string, wire: string, path?: string): string {
  const instr = currentInstruction(path);
  const key = instructionKey(instr);
  const session = sessionOf(runtime, conversation);
  const k = `${runtime}:${conversation}`;
  const prev = instrSent.get(k);
  instrSent.set(k, { key, session });
  const same = !!prev && prev.key === key && !!session && (prev.session === session || prev.session === undefined);
  return same ? wire : withInstruction(wire, instr);
}

/** Ids con los que cada CLI retoma el hilo del proyecto (para guardarlos junto a la conversación). */
const sessionIdsOf = (path: string): SessionIds => {
  const ids: SessionIds = {};
  const claude = useSettings.getState().agentSessions[path];
  if (claude) ids.claude = claude;
  const opencode = sessionOf('opencode', `taller:${path}`);
  if (opencode) ids.opencode = opencode;
  const agy = sessionOf('agy', `taller:${path}`);
  if (agy) ids.agy = agy;
  const dsh = sessionOf('dsh', `taller:${path}`);
  if (dsh) ids.dsh = dsh;
  const thread = codex?.threads.get(path);
  if (thread) ids.codex = thread;
  return ids;
};

/** Mensaje claro cuando el Agente local en Mi PC no responde (el error de red crudo no dice qué hacer). */
const pcProblem = (message: string): string =>
  /herramientas/i.test(message)
    ? `${message}\nEl motor de tu PC debe arrancar con soporte de herramientas (llama-server con --jinja) y un modelo cuya plantilla las admita.`
    : /network|fetch|conn|refused|abort|timed? ?out|failed/i.test(message)
      ? 'No se alcanza Mi PC. Enciende el motor en el computador y abre el túnel (Explorar → Mi PC); luego vuelve a enviar.'
      : message;

export const useAgent = create<Store>()((set, get) => {
  const update = (path: string, change: (s: AgentState) => AgentState) =>
    set((st) => ({ chats: { ...st.chats, [path]: change(st.chats[path] ?? emptyAgent) } }));
  const addNote = (path: string, text: string) => update(path, (s) => ({ ...s, items: [...s.items, { kind: 'note', id: nextId(s), text }] }));
  const note = (path: string, text: string) =>
    update(path, (s) => ({ ...s, busy: false, items: [...s.items, { kind: 'note', id: nextId(s), text }] }));
  const idle = (path: string) => {
    rest(path);
    // Mientras se elige un relevo la conversación sigue ocupada: un segundo «terminó» del mismo turno (Codex avisa el error y luego
    // `turn/completed`) no debe dejar que la lista de espera mande algo al agente que se está dejando.
    const choosing = reliefs.get(path)?.inFlight === null;
    update(path, (s) => ({ ...s, busy: choosing ? s.busy : false }));
    afterTurn(path);
  };
  const fail = (path: string, e: unknown) => {
    rest(path);
    note(path, errorSummary(e));
    afterTurn(path);
  };

  /** Acceso de este turno, limitado por los permisos del agente activo. */
  const grant = (path: string, wanted: Access): Access => {
    const agent = agentOf(path);
    const permisos = usePermisosAgente.getState().permisosDe(agent);
    const eff = accesoEfectivo(agent, permisos, wanted);
    turnAccess.set(path, eff);
    return eff;
  };

  /** Guarda el chat vivo en la lista de conversaciones. Falso si no pudo. */
  const persistLive = (path: string): boolean => {
    const live = get().chats[path];
    if (!live) return true;
    return useConvs.getState().save(path, agentOf(path), live.items, sessionIdsOf(path));
  };
  /** Vacía el estado vivo y olvida los ids de sesión (lo guardado en la lista no se toca). */
  const wipe = (path: string) => {
    reliefs.delete(path);
    reliefTurn.delete(path);
    turnAgent.delete(path);
    endWait(path);
    cut(path);
    rest(path);
    useSettings.getState().setAgentSession(path, null);
    saveSession('agy', `taller:${path}`, null);
    saveSession('dsh', `taller:${path}`, null);
    saveSession('opencode', `taller:${path}`, null);
    codex?.threads.delete(path);
    codexResume.delete(path);
    startedAccess.delete(path);
    cloudHistory.delete(path);
    localHistory.delete(path);
    useClaude.getState().forget(path);
    textKeys.delete(path);
    update(path, () => emptyAgent);
  };

  const applyText = (path: string, ev: Extract<WorkshopEvent, { kind: 'text' }>) => {
    const map = textKeys.get(path) ?? new Map<string, string>();
    textKeys.set(path, map);
    const key = ev.id ?? 'turn';
    const id = map.get(key) ?? `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    map.set(key, id);
    update(path, (s) => {
      if (!s.items.some((x) => x.id === id)) return { ...s, items: [...s.items, { kind: 'text', id, text: ev.text, at: Date.now() }] };
      return { ...s, items: s.items.map((x) => (x.id === id && x.kind === 'text' ? { ...x, text: ev.replace ? ev.text : x.text + ev.text } : x)) };
    });
  };

  /** Acumula o reemplaza un bloque de razonamiento (igual que applyText pero con kind 'thinking'). */
  const applyThinking = (path: string, text: string, key: string, replace?: boolean) => {
    const map = textKeys.get(path) ?? new Map<string, string>();
    textKeys.set(path, map);
    const thinkKey = `think:${key}`;
    const id = map.get(thinkKey) ?? `th${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    map.set(thinkKey, id);
    update(path, (s) => {
      if (!s.items.some((x) => x.id === id)) return { ...s, items: [...s.items, { kind: 'thinking', id, text }] };
      return { ...s, items: s.items.map((x) => (x.id === id && x.kind === 'thinking' ? { ...x, text: replace ? text : x.text + text } : x)) };
    });
  };

  const applyTool = (path: string, ev: { kind: 'tool'; id: string; name: string; detail: string; status: 'running' | 'done' | 'error' | 'ask' | 'denied'; output?: string; requestId?: string }) => {
    update(path, (s) => {
      if (!s.items.some((x) => x.id === ev.id)) {
        return { ...s, items: [...s.items, { kind: 'tool', id: ev.id, name: ev.name || 'herramienta', detail: ev.detail, status: ev.status, ...(ev.output ? { output: ev.output } : {}), ...(ev.requestId ? { requestId: ev.requestId } : {}) }] };
      }
      return {
        ...s,
        items: s.items.map((x) =>
          x.id === ev.id && x.kind === 'tool'
            ? { ...x, name: ev.name || x.name, detail: ev.detail || x.detail, status: ev.status, ...(ev.output ? { output: ev.output } : {}) }
            : x,
        ),
      };
    });
  };

  const applyWorkshop = (path: string, events: WorkshopEvent[]) => {
    for (const ev of events) {
      if (ev.kind === 'text') applyText(path, ev);
      else if (ev.kind === 'thinking') applyThinking(path, ev.text, `codex:${Date.now()}`, true);
      else if (ev.kind === 'tool') applyTool(path, ev);
      else if (ev.kind === 'note') addNote(path, ev.text);
      else if (ev.kind === 'idle') idle(path);
    }
  };

  /* ---------- Claude Code (como antes) ---------- */

  const claudeLine = (id: string, line: string) => {
    let hit: LimitHit | null = null;
    // Uso del plan, gasto y modelos de la cuenta (solo las líneas que los traen).
    if (/"type":"(rate_limit_event|result|control_response)"/.test(line)) {
      try {
        const parsed = JSON.parse(line) as Record<string, unknown>;
        // ¿Terminó por el cupo o el crédito? Se mira antes de `take`, que olvida el rechazo anunciado.
        if (parsed.type === 'result') hit = claudeLimit(parsed, pendingRejection(id), Date.now());
        useClaude.getState().take(id, parsed);
      } catch {
        // Línea a medias: se ignora.
      }
    }
    update(id, (s) => applyLine(s, line));
    const s = get().chats[id]!;
    if (s.sessionId) useSettings.getState().setAgentSession(id, s.sessionId);
    if (!s.busy) rest(id);
    // Spec 002, D: Claude Code puede ser quien sigue el pedido (con su otra cuenta). Su turno terminó: el relevo acaba o, si también
    // chocó con el límite, sigue con el siguiente.
    if (!s.busy && /"type":"result"/.test(line) && reliefs.get(id)?.inFlight === 'claude') return afterTurn(id, hit);
    if (hit && !s.busy && (turnAgent.get(id) ?? agentOf(id)) === 'claude') startRelief(id, hit, 'claude');
  };

  /**
   * P129: antes de abrir otro Claude Code en Debian se deja sitio. Android mata con SIGKILL (137) cuando la app pasa de 32 procesos:
   * cada Claude residente trae su proot, su shell y sus herramientas. Se cierran los de otros proyectos que no trabajan (su
   * conversación se retoma sola al volver a escribirles) y, si aun así hay muchos, los huérfanos de antes (Chromium sin cabeza, `claude -p` sin padre).
   */
  const liberarProcesos = async (path: string) => {
    for (const otro of [...startedAccess.keys()]) {
      if (otro !== path && agentRunning(otro) && !get().chats[otro]?.busy) {
        agentStop(otro);
        startedAccess.delete(otro);
      }
    }
    await dejarSitioEnDebian('taller');
  };

  /* `text` es lo que se ve en el chat; `wire`, lo que recibe el agente (con la fase del Método de proyecto, si hay). */
  const claudeSend = (path: string, text: string, share: boolean, wire = text) => {
    update(path, (s) => ({ ...s, busy: true, items: [...s.items, { kind: 'user', id: nextId(s), text, at: Date.now() }] }));
    if (!working.has(path)) working.set(path, keepWorking('Claude Code trabajando…', tallerRoute(path)));
    const eff = grant(path, optsOf(path).access);
    // El prompt del sistema va en la orden de arranque: si cambia, también se reabre.
    const started = `${eff}|${instructionKey(currentInstruction())}|${slotOf('claude')}`;
    void (async () => {
      try {
        // El proceso conserva el modo con que se abrió: si ahora toca otro acceso, se reabre (retoma la conversación).
        if (agentRunning(path) && startedAccess.get(path) !== started) {
          agentStop(path);
          for (let i = 0; i < 30 && agentRunning(path); i++) await new Promise((r) => setTimeout(r, 100));
        }
        if (!agentRunning(path)) {
          await liberarProcesos(path);
          startedAccess.set(path, started);
          const settings = useSettings.getState();
          const key = settings.methodology.proxyUrl ? ((await getProxyKey().catch(() => null)) ?? '') : '';
          await agentStart(path, slotPrefix('claude', slotOf('claude')) + agentScript(path, { ...optsOf(path), access: eff }, settings.agentSessions[path], proxyEnv(settings.methodology.proxyUrl, key)), share);
          // Pide la lista de modelos de la cuenta; no gasta cuota.
          agentSend(path, initializeLine);
        }
        if (!agentSend(path, userLine(wire))) throw new Error('No se pudo enviar el mensaje.');
      } catch (e) {
        fail(path, e);
      }
    })();
  };

  /* ---------- Antigravity ---------- */

  const agySend = (path: string, text: string, share: boolean, wire = text) => {
    const o = optsOf(path);
    const saved = o.model ? useLocalAgents.getState().agy.find((m) => m.id === o.model) : undefined;
    const model = saved?.technical ?? useLocalAgents.getState().agy[0]?.technical;
    update(path, (s) => ({ ...s, busy: true, items: [...s.items, { kind: 'user', id: nextId(s), text, at: Date.now() }] }));
    if (!working.has(path)) working.set(path, keepWorking('Antigravity trabajando…', tallerRoute(path)));
    textKeys.get(path)?.clear();
    const access = grant(path, o.access);
    // En cola ya cuenta como «en marcha»: «Detener» lo saca de la fila en vez de dejarlo arrancar cuando le toque.
    const enCola = new AbortController();
    running.set(path, { agent: 'agy', abort: enCola });
    void (async () => {
      const release = await acquireAgy();
      if (enCola.signal.aborted) {
        release();
        return;
      }
      const id = `agy:taller:${Date.now()}`;
      running.set(path, { agent: 'agy', id });
      pathOfProcess.set(id, path);
      agyReleases.set(id, release);
      try {
        if (!cliInstalled('agy')) throw new Error('Falta Antigravity: instálalo en Perfil → Inicio de sesión.');
        // Antigravity corre dentro de Debian: su carpeta es la de Debian (`/workspace/…`), no la que ve el teléfono.
        agyPrepare(path);
        await agentStart(id, slotPrefix('antigravity', slotOf('antigravity')) + agyTurnScript({ prompt: instructionFor('agy', agyKey(path), wire, path), ...(model ? { model } : {}), conversationId: sessionOf('agy', agyKey(path)), access, cwd: path }), share);
      } catch (e) {
        pathOfProcess.delete(id);
        agyReleases.get(id)?.();
        agyReleases.delete(id);
        running.delete(path);
        fail(path, e);
      }
    })();
  };

  const agyEvent = (id: string, line: string | undefined, code: number | undefined, error: string | undefined) => {
    const path = pathOfProcess.get(id);
    if (!path) return;
    if (line !== undefined) {
      const parsed = parseAgyLine(line);
      if (!parsed) return;
      if (parsed.conversationId) saveSession('agy', agyKey(path), parsed.conversationId);
      const events = agyWorkshopEvents(parsed);
      if (events.some((ev) => ev.kind === 'idle')) endedProcs.add(id);
      applyWorkshop(path, events);
      return;
    }
    pathOfProcess.delete(id);
    agyReleases.get(id)?.();
    agyReleases.delete(id);
    running.delete(path);
    processExit(path, id, 'Antigravity', code, error);
  };

  /**
   * Salió el proceso de un turno de Antigravity o DeepSeek Harness. Si el turno ya había cerrado con su resultado, no se cierra otra
   * vez (si ya empezó otro, o se está eligiendo un relevo, lo dejaría sin «ocupado»); solo, si falló y nadie siguió, se suma su error
   * (Antigravity escribe ahí el aviso del cupo: «Individual quota reached … Resets in 166h56m21s») y se mira de nuevo el límite.
   */
  const processExit = (path: string, id: string, name: string, code: number | undefined, error: string | undefined) => {
    const exitNote = mensajeDeSalida(name, code, error);
    if (endedProcs.delete(id)) {
      const chat = get().chats[path];
      if (code === 0 || !chat || chat.busy || reliefs.has(path) || reliefTurn.get(path) === lastUserId(chat.items)) return;
      addNote(path, exitNote);
      afterTurn(path);
      return;
    }
    if (code !== 0) addNote(path, exitNote);
    idle(path);
  };

  /* ---------- DeepSeek Harness ---------- */

  const dshCount = new Map<string, number>();

  const dshSend = (path: string, text: string, share: boolean, wire = text) => {
    const o = optsOf(path);
    update(path, (s) => ({ ...s, busy: true, items: [...s.items, { kind: 'user', id: nextId(s), text, at: Date.now() }] }));
    if (!working.has(path)) working.set(path, keepWorking('DeepSeek Harness trabajando…', tallerRoute(path)));
    textKeys.get(path)?.clear();
    const access = grant(path, o.access);
    void (async () => {
      const id = `dsh:taller:${Date.now()}`;
      running.set(path, { agent: 'dsh', id });
      pathOfProcess.set(id, path);
      dshCount.set(id, 0);
      try {
        const installed = await linuxRun('command -v dsh >/dev/null 2>&1 && echo si || echo no', false, 20).catch(() => 'no');
        if (!String(installed).includes('si')) throw new Error('Falta DeepSeek Harness: instálalo en Explorar → Instalar todo.');
        const route = await dshRouteFor(o.model, localServerInfos());
        const sessionId = sessionOf('dsh', `taller:${path}`);
        await agentStart(id, dshTurnScript({ prompt: instructionFor('dsh', `taller:${path}`, wire, path), route, access, cwd: path, ...(sessionId ? { sessionId } : {}) }), share);
      } catch (e) {
        pathOfProcess.delete(id);
        dshCount.delete(id);
        running.delete(path);
        fail(path, e);
      }
    })();
  };

  const dshEvent = (id: string, line: string | undefined, code: number | undefined, error: string | undefined) => {
    const path = pathOfProcess.get(id);
    if (!path) return;
    if (line !== undefined) {
      const parsed = parseDshLine(line);
      if (!parsed) return;
      if (parsed.kind === 'session') saveSession('dsh', `taller:${path}`, parsed.sessionId);
      const n = (dshCount.get(id) ?? 0) + (parsed.kind === 'text' ? 1 : 0);
      dshCount.set(id, n);
      const events = dshWorkshopEvents(parsed, n);
      if (events.some((ev) => ev.kind === 'idle')) endedProcs.add(id);
      applyWorkshop(path, events);
      return;
    }
    pathOfProcess.delete(id);
    dshCount.delete(id);
    running.delete(path);
    processExit(path, id, 'DeepSeek Harness', code, error);
  };

  /* ---------- OpenCode ---------- */

  const openCodeSend = (path: string, text: string, wire = text) => {
    const o = optsOf(path);
    const ref = o.model ? modelById(o.model).localAgent : undefined;
    const first = useLocalAgents.getState().openCode[0];
    // P071: sin un modelo fijado a mano y con el reparto activo (no «manual»), el Taller elige según la fase del Método.
    const fase = useMetodo.getState().proyectos[path]?.metodo?.fase;
    const porReparto = !o.model && useSettings.getState().repartoCriterio !== 'manual';
    const porFase = porReparto ? refParaFase(fase) : null;
    const chosen = ref && ref.runtime === 'opencode' ? ref : porFase ?? (first?.providerId && first.modelId ? { runtime: 'opencode' as const, provider: first.providerId, model: first.modelId } : undefined);
    update(path, (s) => ({ ...s, busy: true, items: [...s.items, { kind: 'user', id: nextId(s), text, at: Date.now() }] }));
    if (!working.has(path)) working.set(path, keepWorking('OpenCode trabajando…', tallerRoute(path)));
    textKeys.get(path)?.clear();
    const access = grant(path, o.access);
    const ctrl = new AbortController();
    running.set(path, { agent: 'opencode', abort: ctrl });
    let huboActividad = false;
    const turnoCon = (r: LocalAgentRef) => {
      huboActividad = false;
      return runOpenCodeTurn({
        ref: r,
        prompt: instructionFor('opencode', `taller:${path}`, wire, path),
        sessionKey: `taller:${path}`,
        // OpenCode corre dentro de Debian: su carpeta es la de Debian (con la del teléfono trabajaba en una carpeta vacía).
        directory: path,
        ...(access === 'plan' ? { agent: 'plan' } : {}),
        signal: ctrl.signal,
        sink: {
          text: (chunk, key) => {
            if (chunk) huboActividad = true;
            applyText(path, { kind: 'text', text: chunk, id: key });
          },
          textDone: (full, key) => {
            if (full) huboActividad = true;
            applyText(path, { kind: 'text', text: full, id: key, replace: true });
          },
          reasoning: (chunk, key) => {
            if (chunk) huboActividad = true;
            applyThinking(path, chunk, key);
          },
          tool: (tool) => {
            huboActividad = true;
            applyWorkshop(path, [openCodeToolEvent(tool)]);
          },
          permission: (permissionId, sessionId) => {
            huboActividad = true;
            return new Promise<'always' | 'reject'>((resolve) => {
              const id = `oc-${permissionId}`;
              openCodeAsks.set(id, { sessionId, permissionId, resolve });
              applyTool(path, { kind: 'tool', id, name: 'permiso', detail: 'OpenCode pide permiso para continuar', status: 'ask' });
              // Si se detiene el turno con el permiso en pantalla, la espera termina (se rechaza).
              ctrl.signal.addEventListener('abort', () => {
                openCodeAsks.delete(id);
                resolve('reject');
              }, { once: true });
            });
          },
          form: () => {
            huboActividad = true;
            addNote(path, 'OpenCode hizo una pregunta que este chat no muestra; sigue sin respuesta.');
          },
        },
      });
    };
    void (async () => {
      try {
        if (!chosen) throw new Error('No hay modelos de OpenCode: actualízalos en el selector de agente.');
        try {
          await turnoCon(chosen);
        } catch (e) {
          // P077: el límite del catálogo gratis promueve al mejor Go de la fase, incluso si se había fijado un modelo gratis a mano.
          const go = !ctrl.signal.aborted && !huboActividad ? refGoTrasLimiteGratis(e, fase) : null;
          if (go && (chosen.provider !== go.ref.provider || chosen.model !== go.ref.model)) {
            addNote(path, `El modelo gratis llegó a su límite. Cambio a OpenCode Go para esta fase: ${go.name}.`);
            await turnoCon(go.ref);
            // Si el usuario había fijado un modelo manual, deja el Go que funcionó seleccionado para que «Continua» no vuelva al gratis agotado.
            const actual = optsOf(path);
            if (o.model && actual.agent === 'opencode' && actual.model === o.model) useSettings.getState().setWorkshop({ model: go.id }, path);
          } else {
            // P071 (decisión 3): si el modelo de pago del reparto se queda sin saldo, baja al gratis equivalente sin preguntar.
            const gratis = porReparto && !ctrl.signal.aborted && sinSaldoOpenCode(e) ? refParaFase(fase, true) : null;
            if (gratis && !(chosen.provider === gratis.provider && chosen.model === gratis.model)) {
              addNote(path, `Sin saldo del plan de pago: sigo con el modelo gratis (${gratis.model}).`);
              await turnoCon(gratis);
            } else throw e;
          }
        }
        idle(path);
      } catch (e) {
        if (ctrl.signal.aborted) idle(path);
        else fail(path, e);
      } finally {
        running.delete(path);
      }
    })();
  };

  /* ---------- Codex ---------- */

  const codexCall = (method: string, params: Record<string, unknown> = {}): Promise<unknown> => {
    if (!codex) return Promise.reject(new Error('Codex no está encendido.'));
    const id = codex.next++;
    const current = codex;
    return new Promise((resolve, reject) => {
      current.pending.set(id, { resolve, reject });
      if (!agentSend(current.id, codexRequest(id, method, params))) {
        current.pending.delete(id);
        reject(new Error('No se pudo enviar a Codex.'));
      }
    });
  };

  const codexEnsure = async (share: boolean): Promise<CodexState> => {
    // Si se eligió otra cuenta, el servidor se reabre con ella (los hilos siguen: comparten el historial).
    if (codex?.alive && codexSlot !== slotOf('codex')) {
      // El servidor es de todos los proyectos: si otro está en pleno turno de Codex, cerrarlo le cortaría el trabajo.
      if ([...running.values()].some((r) => r.agent === 'codex')) {
        throw new Error('Otra conversación de Codex sigue trabajando con la otra cuenta. Espera a que termine para cambiar de cuenta.');
      }
      // Los hilos abiertos se retoman con la otra cuenta en su primer mensaje (comparten `sessions`): sin esto, empezaban de cero.
      for (const [path, thread] of codex.threads) codexResume.set(path, thread);
      agentStop(codex.id);
      codex = null;
      for (let i = 0; i < 30 && agentRunning('codex:taller'); i++) await new Promise((r) => setTimeout(r, 100));
    }
    if (codex?.alive) {
      const abierto = codex;
      if (codexReady) await codexReady;
      return abierto;
    }
    if (!cliInstalled('codex')) throw new Error('Falta Codex: instálalo desde Perfil → Inicio de sesión (o la terminal).');
    const state: CodexState = { id: 'codex:taller', alive: true, next: 1, pending: new Map(), threads: new Map(), projects: new Map() };
    codex = state;
    codexSlot = slotOf('codex');
    const abrir = (async () => {
      await agentStart(state.id, `${slotPrefix('codex', codexSlot)}exec codex -c 'sandbox_mode="danger-full-access"' app-server`, share);
      // El servidor de Codex no negocia versión: solo se presenta el cliente.
      await codexCall('initialize', { clientInfo: { name: 'pyrohorns', title: 'PyroHorns', version: '1' } });
      // Un solo inicio de Codex: la cuenta se asocia en Perfil. Sin ella se avisa ya, no tras ≈ 30 s de reintentos y un 401.
      // Si la pregunta falla (otra versión), se sigue como antes.
      if (codexFaltaCuenta(await codexCall('account/read', {}).catch(() => null))) throw new Error(codexSinCuenta(codexSlot));
    })();
    codexReady = abrir;
    try {
      await abrir;
    } catch (e) {
      codex = null;
      // Se cierra: al volver a intentarlo arranca de nuevo y lee la cuenta recién asociada.
      agentStop(state.id);
      throw e;
    } finally {
      if (codexReady === abrir) codexReady = null;
    }
    // El círculo de uso del Taller parte con la cifra de ahora, no con la del último turno.
    void readCodexUsage();
    return state;
  };

  /** Suma un aviso de cupo de Codex (o la respuesta de `account/rateLimits/read`) y, si ya se alcanzó, lo anota agotado. */
  const applyCodexLimits = (params: unknown) => {
    // El cupo de la cuenta (no de un hilo): se guarda para cambiar antes de agotarse y, si ya se alcanzó, se anota agotado.
    const cupo = useAgentCupo.getState();
    const now = Date.now();
    const usage = mergeCodexUsage(cupo.codex, params, now);
    if (usage !== cupo.codex) cupo.setCodex(usage);
    const until = codexReachedUntil(usage, params, now);
    // El cupo es de la cuenta con que corre el servidor (spec 002, D).
    const key = cupoKey(AGENT_QUOTA_PROVIDER.codex ?? 'codex', codexSlot);
    if (until && key) cupo.mark(key, until);
  };

  /** Pregunta a Codex su uso del plan. Sin cuenta o sin red no cambia nada. */
  const readCodexUsage = async () => {
    const result = await codexCall('account/rateLimits/read', { excludeResetCreditDetails: true }).catch(() => null);
    const update = codexReadAsUpdate(result);
    if (update) applyCodexLimits(update);
  };

  const codexSend = (path: string, text: string, share: boolean, wire = text) => {
    const o = optsOf(path);
    // Codex lleva un solo servidor para todo: con otra conversación del proyecto trabajando no se mezcla (decidido el 2026-12-20).
    turnAccess.set(path, o.access);
    update(path, (s) => ({ ...s, busy: true, items: [...s.items, { kind: 'user', id: nextId(s), text, at: Date.now() }] }));
    if (!working.has(path)) working.set(path, keepWorking('Codex trabajando…', tallerRoute(path)));
    textKeys.get(path)?.clear();
    void (async () => {
      try {
        const state = await codexEnsure(share);
        const instr = currentInstruction(path);
        const own = instr ? { developerInstructions: instr } : {};
        let thread = state.threads.get(path);
        const hint = codexResume.get(path);
        if (!thread && hint) {
          codexResume.delete(path);
          try {
            // Codex corre dentro de Debian: su carpeta es la de Debian. Con `cwd` también se corrigen los hilos que nacieron en otra.
            const back = (await codexCall('thread/resume', { threadId: hint, cwd: path, ...own })) as { thread?: { id?: string } } | null;
            thread = back?.thread?.id ?? hint;
            codexInstr.set(thread, instructionKey(instr));
            state.threads.set(path, thread);
            state.projects.set(thread, path);
          } catch {
            // Codex ya no conserva ese hilo: se empieza uno nuevo.
          }
        }
        if (!thread) {
          const result = (await codexCall('thread/start', { cwd: path, ...own })) as { thread?: { id?: string } } | null;
          thread = result?.thread?.id;
          if (!thread) throw new Error('Codex no devolvió el hilo.');
          codexInstr.set(thread, instructionKey(instr));
          state.threads.set(path, thread);
          state.projects.set(thread, path);
        }
        running.set(path, { agent: 'codex', thread });
        // Codex no deja cambiar las instrucciones de un hilo abierto: si el prompt cambió, va delante del mensaje.
        const sent = (codexInstr.get(thread) ?? '') === instructionKey(instr) ? wire : withInstruction(wire, instr);
        // `cwd` en cada turno: un hilo abierto antes de este arreglo seguiría en la carpeta equivocada.
        const params: Record<string, unknown> = { threadId: thread, input: [{ type: 'text', text: sent }], cwd: path };
        const model = o.model && useLocalAgents.getState().codex.some((m) => m.technical === o.model) ? o.model : undefined;
        if (model) params.model = model;
        await codexCall('turn/start', params);
      } catch (e) {
        running.delete(path);
        fail(path, e);
      }
    })();
  };

  /* ---------- API en la nube (DeepSeek, Gemini, OpenRouter…) ---------- */

  /** La shell de Debian que usan los agentes que trabajan en el repositorio (Nube y Agente local). */
  const debianShell = (share: boolean) => async (script: string, seconds: number) => {
    const raw = await linuxRun(script, share, seconds);
    const cut = raw.indexOf('\n');
    return { code: Number(raw.slice(0, cut)), output: raw.slice(cut + 1) };
  };
  /** Lo que ve el usuario de un agente propio: texto, razonamiento, tarjetas de herramientas y permisos. */
  const agentSink = (path: string, ctrl: AbortController) => ({
    text: (chunk: string, id: string) => applyText(path, { kind: 'text', text: chunk, id }),
    reasoning: (chunk: string, id: string) => applyThinking(path, chunk, id),
    tool: (card: { id: string; name: string; detail: string; status: 'running' | 'ask' | 'done' | 'error' | 'denied'; output?: string }) => applyTool(path, { kind: 'tool', ...card }),
    note: (message: string) => addNote(path, message),
    permission: (id: string) =>
      new Promise<boolean>((resolve) => {
        cloudAsks.set(id, resolve);
        ctrl.signal.addEventListener('abort', () => {
          cloudAsks.delete(id);
          resolve(false);
        }, { once: true });
      }),
  });

  /** «target»: el Agente local en Mi PC usa este mismo bucle con el motor del ordenador como proveedor. */
  /** Falso si no llegó a empezar (sin proveedor, o CostGuard no lo autorizó: lo dice en el chat). */
  const cloudSend = async (
    path: string,
    text: string,
    share: boolean,
    target?: { providerId: string; apiModel: string },
    _retries = 0,
    wire = text,
    tried: string[] = [],
    isLocal = target?.providerId === MY_PC.id,
  ): Promise<boolean> => {
    const o = optsOf(path);
    // SMO-7 Orchestrator: selección + autorización + disponibilidad unificada.
    const pre = await orchestrator.preSend({
      text,
      context: 'workshop',
      agent: isLocal ? 'local' : 'cloud',
      projectPath: path,
      fixedProvider: target?.providerId ?? o.cloudProvider ?? undefined,
      fixedModel: target?.apiModel ?? o.model ?? undefined,
    });
    if (!pre.allowed) {
      note(path, pre.reason ?? 'Elige un proveedor y un modelo en las opciones del Taller (☰ → Opciones).');
      return false;
    }
    let providerId = pre.providerId!;
    let apiModel = pre.modelId!.includes(':') ? pre.modelId!.split(':').slice(1).join(':') : pre.modelId!;
    const reservationId = pre.reservationId;
    // La conversación con sus herramientas se conserva mientras no cambie de modelo; si no, se rehace con lo que se ve.
    const which = `${providerId}/${apiModel}`;
    let history = cloudHistory.get(path);
    if (!history || history.which !== which) {
      const messages: WireMsg[] = [];
      for (const x of get().chats[path]?.items ?? []) {
        if (x.kind === 'user') messages.push({ role: 'user', content: x.text });
        else if (x.kind === 'text') messages.push({ role: 'assistant', content: x.text });
      }
      history = { which, messages };
      cloudHistory.set(path, history);
    }
    if (_retries === 0) {
      history.messages.push({ role: 'user', content: wire });
      update(path, (s) => ({ ...s, busy: true, items: [...s.items, { kind: 'user', id: nextId(s), text, at: Date.now() }] }));
    } else {
      // En un reintento de failover el mensaje del usuario ya está en `items`: no se duplica ni en la vista ni en el envío.
      const lastUser = history.messages.map((m, i) => (m.role === 'user' ? i : -1)).filter((i) => i >= 0).pop();
      if (lastUser !== undefined) history.messages[lastUser] = { role: 'user', content: wire };
      else history.messages.push({ role: 'user', content: wire });
      update(path, (s) => ({ ...s, busy: true }));
    }
    const messages = history.messages;
    if (!working.has(path)) working.set(path, keepWorking(isLocal ? 'Agente local trabajando…' : 'Nube trabajando…', tallerRoute(path)));
    textKeys.get(path)?.clear();
    const access = grant(path, o.access);
    const ctrl = new AbortController();
    running.set(path, { agent: isLocal ? 'local' : 'cloud', abort: ctrl });
    // SMO-5: checkpoint de continuidad para esta tarea.
    const checkpoint = orchestrator.createCheckpoint({
      agent: isLocal ? 'local' : 'cloud',
      provider: providerId,
      model: apiModel,
      projectPath: path,
      reservationId: reservationId ?? undefined,
      conversationId: path,
    });
    void (async () => {
      try {
        const provider = [...CLOUD_COMPANIES, MY_PC].find((c) => c.id === providerId);
        if (!provider) throw new Error(`Proveedor «${providerId}» no encontrado.`);
        const key = await agentCloudKey(provider.id);
        if (!key && !provider.keyless) throw new Error(`Falta la clave de ${provider.name}. Añádela en Perfil → Agente en la nube.`);
        if (!linuxState('debian').installed) throw new Error('Para trabajar en el repositorio hace falta Debian: instálalo en Explorar → Terminal.');
        await runCloudAgent({
          url: provider.chatUrl,
          providerId: provider.id,
          providerName: provider.name,
          apiModel: resolveCloudApiModel(provider.id, apiModel, text),
          key,
          access,
          directory: path,
          agent: isLocal ? 'local' : 'cloud',
          graph: useSettings.getState().methodology.map && useSettings.getState().methodProjects.includes(path),
          instruction: currentInstruction(path),
          messages,
          maxContextTokens: useSettings.getState().tallerMaxTokens,
          fetcher: expoFetch as unknown as AgentFetch,
          shell: debianShell(share),
          signal: ctrl.signal,
          sink: agentSink(path, ctrl),
        });
        const lastItems = get().chats[path]?.items ?? [];
        const lastText = [...lastItems].reverse().find((x) => x.kind === 'text');
        if (lastText && 'text' in lastText) {
          taskContinuity.update(checkpoint.id, { lastMessage: lastText.text.slice(0, 500) });
        }
        orchestrator.completeCheckpoint(checkpoint.id);
        idle(path);
      } catch (e) {
        if (ctrl.signal.aborted) {
          orchestrator.failCheckpoint(checkpoint.id);
          idle(path);
        } else {
          orchestrator.failCheckpoint(checkpoint.id);
          const message = e instanceof Error ? e.message : errorSummary(e);
          const category = e instanceof CloudAgentError && e.status ? classifyHttpError(e.status, e.detail) : 'server_error';
          const noTools = e instanceof CloudAgentError && Boolean(e.noTools);
          const skipFailover = isLocal || noTools || category === 'auth_error';
          const nextTried = [...new Set([...tried, providerId])];
          const estTokens = Math.ceil(messages.reduce((n, m) => n + (m.content?.length ?? 0), 2500) / 4);
          const fo = skipFailover
            ? { found: false as const, alternative: null, reason: '', requiresAuth: false, attempt: null }
            : orchestrator.onExecutionError(providerId, `${providerId}:${apiModel}`, category, {
                excludeProviders: [...nextTried, 'pollinations'],
                cloudOnly: true,
                estimatedContext: estTokens,
                strict: true,
              });
          if (fo.found && fo.alternative && !fo.requiresAuth && _retries < 2) {
            const altProvider = fo.alternative.provider;
            const altModel = fo.alternative.id.includes(':') ? fo.alternative.id.split(':').slice(1).join(':') : fo.alternative.id;
            diag('taller', 'failover_reintento', { from: providerId, to: altProvider, reason: category });
            const fromName = [...CLOUD_COMPANIES, MY_PC].find((c) => c.id === providerId)?.name ?? providerId;
            note(path, `${fromName} falló (${category}); probando con ${fo.alternative.name}…`);
            const xfer = transferManager.prepare({
              reason: 'execution_error',
              fromAgent: isLocal ? 'local' : 'cloud',
              projectPath: path,
              checkpointId: checkpoint.id,
              context: { nextAction: `Reintentar con ${altProvider}` },
            });
            transferManager.selectTarget(xfer.id);
            transferManager.execute(xfer.id);
            cloudHistory.delete(path);
            void cloudSend(path, text, share, { providerId: altProvider, apiModel: altModel }, _retries + 1, wire, nextTried, false);
            return;
          }
          diag('taller', isLocal ? 'local_pc_fallo' : 'nube_fallo', { error: errorSummary(e) });
          rest(path);
          note(path, isLocal ? pcProblem(message) : message);
          afterTurn(path);
        }
      } finally {
        running.delete(path);
        if (reservationId) orchestrator.settle(reservationId, null);
        // SMO-6: registrar uso del Taller.
        orchestrator.recordUsage({
          agent: isLocal ? 'local' : 'cloud',
          provider: providerId,
          model: apiModel,
          projectPath: path,
          inputTokens: 0,
          outputTokens: 0,
        });
      }
    })();
    return true;
  };

  /** Agente local en el teléfono: el modelo del propio motor trabaja en el proyecto con las herramientas de la Nube. */
  const localPhoneSend = (path: string, text: string, share: boolean, wire = text) => {
    const o = optsOf(path);
    const problem = phoneModelProblem(o.model);
    if (problem) return note(path, problem);
    const model = LOCAL_MODELS.find((m) => m.id === o.model)!;
    let history = localHistory.get(path);
    if (!history || history.which !== model.id) {
      const messages: LocalMsg[] = [];
      for (const x of get().chats[path]?.items ?? []) {
        if (x.kind === 'user') messages.push({ role: 'user', content: x.text });
        else if (x.kind === 'text') messages.push({ role: 'assistant', content: x.text });
      }
      history = { which: model.id, messages };
      localHistory.set(path, history);
    }
    history.messages.push({ role: 'user', content: wire });
    const messages = history.messages;
    update(path, (s) => ({ ...s, busy: true, items: [...s.items, { kind: 'user', id: nextId(s), text, at: Date.now() }] }));
    if (!working.has(path)) working.set(path, keepWorking('Agente local trabajando…', tallerRoute(path)));
    textKeys.get(path)?.clear();
    const access = grant(path, o.access);
    const ctrl = new AbortController();
    running.set(path, { agent: 'local', abort: ctrl });
    void (async () => {
      try {
        if (!linuxState('debian').installed) throw new Error('Para trabajar en el repositorio hace falta Debian: instálalo en Explorar → Terminal.');
        await runLocalAgent({
          access,
          directory: path,
          graph: useSettings.getState().methodology.map && useSettings.getState().methodProjects.includes(path),
          // El modelo del teléfono tiene poco contexto: solo el prompt elegido, sin la guía de tarjetas.
          instruction: workshopInstruction(optsOf(path)),
          messages,
          generate: phoneGenerate(model),
          shell: debianShell(share),
          signal: ctrl.signal,
          sink: agentSink(path, ctrl),
          agent: 'local',
        });
        idle(path);
      } catch (e) {
        if (ctrl.signal.aborted) idle(path);
        else {
          diag('taller', 'local_telefono_fallo', { error: errorSummary(e) });
          rest(path);
          note(path, e instanceof Error ? e.message : errorSummary(e));
        }
      } finally {
        running.delete(path);
      }
    })();
  };

  const localSend = (path: string, text: string, share: boolean, wire = text) => {
    if ((optsOf(path).localWhere ?? 'phone') === 'pc') void cloudSend(path, text, share, { providerId: MY_PC.id, apiModel: 'local' }, 0, wire);
    else localPhoneSend(path, text, share, wire);
  };

  /* ---------- Relevo entre agentes ---------- */

  /** Manda un turno al agente indicado. Falso solo si la Nube no llegó a empezar (sin proveedor, o CostGuard no lo autorizó). */
  const dispatch = async (agent: WorkshopAgent, path: string, text: string, share: boolean, wire: string): Promise<boolean> => {
    turnAgent.set(path, agent);
    if (agent === 'claude') claudeSend(path, text, share, wire);
    else if (agent === 'agy') agySend(path, text, share, wire);
    else if (agent === 'dsh') dshSend(path, text, share, wire);
    else if (agent === 'opencode') openCodeSend(path, text, wire);
    else if (agent === 'cloud') return cloudSend(path, text, share, undefined, 0, wire);
    else if (agent === 'local') localSend(path, text, share, wire);
    else codexSend(path, text, share, wire);
    return true;
  };

  /** Anota al agente sin cupo hasta la hora que dio (y lo recuerda al cerrar la app): ni el envío ni el relevo le mandan trabajo hasta entonces. */
  const markLimited = (agent: WorkshopAgent, hit: LimitHit, path?: string) => {
    const key = quotaKeyOf(agent, path);
    if (key && hit.resetsAt) useAgentCupo.getState().mark(key, hit.resetsAt * 1000);
  };

  /** Empieza a buscar quién sigue con el pedido (tras un turno que chocó con el límite, o antes de enviar). */
  const beginRelief = (path: string, init: { request: string; from: WorkshopAgent; work: TurnWork; hit: LimitHit; direct: Relief['direct']; limited?: WorkshopAgent[]; tried?: WorkshopAgent[]; manual?: boolean }) => {
    const o = optsOf(path);
    // Continuidad del SMO: la tarea queda interrumpida, con lo que alcanzó a hacer.
    const checkpoint = orchestrator.createCheckpoint({ agent: init.from, provider: quotaKeyOf(init.from, path) ?? init.from, projectPath: path, conversationId: path });
    taskContinuity.update(checkpoint.id, { status: 'interrupted', operationsPerformed: init.work.steps.slice(-20), lastMessage: init.work.lastText ? redactSecrets(init.work.lastText).slice(0, 300) : null });
    reliefs.set(path, {
      token: ++reliefSeq,
      request: init.request,
      limited: init.limited ?? [init.from],
      direct: init.direct,
      tried: init.tried ?? [],
      work: init.work,
      hit: init.hit,
      prev: { agent: o.agent, model: o.model, cloudProvider: o.cloudProvider },
      share: shares.get(path) ?? false,
      inFlight: null,
      transferId: null,
      checkpointId: checkpoint.id,
      ...(init.manual ? { manual: true } : {}),
      cuentas: [],
      accountSkips: [],
    });
    if (init.manual) manualHops.set(path, [...(init.tried ?? [])]);
    diag('taller', init.manual ? 'salto_manual' : init.direct ? 'relevo_directo' : 'relevo_inicio', { de: init.from, tipo: init.direct?.ahead.reason ?? init.hit.kind, semanal: init.hit.weekly ? 1 : 0 });
    // Ocupado mientras se elige: la lista de espera no debe mandar nada al agente que se deja.
    update(path, (s) => ({ ...s, busy: true }));
    void hop(path).catch(() => giveUp(path));
  };

  /**
   * Un turno terminó por el cupo, el crédito o el límite de peticiones de su agente (Claude Code lo dice en su `result`; los demás, en
   * su aviso de error): si el relevo está activo, otro agente sigue con el pedido. El mismo turno no dispara dos relevos.
   */
  const startRelief = (path: string, hit: LimitHit, from: WorkshopAgent) => {
    markLimited(from, hit, path);
    if (!useSmoConfig.getState().agentRelief.enabled || reliefs.has(path)) return;
    const items = get().chats[path]?.items ?? [];
    const userId = lastUserId(items);
    if (userId && reliefTurn.get(path) === userId) return;
    if (userId) reliefTurn.set(path, userId);
    beginRelief(path, { request: pendingRequest(items), from, work: turnWork(items), hit, direct: null });
  };

  /** Agentes cuyo cupo la app conoce antes de enviar: por su propio aviso (los tres) o por el uso que publican (Claude Code y Codex). */
  const AHEAD_AGENTS: readonly WorkshopAgent[] = ['claude', 'codex', 'agy'];

  /** ¿El agente ya consta sin cupo, o pasó del umbral de «cambiar antes de agotarse»? */
  const aheadOf = (agent: WorkshopAgent, path?: string): AheadHit | null => {
    if (!AHEAD_AGENTS.includes(agent)) return null;
    const relief = useSmoConfig.getState().agentRelief;
    const key = quotaKeyOf(agent, path);
    const now = Date.now();
    const limits = agent === 'claude' ? useClaude.getState().limits : null;
    const codexUsage = agent === 'codex' ? useAgentCupo.getState().codex : null;
    const fiveHour = current(limits?.fiveHour, now);
    // El cambio anticipado responde al uso activo de 5 horas; la ventana semanal se informa aparte, pero no decide este aviso.
    const windows = agent === 'claude' ? claudeDailyWindows(fiveHour ? { fiveHour } : null) : [codexUsage?.primary, codexUsage?.secondary];
    return aheadOfLimit({ exhaustedUntilMs: key ? quotaManager.exhaustedUntil(key) : null, windows, early: relief.early, threshold: relief.earlyAt, now });
  };

  /**
   * Antes de enviar: si el agente elegido ya consta sin cupo (su aviso dijo hasta cuándo) o, con «cambiar antes de agotarse», pasó del
   * umbral, el mensaje va directo al relevo (no se gasta un turno en un error seguro ni se corta a la mitad). Verdadero si lo tomó.
   */
  const sendAhead = (path: string, text: string, via: MetodoVia, agent: WorkshopAgent): boolean => {
    // Las órdenes de la app («/understand»…) son para ese agente; con un relevo en marcha, lo decide el relevo.
    if (via === 'app' || !useSmoConfig.getState().agentRelief.enabled || reliefs.has(path)) return false;
    const ahead = aheadOf(agent, path);
    if (!ahead) return false;
    beginRelief(path, { request: text, from: agent, work: { steps: [], files: [], lastText: null }, hit: ahead.hit, direct: { via, ahead } });
    return true;
  };

  /**
   * Nadie puede seguir: se avisa en el chat y en el celular por qué (con cada agente y su motivo) y queda lo de siempre (el agente de
   * antes y, con Claude Code, la tarjeta de espera si se sabe cuándo vuelve). Si ya se había pasado a algún relevo, se vuelve a él.
   * Si el mensaje iba directo al relevo y nadie lo tomó, va igual al agente elegido: puede que su cupo ya haya vuelto.
   */
  const giveUp = (path: string, skipped: readonly ReliefSkip[] = []) => {
    const st = reliefs.get(path);
    reliefs.delete(path);
    if (!st) return;
    const from = st.limited[st.limited.length - 1] ?? 'claude';
    const when = st.hit.resetsAt ? resetText(st.hit.resetsAt, Date.now()) : '';
    const why = [...st.accountSkips, ...skipped.map((x) => ({ name: AGENT_NAME[x.agent], why: x.why }))];
    if (st.direct && !st.tried.length && !st.switched) {
      if (st.checkpointId) orchestrator.failCheckpoint(st.checkpointId);
      addNote(path, directFallbackNote({ from: AGENT_NAME[from], ahead: st.direct.ahead, when, skipped: why }));
      diag('taller', 'relevo_directo_sin_agente', { de: from });
      void dispatch(from, path, st.request, st.share, metodoEnvio(path, st.request, from, st.direct.via));
      return;
    }
    let back: string | undefined;
    if (st.tried.length) {
      useSettings.getState().setWorkshop(st.prev, path);
      back = AGENT_NAME[st.prev.agent ?? 'claude'];
    }
    addNote(path, noReliefNote({ from: AGENT_NAME[from], hit: st.hit, when, skipped: why, again: st.limited.length > 1, ...(back ? { back } : {}), ...(st.manual ? { manual: true } : {}) }));
    const alert = noReliefAlert({ from: AGENT_NAME[from], hit: st.hit, when, skipped: why });
    phoneNotice(`relevo:${path}`, alert.title, alert.text, tallerRoute(path));
    diag('taller', 'relevo_sin_agente', { probados: st.tried.length });
    update(path, (s) => ({ ...s, busy: false }));
  };

  /**
   * Spec 002, corrección D: el agente que llegó a su límite sigue con su otra cuenta si tiene sesión y cupo (una vez por pedido).
   * Claude Code y Codex retoman la misma conversación (comparten el historial entre cuentas); Antigravity recibe el traspaso. Verdadero
   * si ya no hay que buscar otro agente (siguió con la otra cuenta, o se detuvo mientras se comprobaba).
   */
  const otherAccount = async (path: string, st: Relief, token: number): Promise<boolean> => {
    const from = st.limited[st.limited.length - 1];
    if (!from || st.manual || !wantsOtherAccount(useSmoConfig.getState().agentRelief, from, st.cuentas)) return false;
    st.cuentas.push(from);
    const service = dualOfAgent(from);
    if (!service) return false;
    const now = slotOf(service);
    const other = otraCuenta(now);
    const probe = await probeOtherAccount(from, other, st.share).catch(() => ({ ready: false, why: 'no se pudo comprobar' }));
    if (reliefs.get(path)?.token !== token) return true;
    if (!probe.ready) {
      st.accountSkips.push({ name: `${AGENT_NAME[from]} · ${SLOT_LABEL[other]}`, why: probe.why ?? 'no está lista' });
      diag('taller', 'relevo_cuenta_descartada', { agente: from, motivo: probe.why ?? '' });
      return false;
    }
    cambiarCuentaAgente(service, other);
    st.switched = true;
    // Envío directo (ya constaba sin cupo o pasó del umbral) mientras nadie haya chocado después.
    const direct = st.limited.length === 1 ? st.direct : null;
    const when = st.hit.resetsAt ? resetText(st.hit.resetsAt, Date.now()) : '';
    const fromName = `${AGENT_NAME[from]} · ${SLOT_LABEL[now]}`;
    addNote(path, accountReliefNote({ agent: AGENT_NAME[from], from: SLOT_LABEL[now], to: SLOT_LABEL[other], when, ...(direct ? { ahead: direct.ahead } : { hit: st.hit }) }));
    notificationManager.failover(fromName, `${AGENT_NAME[from]} · ${SLOT_LABEL[other]}`, direct?.ahead.reason === 'umbral' ? 'cupo casi agotado.' : 'límite de uso.');
    diag('taller', 'relevo_cuenta', { agente: from, a: other });
    const shared = SHARED_HISTORY_AGENTS.includes(from);
    // Claude Code y Codex: la misma conversación sigue, así que basta el pedido (directo) o «continúa». Antigravity empieza otra.
    const message = direct
      ? shared
        ? st.request
        : directMessage({ from: fromName, ahead: direct.ahead, request: st.request, project: path })
      : shared
        ? accountResumeMessage({ agent: AGENT_NAME[from], from: SLOT_LABEL[now], to: SLOT_LABEL[other] })
        : handoffMessage({ request: st.request, limited: [fromName], work: st.work, project: path });
    const shown = direct ? st.request : message;
    st.inFlight = from;
    await dispatch(from, path, shown, st.share, metodoEnvio(path, message, from, direct?.via ?? 'seguir'));
    return true;
  };

  /** Elige el siguiente relevo de la lista y le pasa el pedido en un turno nuevo. Nunca vuelve a uno que ya chocó con este pedido. */
  const hop = async (path: string): Promise<void> => {
    const st = reliefs.get(path);
    if (!st) return;
    const token = st.token;
    // Spec 002, D: primero, el mismo agente con su otra cuenta.
    if (await otherAccount(path, st, token)) return;
    if (reliefs.get(path)?.token !== token) return;
    const order = useSmoConfig.getState().agentRelief.order;
    const pick = st.tried.length >= MAX_RELIEF_HOPS ? { choice: null, skipped: [] } : await chooseRelief(order, [...st.limited, ...st.tried], (a) => probeRelief(a, st.share, path));
    // Se detuvo o se borró la conversación mientras se elegía.
    if (reliefs.get(path)?.token !== token) return;
    for (const skip of pick.skipped) {
      diag('taller', 'relevo_descartado', { agente: skip.agent, motivo: skip.why });
      if (skip.needsAuth) notificationManager.authRequired(skip.model || AGENT_NAME[skip.agent], AGENT_NAME[skip.agent]);
    }
    const choice = pick.choice;
    if (!choice) return giveUp(path, pick.skipped);
    st.tried.push(choice.agent);
    const from = st.limited[st.limited.length - 1]!;
    // Envío directo mientras ningún relevo haya chocado con su límite; si uno choca, sigue como un relevo de siempre.
    const direct = st.limited.length === 1 ? st.direct : null;
    useSettings.getState().setWorkshop({ agent: choice.agent, model: choice.model, ...(choice.provider ? { cloudProvider: choice.provider } : {}) }, path);
    const when = st.hit.resetsAt ? resetText(st.hit.resetsAt, Date.now()) : '';
    addNote(
      path,
      st.manual
        ? manualReliefNote({ from: AGENT_NAME[from], to: AGENT_NAME[choice.agent], model: choice.modelLabel })
        : direct
          ? directNote({ from: AGENT_NAME[from], ahead: direct.ahead, when, to: AGENT_NAME[choice.agent], model: choice.modelLabel })
          : reliefNote({ from: AGENT_NAME[from], hit: st.hit, when, to: AGENT_NAME[choice.agent], model: choice.modelLabel, again: st.limited.length > 1 }),
    );
    notificationManager.failover(AGENT_NAME[from], AGENT_NAME[choice.agent], st.manual ? 'salto manual.' : st.hit.kind === 'funds' ? 'sin crédito.' : direct?.ahead.reason === 'umbral' ? 'cupo casi agotado.' : 'límite de uso.');
    const xfer = transferManager.prepare({
      reason: st.manual ? 'manual' : st.hit.kind === 'funds' ? 'agent_unavailable' : 'quota_exhausted',
      fromAgent: from,
      projectPath: path,
      conversationId: path,
      ...(st.checkpointId ? { checkpointId: st.checkpointId } : {}),
      context: { taskDescription: redactSecrets(st.request).slice(0, 300), operationsCompleted: st.work.steps.slice(-20), filesModified: st.work.files, nextAction: 'Revisar git status y git diff, y terminar el pedido.' },
    });
    transferManager.assign(xfer.id, choice.agent);
    transferManager.execute(xfer.id);
    st.transferId = xfer.id;
    if (st.manual) {
      const used = manualHops.get(path) ?? [];
      if (!used.includes(choice.agent)) manualHops.set(path, [...used, choice.agent]);
    }
    diag('taller', 'relevo', { de: from, a: choice.agent, salto: st.tried.length });
    // El relevo trabaja con sus propios permisos y opciones: solo cambia el agente (y su modelo).
    // Las imágenes del pedido: si el relevo no las ve, recibe también el texto que la app lee de ellas (el traspaso recorta el pedido).
    const { message: asked, block: known } = splitImageTexts(st.request);
    const texts = known || (await imageTextsOfRequest(asked, choice.agent, !!useSettings.getState().methodology.proxyUrl, hostPath(path, linuxState('debian').workspace), readAttachedImages).catch(() => ''));
    // Se detuvo o se borró la conversación mientras se leían las imágenes.
    if (reliefs.get(path)?.token !== token) return;
    // Recién ahora se espera su turno: un «terminó» atrasado del anterior no debe darlo por hecho.
    st.inFlight = choice.agent;
    // Directo: en el chat queda tu mensaje tal cual; el relevo lo recibe completo con el contexto. Si no, el traspaso de siempre.
    const message = direct
      ? joinImageTexts(directMessage({ from: AGENT_NAME[from], ahead: direct.ahead, request: asked, project: path }), texts)
      : joinImageTexts(handoffMessage({ request: asked, limited: st.limited.map((a) => AGENT_NAME[a]), ...(st.manual ? { manual: true } : {}), work: st.work, project: path }), texts);
    const shown = direct ? st.request : message;
    // Con un Método de proyecto en curso, el relevo recibe la misma fase (en Hacer, desde la primera tarea sin marcar de tasks.md).
    const wire = metodoEnvio(path, message, choice.agent, direct?.via ?? 'seguir');
    if (await dispatch(choice.agent, path, shown, st.share, wire)) return;
    // CostGuard no autorizó la Nube (ya lo dijo en el chat): se prueba el siguiente.
    if (reliefs.get(path)?.token !== token) return;
    transferManager.fail(xfer.id);
    st.inFlight = null;
    update(path, (s) => ({ ...s, busy: true }));
    return hop(path);
  };

  /**
   * Fin de un turno de cualquier agente. Si era un relevo y también chocó con un límite, se prueba el siguiente (sin volver a uno que
   * ya chocó); si terminó de otro modo, el relevo acabó. Si no había relevo y el turno chocó con el límite de su agente, empieza uno.
   */
  const afterTurn = (path: string, known?: LimitHit | null) => {
    const st = reliefs.get(path);
    // Se está eligiendo un relevo: este «terminó» es del turno que ya se dejó.
    if (st && !st.inFlight) return;
    const items = get().chats[path]?.items ?? [];
    const now = Date.now();
    // Claude Code lo dice en su `result` (`claudeLimit`); los demás, en su aviso de error.
    const hit = known !== undefined ? (known ?? turnLimit(items, now)) : turnLimit(items, now);
    if (!st) {
      const agent = turnAgent.get(path) ?? agentOf(path);
      // Claude Code lo decide en su `result` (con el rechazo anunciado antes); el Agente local es para tareas cortas.
      if (hit && agent !== 'claude' && RELIEF_ORIGINS.includes(agent)) startRelief(path, hit, agent);
      return;
    }
    const agent = st.inFlight!;
    st.inFlight = null;
    const after = items.slice(items.map((x) => x.kind).lastIndexOf('user') + 1);
    const notes = after.filter((x) => x.kind === 'note').length;
    if (!hit) {
      // Terminó (bien o con otro error): el pedido ya lo lleva el relevo, así que la espera del cupo de Claude sobra.
      if (st.transferId) {
        if (notes) transferManager.fail(st.transferId);
        else transferManager.complete(st.transferId);
      }
      if (st.manual) manualHops.set(path, [...new Set([...(manualHops.get(path) ?? []), ...st.tried, agent])]);
      reliefs.delete(path);
      endWait(path);
      diag('taller', 'relevo_fin', { agente: agent, error: notes ? 1 : 0 });
      return;
    }
    markLimited(agent, hit, path);
    if (st.transferId) transferManager.fail(st.transferId);
    st.limited.push(agent);
    st.work = turnWork(items);
    st.hit = hit;
    const userId = lastUserId(items);
    if (userId) reliefTurn.set(path, userId);
    update(path, (s) => ({ ...s, busy: true }));
    void hop(path).catch(() => giveUp(path));
  };

  const codexEvent = (line: string | undefined, code: number | undefined) => {
    if (line !== undefined) {
      const env = codexEnvelope(line);
      if (!env || !codex) return;
      if (env.id !== undefined && !env.method) {
        const waiting = codex.pending.get(Number(env.id));
        if (!waiting) return;
        codex.pending.delete(Number(env.id));
        if (env.error) waiting.reject(new Error(env.error.message ?? 'Codex respondió con un error.'));
        else waiting.resolve(env.result);
        return;
      }
      const params = env.params ?? {};
      if (env.method === 'account/rateLimits/updated') {
        applyCodexLimits(params);
        return;
      }
      const thread = typeof params.threadId === 'string' ? params.threadId : undefined;
      const path = thread ? codex.projects.get(thread) : undefined;
      if (env.method && env.id === undefined && path) {
        const events = codexItemEvents(env.method, params);
        applyWorkshop(path, events);
        if (events.some((ev) => ev.kind === 'idle')) running.delete(path);
        return;
      }
      if (env.method && env.id !== undefined && path) {
        const item = codexApprovalItem(env.id, env.method, params);
        if (!item) {
          agentSend(codex.id, codexError(env.id, -32601, `No manejado: ${env.method}`));
          return;
        }
        const access = turnAccess.get(path) ?? optsOf(path).access;
        if (access === 'full' || access === 'plan') agentSend(codex.id, codexResult(env.id, { decision: access === 'full' ? 'accept' : 'decline' }));
        else applyTool(path, { kind: 'tool', id: item.id, name: item.name, detail: item.detail, status: 'ask', ...(item.requestId ? { requestId: item.requestId } : {}) });
        return;
      }
      return;
    }
    const dead = codex;
    codex = null;
    if (!dead) return;
    dead.pending.forEach((p) => p.reject(new Error('Codex se cerró.')));
    codexInstr.clear();
    for (const path of new Set(dead.threads.keys())) {
      addNote(path, `Codex se cerró (código ${code ?? '?'}).`);
      idle(path);
    }
  };

  const listen = () => {
    if (listening) return;
    listening = true;
    addAgentListener((e) => {
      // Las órdenes sueltas (clonar, subir) no son conversaciones.
      if (e.id.startsWith(JOB_PREFIX)) return;
      if (e.id.startsWith('agy:')) {
        // La sonda de modelos no es de ninguna conversación.
        if (e.id.startsWith('agy:probe:') || e.id.startsWith('agy:login:')) return;
        agyEvent(e.id, e.line, e.exit, e.error);
        return;
      }
      if (e.id.startsWith('dsh:')) {
        dshEvent(e.id, e.line, e.exit, e.error);
        return;
      }
      if (e.id.startsWith('codex:')) {
        codexEvent(e.line, e.exit);
        return;
      }
      if (e.line !== undefined) claudeLine(e.id, e.line);
      else {
        rest(e.id);
        diag('taller', 'fin', { codigo: e.exit });
        if (e.exit !== 0) {
          // P131: si Android lo mató a mitad de un turno, se reintenta una sola vez por mensaje, con la sesión guardada.
          const ultimo = lastUserId(get().chats[e.id]?.items ?? []) ?? null;
          const otra = !!get().chats[e.id]?.busy && debeReintentar({ code: e.exit, mensajeUsuario: ultimo, yaReintentado: reintentadoPor.get(e.id) ?? null, detenidoPorUsuario: false });
          note(e.id, mensajeDeSalida('Claude Code', e.exit, e.error, undefined, otra));
          if (otra && ultimo) {
            reintentadoPor.set(e.id, ultimo);
            setTimeout(() => {
              if (!get().chats[e.id]?.busy && !agentRunning(e.id)) claudeSend(e.id, '↻ Reintento: continúa donde quedó', shares.get(e.id) ?? false, TEXTO_REINTENTO);
            }, 4000);
          }
          // Con una señal (137), se anota cuántos procesos había: así se ve si fue el límite de Android.
          if (murioPorSenal(e.exit)) void linuxRun(contarProcesosScript(), false, 10).then((o) => diag('taller', 'señal', { codigo: e.exit, ...(leerConteoProcesos(String(o)) ?? {}) })).catch(() => undefined);
        }
        else update(e.id, (s) => ({ ...s, busy: false }));
        // Seguía el pedido con su otra cuenta (spec 002, D) y se cerró sin terminar el turno: el relevo no queda colgado.
        if (reliefs.get(e.id)?.inFlight === 'claude') afterTurn(e.id);
      }
    });
  };

  /** Corta lo que esté corriendo en un proyecto, sin tocar el servidor de Codex ni OpenCode. */
  const cut = (path: string) => {
    const run = running.get(path);
    running.delete(path);
    if (run?.agent === 'claude') agentStop(path);
    else if ((run?.agent === 'agy' || run?.agent === 'dsh') && run.id) agentStop(run.id);
    else if (run?.agent === 'codex' && run.thread) void codexCall('turn/interrupt', { threadId: run.thread }).catch(() => {});
    if (run?.abort) run.abort.abort();
  };

  return {
    chats: {},
    send: (path, text, share, via = 'usuario', deUsuario = via === 'usuario') => {
      listen();
      endWait(path);
      if (deUsuario) manualHops.delete(path);
      shares.set(path, share);
      // Un agente por fase (P109 etapa 3): al entrar en una fase con agente elegido, el proyecto pasa a él.
      const deFase = metodoAgenteDelEnvio(path, text, via) as WorkshopAgent | undefined;
      if (deFase && deFase !== agentOf(path) && deFase in AGENT_NAME) useSettings.getState().setWorkshop({ agent: deFase }, path);
      const agent = agentOf(path);
      // Sin cupo (o pasado del umbral): directo al relevo, que lleva la fase del Método igual que un envío normal.
      if (sendAhead(path, text, via, agent)) return;
      // Método de proyecto (P109): la fase va en el mensaje del turno, no en el prompt del sistema (así Claude Code no se reinicia).
      const wire = metodoEnvio(path, text, agent, via);
      void dispatch(agent, path, text, share, wire);
    },
    manualRelief: (path) => {
      const st = reliefs.get(path);
      if (st) return { available: false, reason: 'El salto ya está en marcha.' };
      const can = canTriggerManualRelief(manualReliefState(path));
      if (!can.available) return can;
      const items = get().chats[path]?.items ?? [];
      if (!items.some((x) => x.kind === 'user')) return { available: false, reason: 'Escribe un pedido antes de saltar de agente.' };
      const from = turnAgent.get(path) ?? agentOf(path);
      const prior = manualHops.get(path) ?? [];
      beginRelief(path, {
        request: pendingRequest(items),
        from,
        work: turnWork(items),
        hit: turnLimit(items, Date.now()) ?? { kind: 'rate', category: 'rate_limit', resetsAt: null, weekly: false },
        direct: null,
        limited: [...new Set([...prior, from])],
        tried: prior,
        manual: true,
      });
      return { available: true };
    },
    answer: (path, toolId, allow) => {
      const item = get().chats[path]?.items.find((x) => x.kind === 'tool' && x.id === toolId);
      if (item?.kind !== 'tool' || item.status !== 'ask') return;
      const cloudAsk = cloudAsks.get(toolId);
      if (cloudAsk) {
        cloudAsks.delete(toolId);
        cloudAsk(allow);
        update(path, (s) => ({ ...s, items: s.items.map((x) => (x.id === toolId && x.kind === 'tool' ? { ...x, status: allow ? 'running' : 'denied' } : x)) }));
        return;
      }
      const agent = agentOf(path);
      if (agent === 'opencode') {
        const ask = openCodeAsks.get(toolId);
        if (!ask) return note(path, 'La sesión ya no está abierta.');
        openCodeAsks.delete(toolId);
        ask.resolve(allow ? 'always' : 'reject');
        update(path, (s) => ({ ...s, items: s.items.map((x) => (x.id === toolId && x.kind === 'tool' ? { ...x, status: allow ? 'running' : 'denied' } : x)) }));
        return;
      }
      if (agent === 'codex') {
        if (!codex || item.requestId === undefined) return note(path, 'Codex ya no está abierto.');
        agentSend(codex.id, codexResult(Number(item.requestId), { decision: allow ? 'accept' : 'decline' }));
        update(path, (s) => ({ ...s, items: s.items.map((x) => (x.id === toolId && x.kind === 'tool' ? { ...x, status: allow ? 'running' : 'denied' } : x)) }));
        return;
      }
      if (item.status !== 'ask' || !item.requestId) return;
      if (!agentSend(path, permissionLine(item.requestId, allow, item.input))) return note(path, 'La sesión ya no está abierta.');
      update(path, (s) => ({ ...s, items: s.items.map((x) => (x.kind === 'tool' && x.id === toolId ? { ...x, status: allow ? 'running' : 'denied' } : x)) }));
    },
    stop: (path) => {
      const st = reliefs.get(path);
      reliefs.delete(path);
      manualHops.delete(path);
      cut(path);
      rest(path);
      // Iba directo al relevo y aún no se mandó: que no se pierda lo que escribiste.
      const unsent = st?.direct && st.inFlight === null && st.limited.length === 1 ? ` Tu mensaje no llegó a enviarse: «${st.request.slice(0, 500)}»` : '';
      note(path, `Detenido. El siguiente mensaje retoma la conversación.${unsent}`);
    },
    refresh: (path) => {
      cut(path);
      rest(path);
    },
    codexModels: (share) => {
      void (async () => {
        try {
          await codexEnsure(share);
          const result = (await codexCall('model/list')) as { data?: { id?: string; displayName?: string; description?: string }[] } | null;
          useLocalAgents.getState().setCodex(
            (result?.data ?? [])
              .filter((m) => !!m.id)
              .map((m) => ({ id: m.id!, name: m.displayName ?? m.id!, technical: m.id!, ...(m.description?.trim() ? { description: m.description.trim().slice(0, 240) } : {}), thinking: true })),
          );
        } catch {
          // Sin sesión de ChatGPT o sin Codex instalado: el selector enseña lo que ya tuviera.
        }
      })();
    },
    refreshCodexUsage: async (share) => {
      try {
        // Un servidor recién encendido ya pregunta su uso al arrancar: no se pide dos veces.
        const running = !!codex?.alive;
        await codexEnsure(share);
        if (running) await readCodexUsage();
      } catch {
        // Sin cuenta o sin Codex instalado: el círculo enseña lo último que se supo.
      }
    },
    reset: (path) => {
      // Primero se guarda; si falla, ni los mensajes ni los ids de sesión se tocan.
      if (!persistLive(path)) {
        addNote(path, 'No se pudo guardar la conversación, así que no se borró nada. Inténtalo de nuevo.');
        return;
      }
      useConvs.getState().detach(path);
      manualHops.delete(path);
      wipe(path);
    },
    discard: (path) => {
      useConvs.getState().detach(path);
      manualHops.delete(path);
      wipe(path);
    },
    restore: (path) => {
      if (get().chats[path]?.items.length) return;
      const id = useConvs.getState().active[path];
      const conv = id ? useConvs.getState().list.find((c) => c.id === id) : undefined;
      if (!conv) return;
      const ids = conv.sessionIds;
      if (ids.codex) codexResume.set(path, ids.codex);
      // Si la app se cerró a mitad de respuesta, el último mensaje quedó sin contestar: se dice, para que no parezca que se perdió.
      const last = conv.items[conv.items.length - 1];
      const items: AgentState['items'] = last?.kind === 'user' || last?.kind === 'tool'
        ? [...conv.items, { kind: 'note', id: `restore-${Date.now().toString(36)}`, text: 'La app se cerró mientras trabajaba: esta respuesta pudo quedar a medias. Escribe «continúa» para retomarla.' }]
        : conv.items;
      update(path, () => ({ items, busy: false, ...(ids.claude ? { sessionId: ids.claude } : {}) }));
    },
    openConv: (path, id) => {
      const conv = useConvs.getState().list.find((c) => c.id === id && c.path === path);
      const live = get().chats[path];
      if (!conv || live?.busy) return false;
      if (useConvs.getState().active[path] === id) return true;
      // Ya está abierta en otra de las conversaciones en paralelo: no se duplica.
      if (Object.entries(useConvs.getState().active).some(([k, v]) => v === id && k !== path)) return false;
      if (!persistLive(path)) return false;
      wipe(path);
      manualHops.delete(path);
      const ids = conv.sessionIds;
      if (ids.claude) useSettings.getState().setAgentSession(path, ids.claude);
      if (ids.opencode) saveSession('opencode', `taller:${path}`, ids.opencode);
      if (ids.agy) saveSession('agy', `taller:${path}`, ids.agy);
      if (ids.dsh) saveSession('dsh', `taller:${path}`, ids.dsh);
      if (ids.codex) codexResume.set(path, ids.codex);
      useSettings.getState().setWorkshop({ agent: conv.agent }, path);
      useConvs.getState().setActive(path, id);
      update(path, () => ({ items: conv.items, busy: false, ...(ids.claude ? { sessionId: ids.claude } : {}) }));
      return true;
    },
  };
});

/* ---------- Guardado continuo de la conversación activa (con espera corta, como el chat general) ---------- */

const SAVE_MS = 400;
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();
const saveNow = (path: string) => {
  clearTimeout(saveTimers.get(path));
  saveTimers.delete(path);
  const live = useAgent.getState().chats[path];
  if (live) useConvs.getState().save(path, agentOf(path), live.items, sessionIdsOf(path));
};
useAgent.subscribe((st, prev) => {
  for (const path of Object.keys(st.chats)) {
    const now = st.chats[path];
    if (now === prev.chats[path]) continue;
    // El mensaje del usuario se guarda al instante; lo demás, con una espera corta.
    if (now?.items[now.items.length - 1]?.kind === 'user' && now.items.length !== prev.chats[path]?.items.length) {
      saveNow(path);
      continue;
    }
    clearTimeout(saveTimers.get(path));
    saveTimers.set(path, setTimeout(() => saveNow(path), SAVE_MS));
  }
});
// Al pasar la app a segundo plano (o cerrarse), lo pendiente se guarda ya.
AppState.addEventListener('change', (state) => {
  if (state === 'active') return;
  for (const path of [...saveTimers.keys()]) saveNow(path);
});

/* ---------- Método de proyecto (P109): al terminar un turno, la fase siguiente si toca ---------- */

/**
 * Se mira un instante después de que el chat deja de estar ocupado: si en ese momento empezó un relevo (Claude Code agotó su
 * cupo), se espera a que el relevo termine su turno, que lleva la misma fase.
 */
const metodoFinDeTurno = (path: string) => {
  const chat = useAgent.getState().chats[path];
  if (!chat || chat.busy || reliefs.has(path)) return;
  const items = chat.items;
  const after = items.slice(items.map((x) => x.kind).lastIndexOf('user') + 1);
  // Un aviso (error, «Detenido», cupo) o ninguna respuesta: no se avanza solo. Tampoco si esperan mensajes tuyos en la lista.
  const fallo = after.some((x) => x.kind === 'note') || !after.some((x) => x.kind === 'text') || (useQueue.getState().items[`taller:${path}`] ?? []).length > 0;
  const next = metodoTrasTurno(path, fallo);
  if (next) useAgent.getState().send(path, next, shares.get(path) ?? false, 'seguir');
};
useAgent.subscribe((st, prev) => {
  for (const path of Object.keys(st.chats)) {
    if (prev.chats[path]?.busy && !st.chats[path]?.busy) setTimeout(() => metodoFinDeTurno(path), 300);
  }
});

/* ---------- Botón flotante de salto manual (R1–R5) ---------- */

/** Estado que decide si el botón flotante puede generar el salto en este proyecto. */
export function manualReliefState(path: string): ManualReliefState {
  const st = reliefs.get(path);
  const chat = useAgent.getState().chats[path];
  const busy = !!chat?.busy || !!st;
  return {
    busy,
    hops: st ? st.tried.length : (manualHops.get(path)?.length ?? 0),
    // El salto está disponible cuando el agente llegó a su límite o terminó su turno.
    limitHit: !!st || !busy || !!turnLimit(chat?.items ?? [], Date.now()),
  };
}
