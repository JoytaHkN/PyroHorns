/** Tema según la hora (P116): oscuro desde el anochecer hasta el amanecer. Sin ubicación: horas fijas y aproximadas. */
export const ANOCHECER = 19;
export const AMANECER = 7;

/** ¿A esta hora ya es de noche (anochecer incluido, amanecer excluido)? */
export function esDeNoche(ahora: Date): boolean {
  const h = ahora.getHours();
  return h >= ANOCHECER || h < AMANECER;
}

/** Milisegundos hasta el próximo cambio (anochecer o amanecer), para volver a mirar justo entonces. */
export function msHastaCambio(ahora: Date): number {
  const next = new Date(ahora);
  const objetivo = esDeNoche(ahora) ? AMANECER : ANOCHECER;
  next.setHours(objetivo, 0, 0, 0);
  if (next.getTime() <= ahora.getTime()) next.setDate(next.getDate() + 1);
  return next.getTime() - ahora.getTime();
}
