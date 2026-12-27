/** Qué hacer con la reserva de presupuesto cuando termina la respuesta de un modelo de pago (puro). */

/**
 * `release`: la respuesta falló antes de recibir nada del modelo (la búsqueda, la conexión, la clave…), así que no se gastó
 * nada y el presupuesto reservado se devuelve. `settle`: algo llegó, o se detuvo a medias, o terminó bien; el gasto real se
 * concilia después. Decidido el 2026-12-27; es lo mismo que ya hacía la ruta de las imágenes.
 */
export function reservationOutcome(status: string | undefined, received: boolean): 'release' | 'settle' {
  return status === 'error' && !received ? 'release' : 'settle';
}
