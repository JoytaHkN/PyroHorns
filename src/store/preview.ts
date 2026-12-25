/**
 * La vista previa de cada proyecto del Taller. Vive fuera de la pantalla: cerrarla a mitad de una instalación no la corta, y al
 * volver se retoma donde iba.
 */
import { addAgentListener, agentRunning, agentStart } from '@pyrohorns/llama/src/terminal';
import { create } from 'zustand';
import { keepWorking } from '@/lib/background';
import { diag } from '@/lib/diag-log';
import { JOB_PREFIX } from '@/lib/linux-job';
import { errorSummary } from '@/lib/log';
import { previewLine, previewPort, previewScript, probePorts } from '@/lib/preview';

export interface PreviewState {
  /** Qué se está haciendo; null cuando ya está o falló. */
  status: string | null;
  url: string | null;
  error: string | null;
}

const idOf = (path: string) => `${JOB_PREFIX}preview:${path}`;
const empty: PreviewState = { status: null, url: null, error: null };

interface Store {
  byPath: Record<string, PreviewState>;
  start: (path: string, share: boolean) => Promise<void>;
}

/** Espera a que el servidor conteste (cualquier respuesta vale). */
async function answers(url: string): Promise<boolean> {
  for (let i = 0; i < 60; i++) {
    try {
      await fetch(url, { method: 'HEAD' });
      return true;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  return false;
}

const busy = new Set<string>();
const stops = new Map<string, () => void>();

export const usePreview = create<Store>()((set, get) => ({
  byPath: {},
  start: async (path, share) => {
    const id = idOf(path);
    const current = get().byPath[path];
    // Ya encendida, o todavía preparándose: no se arranca otra (cortaría una instalación a medias).
    if (busy.has(path) || (current?.url && agentRunning(id))) return;
    busy.add(path);
    const put = (change: Partial<PreviewState>) => set((s) => ({ byPath: { ...s.byPath, [path]: { ...(s.byPath[path] ?? empty), ...change } } }));
    put({ status: 'Buscando la página del proyecto…', url: null, error: null });
    const done = keepWorking('Preparando la vista previa…', '', { notify: false, maxMs: 10 * 60_000 });
    const finish = (change: Partial<PreviewState>) => {
      if (!busy.delete(path)) return;
      put({ status: null, ...change });
      diag('vista_previa', change.url ? 'lista' : 'fallo', {});
      done();
    };
    const show = async (url: string) => {
      put({ status: 'Abriendo la página…' });
      finish((await answers(url)) ? { url } : { error: 'El servidor no respondió.' });
    };
    try {
      const running = await probePorts();
      const tail: string[] = [];
      let kind = '';
      stops.get(path)?.();
      const listener = addAgentListener((e) => {
        if (e.id !== id) return;
        if (e.line === undefined) {
          listener.remove();
          // Si el puerto ya lo tenía este mismo proyecto, su página sigue ahí.
          if (busy.has(path)) {
            const own = `http://127.0.0.1:${previewPort(path)}/`;
            void probePorts([previewPort(path)]).then((alive) => finish(alive.length ? { url: own } : { error: tail.slice(-6).join('\n') || 'No se pudo encender.' }));
          } else put({ url: null });
          return;
        }
        tail.push(e.line);
        if (tail.length > 30) tail.shift();
        const event = previewLine(e.line);
        if (!event || !busy.has(path)) return;
        if (event.kind === 'installing') put({ status: `Instalando ${event.what} (solo la primera vez)…` });
        else if (event.kind === 'app') {
          kind = 'app';
          put({ status: 'Arrancando el proyecto…' });
        } else if (event.kind === 'url' && kind === 'app') void show(event.url);
        else if (event.kind === 'page') void show(`http://127.0.0.1:${previewPort(path)}/${encodeURIComponent(event.page === 'index.html' ? '' : event.page)}`);
        else if (event.kind === 'running') void show(`http://127.0.0.1:${running[0]}/`);
        else if (event.kind === 'empty') finish({ error: 'Este proyecto todavía no tiene ninguna página. Pídele a Claude que la cree.' });
      });
      stops.set(path, () => listener.remove());
      await agentStart(id, previewScript(path, running.length > 0), share);
    } catch (e) {
      finish({ error: errorSummary(e) });
    }
  },
}));
