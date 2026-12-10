/** «Taller»: las conversaciones abiertas con Claude Code, una por proyecto. El historial de verdad lo guarda la propia CLI. */
import { addAgentListener, agentRunning, agentSend, agentStart, agentStop } from '@pyrohorns/llama/src/terminal';
import { create } from 'zustand';
import { endWait } from '@/lib/quota-wait';
import { tallerRoute } from '@/lib/notice-route';
import { initializeLine } from '@/lib/claude-usage';
import { agentScript, applyLine, emptyAgent, permissionLine, userLine, type AgentState } from '@/lib/agent-chat';
import { keepWorking } from '@/lib/background';
import { diag } from '@/lib/diag-log';
import { JOB_PREFIX } from '@/lib/linux-job';
import { errorSummary } from '@/lib/log';
import { useClaude } from './claude';
import { useSettings } from './settings';

interface Store {
  chats: Record<string, AgentState>;
  send: (path: string, text: string, share: boolean) => void;
  answer: (path: string, toolId: string, allow: boolean) => void;
  stop: (path: string) => void;
  /** Cierra el proceso sin avisar: el siguiente mensaje lo abre de nuevo con las opciones actuales, retomando la conversación. */
  refresh: (path: string) => void;
  reset: (path: string) => void;
}

/** Mientras trabaja, Android no debe cerrar la app. */
const working = new Map<string, () => void>();
const rest = (path: string) => {
  working.get(path)?.();
  working.delete(path);
};
let listening = false;

export const useAgent = create<Store>()((set, get) => {
  const update = (path: string, change: (s: AgentState) => AgentState) =>
    set((st) => ({ chats: { ...st.chats, [path]: change(st.chats[path] ?? emptyAgent) } }));
  const note = (path: string, text: string) => update(path, (s) => ({ ...s, busy: false, items: [...s.items, { kind: 'note', id: `n${s.items.length}`, text }] }));
  const listen = () => {
    if (listening) return;
    listening = true;
    addAgentListener((e) => {
      // Las órdenes sueltas (clonar, subir) no son conversaciones.
      if (e.id.startsWith(JOB_PREFIX)) return;
      if (e.line !== undefined) {
        // Uso del plan, gasto y modelos de la cuenta (solo las líneas que los traen).
        if (/"type":"(rate_limit_event|result|control_response)"/.test(e.line)) {
          try {
            useClaude.getState().take(e.id, JSON.parse(e.line) as Record<string, unknown>);
          } catch {
            // Línea a medias: se ignora.
          }
        }
        update(e.id, (s) => applyLine(s, e.line!));
        const s = get().chats[e.id]!;
        if (s.sessionId) useSettings.getState().setAgentSession(e.id, s.sessionId);
        if (!s.busy) rest(e.id);
      } else {
        rest(e.id);
        diag('taller', 'fin', { codigo: e.exit });
        if (e.exit !== 0) note(e.id, `Claude Code se cerró (código ${e.exit}). ${e.error?.trim() || 'Comprueba en la terminal que iniciaste sesión.'}`);
        else update(e.id, (s) => ({ ...s, busy: false }));
      }
    });
  };

  return {
    chats: {},
    send: (path, text, share) => {
      listen();
      // Un mensaje nuevo (tuyo o el de la reanudación) deja sin efecto la espera anterior.
      endWait(path);
      update(path, (s) => ({ ...s, busy: true, items: [...s.items, { kind: 'user', id: `n${s.items.length}`, text }] }));
      if (!working.has(path)) working.set(path, keepWorking('Claude Code trabajando…', tallerRoute(path)));
      void (async () => {
        try {
          if (!agentRunning(path)) {
            const settings = useSettings.getState();
            await agentStart(path, agentScript(path, settings.workshop, settings.agentSessions[path]), share);
            // Pide la lista de modelos de la cuenta; no gasta cuota.
            agentSend(path, initializeLine);
          }
          if (!agentSend(path, userLine(text))) throw new Error('No se pudo enviar el mensaje.');
        } catch (e) {
          rest(path);
          note(path, errorSummary(e));
        }
      })();
    },
    answer: (path, toolId, allow) => {
      const item = get().chats[path]?.items.find((x) => x.kind === 'tool' && x.id === toolId);
      if (item?.kind !== 'tool' || item.status !== 'ask' || !item.requestId) return;
      if (!agentSend(path, permissionLine(item.requestId, allow, item.input))) return note(path, 'La sesión ya no está abierta.');
      update(path, (s) => ({ ...s, items: s.items.map((x) => (x.kind === 'tool' && x.id === toolId ? { ...x, status: allow ? 'running' : 'denied' } : x)) }));
    },
    stop: (path) => {
      agentStop(path);
      rest(path);
      note(path, 'Detenido. El siguiente mensaje retoma la conversación.');
    },
    refresh: (path) => {
      agentStop(path);
      rest(path);
    },
    reset: (path) => {
      endWait(path);
      agentStop(path);
      rest(path);
      useSettings.getState().setAgentSession(path, null);
      useClaude.getState().forget(path);
      update(path, () => emptyAgent);
    },
  };
});
