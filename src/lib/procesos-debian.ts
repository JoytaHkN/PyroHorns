/**
 * P129: dejar sitio en Debian antes de abrir otro agente o un inicio de sesión. Android mata con SIGKILL (137) a la app que pasa de
 * 32 procesos; aquí se cuentan y, si quedan pocos de sobra, se cierran los huérfanos (ver `salida-agente.ts`).
 */
import { linuxRun } from '@pyrohorns/llama/src/terminal';
import { diag } from './diag-log';
import { contarProcesosScript, enPeligro, leerConteoProcesos, leerLimpieza, limpiarHuerfanosScript } from './salida-agente';

/** Cuenta los procesos y, si hay demasiados, limpia los huérfanos. Nunca falla: sin Debian o sin respuesta, sigue. */
export async function dejarSitioEnDebian(origen: string): Promise<void> {
  try {
    const antes = leerConteoProcesos(String(await linuxRun(contarProcesosScript(), false, 10)));
    if (!enPeligro(antes)) return;
    const r = leerLimpieza(String(await linuxRun(limpiarHuerfanosScript(), false, 30)));
    diag(origen, 'limpieza', { antes: antes?.total ?? 0, quedan: r.quedan ?? -1, cerrados: r.cerrados });
  } catch {
    // se sigue
  }
}
