/** Una orden larga (clonar, subir…) en el Debian de la app, sin terminal. */
import { addAgentListener, agentStart, agentStop } from '@pyrohorns/llama/src/terminal';
import { keepWorking } from './background';
import { useTransfers } from '@/store/transfers';

export const JOB_PREFIX = 'job:';
let count = 0;

export interface JobOptions {
  /** Pantalla que abre el aviso de trabajo en marcha. */
  route?: string;
  /** Cómo se ve cada línea en Transferencias (porcentaje y detalle); null = no cambia lo que se ve. Sin esto, se busca «N%». */
  describe?: (line: string) => { percent: number | null; detail: string } | null;
}

export function runJob(
  script: string,
  share: boolean,
  title: string,
  onLine?: (line: string) => void,
  onCancel?: (cancel: () => void) => void,
  options: JobOptions = {},
): Promise<{ code: number; output: string }> {
  const id = `${JOB_PREFIX}${Date.now()}-${count++}`;
  const done = keepWorking(title, options.route ?? '');
  const transferId = `job:${id}`;
  const transfers = useTransfers.getState();
  transfers.start(transferId, title, 0, 'percent');
  const lines: string[] = [];
  return new Promise<{ code: number; output: string }>((resolve, reject) => {
    const listener = addAgentListener((e) => {
      if (e.id !== id) return;
      if (e.line !== undefined) {
        const line = e.line.trim();
        if (options.describe) {
          const seen = options.describe(line);
          if (seen) useTransfers.getState().progress(transferId, Math.round(seen.percent ?? 0), seen.percent === null ? 0 : 100, seen.detail || undefined);
        } else {
          const match = line.match(/(?:^|\s)(\d{1,3})%/);
          const percent = match ? Math.max(0, Math.min(100, Number(match[1]))) : null;
          // Git emits useful phases even before it has a percentage. Keep the latest short line
          // visible so a long clone does not look frozen.
          const detail = line.replace(/\s+/g, ' ').slice(0, 100);
          useTransfers.getState().progress(transferId, percent ?? 0, percent === null ? 0 : 100, detail || undefined);
        }
        onLine?.(e.line);
        lines.push(e.line);
        if (lines.length > 200) lines.shift();
        return;
      }
      listener.remove();
      resolve({ code: e.exit ?? 1, output: lines.join('\n') });
    });
    // Al detener, el módulo nativo no avisa del final: se cierra aquí para que la promesa (y el aviso de trabajo) no queden colgados.
    onCancel?.(() => {
      listener.remove();
      agentStop(id);
      resolve({ code: 130, output: lines.join('\n') });
    });
    agentStart(id, script, share).catch((error: unknown) => {
      listener.remove();
      reject(error);
    });
  }).then(
    (r) => {
      useTransfers.getState().end(transferId);
      // Código 130 = lo detuviste tú.
      done(r.code === 130 ? { skip: true } : r.code === 0 ? { text: r.output.split('\n').map((l) => l.trim()).filter(Boolean).pop() ?? '' } : { failed: true, text: `Código ${r.code}. ${r.output.split('\n').map((l) => l.trim()).filter(Boolean).pop() ?? ''}` });
      return r;
    },
    (e: unknown) => {
      useTransfers.getState().end(transferId);
      done({ failed: true, text: e instanceof Error ? e.message : 'No se pudo ejecutar.' });
      throw e;
    },
  );
}
