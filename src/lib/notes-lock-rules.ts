/** Reglas del bloqueo de notas que no dependen del teléfono: formato del PIN, esperas tras fallar y cuándo volver a pedirlo. */

/** Un PIN válido: de 4 a 6 dígitos. */
export const validPin = (pin: string): boolean => /^\d{4,6}$/.test(pin);

/** Cuánto hay que esperar tras fallar: nada con los primeros 2 fallos y, desde el 3.º, 30 s que se duplican hasta 15 min. */
export function waitMs(failures: number): number {
  if (failures < 3) return 0;
  return Math.min(15 * 60_000, 30_000 * 2 ** (failures - 3));
}

/** ¿Falta tiempo para volver a intentar? Devuelve los milisegundos restantes (0 si ya se puede). */
export const remaining = (failures: number, lastFail: number, now: number): number => Math.max(0, lastFail + waitMs(failures) - now);

/** ¿Hay que volver a pedir el PIN? Si saliste de la app más de `grace` ms. */
export const relock = (leftAt: number, now: number, grace = 30_000): boolean => leftAt > 0 && now - leftAt > grace;
