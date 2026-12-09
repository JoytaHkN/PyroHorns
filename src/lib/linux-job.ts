/** Una orden larga (clonar, subir…) en el Debian de la app, sin terminal. */
import { addAgentListener, agentStart, agentStop } from '@pyrohorns/llama/src/terminal';
import { keepWorking } from './background';

export const JOB_PREFIX = 'job:';
let count = 0;

export function runJob(script: string, share: boolean, title: string, onLine?: (line: string) => void, onCancel?: (cancel: () => void) => void): Promise<{ code: number; output: string }> {
  const id = `${JOB_PREFIX}${Date.now()}-${count++}`;
  const done = keepWorking(title);
  const lines: string[] = [];
  return new Promise<{ code: number; output: string }>((resolve, reject) => {
    const listener = addAgentListener((e) => {
      if (e.id !== id) return;
      if (e.line !== undefined) {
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
  }).finally(done);
}
