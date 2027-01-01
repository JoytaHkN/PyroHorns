/** P097: las cuentas de las animaciones de «objetos vivos» (`components/vivo.tsx`), sin nada de pantalla para poder probarlas. */

/** De 0 a 100: lo que se pasa se recorta y lo que no es un número cuenta como 0. Es la parte llena de una barra. */
export function llenado(percent: number): number {
  return Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : 0;
}

/** Un valor intermedio entre dos números según cuánto de la animación va (0 a 1). */
export const entre = (desde: number, hasta: number, avance: number): number => desde + (hasta - desde) * Math.max(0, Math.min(1, avance));

/** Cómo está una meta: sin empezar, en curso, cumplida o con fallo (capa 5: el estado se ve en el objeto). */
export type EstadoMeta = 'vacio' | 'curso' | 'completo' | 'error';
export function estadoMeta(percent: number, error = false): EstadoMeta {
  if (error) return 'error';
  const p = llenado(percent);
  return p >= 100 ? 'completo' : p > 0 ? 'curso' : 'vacio';
}

/** ¿Acaba de cumplirse? Solo al pasar de menos de 100 a 100: abrir una pantalla con la meta ya cumplida no celebra de nuevo. */
export const cruzaMeta = (antes: number | null, ahora: number): boolean => antes !== null && llenado(antes) < 100 && llenado(ahora) >= 100;

/** Lo que la mascota cuenta: descansa, trabaja (cargando algo) o avisa de un problema. «Listo» no es un estado fijo: es el paso de trabajar a descansar. */
export type EstadoMascota = 'reposo' | 'trabajando' | 'error';
export const estadoMascota = (o: { trabajando?: boolean; error?: boolean }): EstadoMascota => (o.error ? 'error' : o.trabajando ? 'trabajando' : 'reposo');
/** ¿Acaba de terminar de trabajar sin error? Entonces la mascota muestra ✓ un momento. */
export const terminoBien = (antes: EstadoMascota | null, ahora: EstadoMascota): boolean => antes === 'trabajando' && ahora === 'reposo';
