/**
 * P096: los guiones de video que no salen de una lección: las presentaciones de un cuaderno (diapositivas) y el repaso de tarjetas
 * (Ciberseguridad). Misma técnica que el video de una lección (ver `pagina.ts`): gancho, contador «n/N», subtítulos, invitación final.
 */
import type { Slide } from '../cuaderno';
import { narracionDiapositiva } from '../podcast';
import { duracion, limpiar, sumar, type Escena, type Guion } from './guion';

/** Segundos para pensar antes de que aparezca la respuesta de una tarjeta. */
export const PENSAR = 4;
/** Más tarjetas que esto no caben en un video corto: se usan las primeras. */
export const MAX_TARJETAS = 20;
/** Más diapositivas que esto tampoco: las primeras. */
export const MAX_DIAPOSITIVAS = 12;

/** La presentación de un cuaderno como video. `imagenes[i]` es la ilustración (`file://…`) de la diapositiva i, si se dibujó. */
export function guionDeDiapositivas(slides: readonly Slide[], nombre: string, imagenes: readonly (string | null | undefined)[] = []): Guion {
  const usadas = slides.slice(0, MAX_DIAPOSITIVAS);
  const escenas: Escena[] = [];
  const gancho = `${usadas.length} ideas para entender ${limpiar(nombre)}.`;
  escenas.push({ kind: 'gancho', pregunta: gancho, titulo: limpiar(nombre), narracion: gancho, dur: duracion(gancho) });
  usadas.forEach((s, i) => {
    const narracion = limpiar(narracionDiapositiva(s)) || limpiar(s.title);
    const imagen = imagenes[i];
    escenas.push({ kind: 'diapositiva', n: i + 1, de: usadas.length, titulo: limpiar(s.title), puntos: s.points.slice(0, 6).map(limpiar), ...(imagen ? { imagen } : {}), narracion, dur: duracion(narracion) });
  });
  const puntos = usadas.slice(0, 5).map((s) => limpiar(s.title));
  const cierre = `En resumen: ${puntos.join('; ')}.`;
  escenas.push({ kind: 'cierre', texto: limpiar(nombre), puntos, narracion: cierre, dur: duracion(cierre) });
  return { escenas, total: sumar(escenas), rotulo: limpiar(nombre), fuente: 'Cuaderno' };
}

/** El repaso de un mazo de tarjetas como video: cada una pregunta, deja pensar y responde. */
export function guionDeTarjetas(cards: readonly { q: string; a: string }[], nombre: string): Guion {
  const usadas = cards.slice(0, MAX_TARJETAS);
  const escenas: Escena[] = [];
  const gancho = `Repaso de ${limpiar(nombre)}: ${usadas.length} tarjetas. Responde antes de que aparezca la respuesta.`;
  escenas.push({ kind: 'gancho', pregunta: `¿Cuántas de estas ${usadas.length} tarjetas sabes sin mirar?`, titulo: limpiar(nombre), narracion: gancho, dur: duracion(gancho) });
  usadas.forEach((c, i) => {
    const q = limpiar(c.q);
    const a = limpiar(c.a);
    const revela = Math.round((duracion(`Pregunta. ${q}`) + PENSAR) * 10) / 10;
    const respuesta = `Respuesta. ${a}`;
    escenas.push({ kind: 'tarjeta', n: i + 1, de: usadas.length, q, a, revela, narracion: `Pregunta. ${q}`, despues: { en: revela, texto: respuesta }, dur: Math.round((revela + duracion(respuesta)) * 10) / 10 });
  });
  const puntos = [`Repasaste ${usadas.length} tarjetas`, 'Repetir en varios días fija la memoria'];
  const cierre = `En resumen: repasaste ${usadas.length} tarjetas de ${limpiar(nombre)}. Repetirlas en varios días es lo que fija la memoria.`;
  escenas.push({ kind: 'cierre', texto: limpiar(nombre), puntos, narracion: cierre, dur: duracion(cierre) });
  return { escenas, total: sumar(escenas), rotulo: limpiar(nombre), fuente: 'Repaso' };
}
