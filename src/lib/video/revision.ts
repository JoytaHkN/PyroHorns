/**
 * P128: la revisión automática de un video antes de verlo o grabarlo (la idea de «impeccable» de los videos de ejemplo: que no tenga
 * «cara de IA»). Mira el guion, no los píxeles: gancho corto, subtítulos que caben, contadores coherentes, cierre con resumen y
 * frases de relleno. Puro.
 */
import type { Guion } from './guion';

export interface AvisoVideo {
  /** Escena (0 = primera) o -1 si es del video entero. */
  escena: number;
  texto: string;
}

export const MAX_GANCHO = 110;
export const MAX_SUBTITULO = 220;
export const MAX_TITULAR = 42;
export const MAX_ESCENA_S = 24;
export const MAX_TOTAL_S = 180;
const RELLENO = /en el mundo actual|es importante destacar|cabe destacar|sin duda alguna|en el vertiginoso|sumérgete|en conclusión|desbloquea el poder|revolucion/i;

export function revisarGuion(g: Guion): AvisoVideo[] {
  const av: AvisoVideo[] = [];
  const es = g.escenas;
  if (!es.length) return [{ escena: -1, texto: 'El video no tiene escenas.' }];
  const [primera, ultima] = [es[0]!, es[es.length - 1]!];
  if (primera.kind !== 'gancho') av.push({ escena: 0, texto: 'Empieza sin un gancho: en los primeros segundos hay que decir por qué mirarlo.' });
  else if (primera.pregunta.length > MAX_GANCHO) av.push({ escena: 0, texto: `El gancho es largo (${primera.pregunta.length} letras; lo ideal es ${MAX_GANCHO} o menos).` });
  if (ultima.kind !== 'cierre') av.push({ escena: es.length - 1, texto: 'Termina sin un resumen.' });
  else if (!ultima.puntos?.length) av.push({ escena: es.length - 1, texto: 'El cierre no trae el resumen de lo visto.' });
  es.forEach((e, i) => {
    const sub = e.kind === 'paso' ? e.texto : e.narracion;
    if (sub.length > MAX_SUBTITULO) av.push({ escena: i, texto: `Escena ${i + 1}: el texto es largo (${sub.length} letras) y puede no caber en pantalla.` });
    const tit = e.kind === 'paso' ? e.titular : e.kind === 'diapositiva' ? e.titulo : '';
    if (tit.length > MAX_TITULAR) av.push({ escena: i, texto: `Escena ${i + 1}: el titular es largo (${tit.length} letras).` });
    if ((e.kind === 'paso' || e.kind === 'diapositiva' || e.kind === 'tarjeta') && (e.n < 1 || e.n > e.de)) av.push({ escena: i, texto: `Escena ${i + 1}: el contador ${e.n}/${e.de} no cuadra.` });
    if (e.dur > MAX_ESCENA_S) av.push({ escena: i, texto: `Escena ${i + 1}: dura ${Math.round(e.dur)} s; una idea por escena, en menos de ${MAX_ESCENA_S}.` });
    if (RELLENO.test(e.narracion)) av.push({ escena: i, texto: `Escena ${i + 1}: suena a relleno de IA («${RELLENO.exec(e.narracion)![0]}»).` });
  });
  if (g.total > MAX_TOTAL_S) av.push({ escena: -1, texto: `Dura ${Math.round(g.total)} s: un video corto engancha más (hasta ${MAX_TOTAL_S} s).` });
  return av;
}
