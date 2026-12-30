/**
 * Lee en Debian los registros de Claude Code y deja en «Uso» y en el Taller el consumo de cada proyecto desde su inicio (P038,
 * punto 3). Como mucho cada 6 horas y nunca dos a la vez; si Debian, Node o los registros faltan, no hace nada.
 */
import { linuxRun, linuxState } from '@pyrohorns/llama/src/terminal';
import { CADA_CUANTO_MS, claveDeCarpeta, leerConsumo, ordenConsumo, porProyecto } from './consumo-pasado';
import { base64 } from './local-agents';
import { debianPath } from './video-texto';
import { useClaude } from '@/store/claude';

let enCurso = false;

export async function revisarConsumoPasado(forzar = false): Promise<void> {
  const s = useClaude.getState();
  if (enCurso || (!forzar && s.pasadoRevisado && Date.now() - s.pasadoRevisado < CADA_CUANTO_MS)) return;
  enCurso = true;
  try {
    const debian = linuxState('debian');
    if (!debian.installed) return;
    const salida = String(await linuxRun(ordenConsumo(base64), false, 180).catch(() => ''));
    const porCarpeta = leerConsumo(salida);
    if (!porCarpeta) return;
    const conocidas = [...Object.keys(s.spent), ...Object.keys(s.projectLifetime ?? {})];
    const aDebian = (k: string) => debianPath(k, debian.workspace);
    const proyectos = porProyecto(porCarpeta, (cwd) => claveDeCarpeta(cwd, conocidas, aDebian, debian.workspace));
    const total = Object.values(porCarpeta).reduce((t, x) => ({ read: t.read + x.read, written: t.written + x.written, cost: t.cost + x.cost, turns: t.turns + x.turns }), { read: 0, written: 0, cost: 0, turns: 0 });
    useClaude.getState().fijarConsumoPasado(proyectos, total);
  } catch {
    // Sin Linux o sin permiso: se intenta la próxima vez.
  } finally {
    enCurso = false;
  }
}
