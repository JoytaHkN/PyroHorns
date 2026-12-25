/** Apagar los servidores de modelos (llama.cpp, Ollama) que corren en Debian. Lo usan su pantalla y la regla de que no convivan con el modelo del chat. */
import { agentStop } from '@pyrohorns/llama/src/terminal';
import { useModelServers } from '@/store/model-servers';
import { JOB_PREFIX } from './linux-job';
import type { ServerKind } from './model-servers';

/** Id del proceso de cada servidor en la terminal. */
export const serverJobId = (kind: ServerKind): string => `${JOB_PREFIX}servidores:${kind}`;

/** Tiempo para que Android recupere la memoria del proceso apagado antes de volver a medirla. */
const RELEASE_MS = 1500;

export async function stopAllModelServers(): Promise<void> {
  const running = useModelServers.getState().running;
  for (const s of running) {
    agentStop(serverJobId(s.kind));
    useModelServers.getState().stop(s.kind);
  }
  if (running.length) await new Promise((resolve) => setTimeout(resolve, RELEASE_MS));
}
