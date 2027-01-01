/**
 * Uso de la suscripción OpenCode Go (pedido del 2027-01-01, con la captura de opencode.ai/console): la misma consulta que hace
 * OpenCode por dentro, `GET https://opencode.ai/zen/go/v1/usage` con la llave de opencode.ai. Devuelve tres ventanas: de 5 horas
 * («rolling»), semanal y mensual, cada una con el % usado y cuándo se reinicia. Las respuestas y los cálculos son puros; la lectura
 * de la llave y la red están en `leerUsoGo`.
 */
import { cuentaDe, llaveDeAuth, opencodeAuthFile } from '@/lib/cuentas-dobles';

export type VentanaGo = 'rolling' | 'weekly' | 'monthly';

export interface UsoVentana {
  id: VentanaGo;
  /** Como la llama la página de OpenCode. */
  nombre: string;
  /** 0 a 100 (se recorta). */
  percent: number;
  /** «ok» o «rate-limited» (ya no deja usar hasta el reinicio). */
  limitada: boolean;
  /** Milisegundos desde 1970, o null si OpenCode no lo dijo. */
  reinicio: number | null;
}

export const NOMBRES_VENTANA: Record<VentanaGo, string> = {
  rolling: 'Periodo de 5 horas',
  weekly: 'Semanal',
  monthly: 'Mensual',
};

const ORDEN: VentanaGo[] = ['rolling', 'weekly', 'monthly'];

/** Lo que devuelve `/zen/go/v1/usage` convertido a lo que se dibuja; null si no trae ninguna ventana. */
export function parseUsoGo(body: unknown): UsoVentana[] | null {
  const usage = (body as { usage?: Record<string, unknown> } | null)?.usage;
  if (!usage || typeof usage !== 'object') return null;
  const out: UsoVentana[] = [];
  for (const id of ORDEN) {
    const w = usage[id] as { status?: unknown; percent?: unknown; resetsAt?: unknown } | undefined;
    if (!w || typeof w.percent !== 'number' || !Number.isFinite(w.percent)) continue;
    const t = typeof w.resetsAt === 'string' ? Date.parse(w.resetsAt) : NaN;
    out.push({
      id,
      nombre: NOMBRES_VENTANA[id],
      percent: Math.max(0, Math.min(100, Math.round(w.percent))),
      limitada: w.status === 'rate-limited' || w.percent >= 100,
      reinicio: Number.isNaN(t) ? null : t,
    });
  }
  return out.length ? out : null;
}

/** «2 d 19 h», «3 h 12 min», «45 min» o «ahora»: lo que falta para el reinicio, como en la página de OpenCode. */
export function reinicioEn(reinicio: number | null, ahora: number): string {
  if (reinicio === null) return '';
  const min = Math.max(0, Math.round((reinicio - ahora) / 60_000));
  if (min < 1) return 'ahora';
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  const m = min % 60;
  if (d > 0) return `${d} d ${h} h`;
  if (h > 0) return `${h} h ${m} min`;
  return `${m} min`;
}

/** La ventana más llena: la que primero deja sin servicio. */
export const masLlena = (ventanas: readonly UsoVentana[]): UsoVentana | null => ventanas.reduce<UsoVentana | null>((a, v) => (!a || v.percent > a.percent ? v : a), null);

/** ¿Alguna ventana ya no deja usar el plan? Entonces el reparto baja a los modelos gratis hasta el reinicio. */
export const planAgotado = (ventanas: readonly UsoVentana[] | null): boolean => !!ventanas?.some((v) => v.limitada);

/** Lo último leído (solo en memoria): la tarjeta lo enseña al instante y el reparto de modelos lo consulta sin pedir nada. */
let ultimo: { uso: UsoVentana[]; at: number } | null = null;
export const usoRecordado = () => ultimo;

/** ¿Ya se sabe que el plan no deja usar nada hasta un reinicio que aún no llegó? (No adivina: sin lectura, no.) */
export const planAgotadoAhora = (ahora = Date.now()): boolean => !!ultimo?.uso.some((v) => v.limitada && (v.reinicio ?? Infinity) > ahora);

/**
 * Lee el uso de verdad: busca la llave de opencode.ai de la cuenta elegida (la que la app guardó en el Debian) y la manda solo a
 * opencode.ai. Lanza un error con un mensaje claro si no hay llave o la página no contesta.
 */
export async function leerUsoGo(): Promise<UsoVentana[]> {
  const { linuxRun } = await import('@pyrohorns/llama/src/terminal');
  const { useSettings } = await import('@/store/settings');
  const slot = cuentaDe(useSettings.getState().cuentaAgente, 'opencode');
  const key = llaveDeAuth(String(await linuxRun(`cat ${opencodeAuthFile(slot)} 2>/dev/null`, false, 15).catch(() => '')));
  if (!key) throw new Error('Falta la llave de opencode.ai: guárdala en Inicio de sesión → OpenCode.');
  const res = await fetch('https://opencode.ai/zen/go/v1/usage', { headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' } });
  if (res.status === 401 || res.status === 403) throw new Error('opencode.ai no aceptó la llave. Revisa que sea la de tu suscripción Go.');
  if (!res.ok) throw new Error(`opencode.ai respondió ${res.status}. Prueba de nuevo en un rato.`);
  const uso = parseUsoGo(await res.json().catch(() => null));
  if (!uso) throw new Error('Esa llave no tiene la suscripción OpenCode Go (o OpenCode no informa su uso).');
  ultimo = { uso, at: Date.now() };
  return uso;
}
