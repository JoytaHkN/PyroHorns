import { modelById } from '@/data/models';
import { guiaPresentacion, type Presentacion } from './bloques-ricos';
import { GUIA_IMAGENES_CHAT } from './imagenes-respuesta';
import { DETAIL_TEXT, type ReplyDetail } from './profile-prefs';

/**
 * Para que las preguntas del modelo se puedan responder tocando (pedido por el usuario el 2026-11-25). Solo en la nube:
 * un modelo pequeño del teléfono respondió copiando el ejemplo (P32-1); en esos basta «pregunta + lista» (options.ts).
 */
const OPTIONS =
  ' Solo cuando necesites que el usuario decida algo, haz la pregunta y pon al final las respuestas posibles así:\n' +
  '```opciones\nPrimera respuesta\nSegunda respuesta\n```\n' +
  'Si son varias preguntas, usa en su lugar un bloque ```preguntas```: cada pregunta en su línea («1. ¿…?», con «(varias)» si admite más de una), ' +
  'sus opciones debajo («- …») y la que recomiendas marcada «(recomendada)».';

/** Para que el modelo no diga que no tiene acceso al teléfono (P37-2). Sin ejemplos: un modelo pequeño los copia. */
const ABILITIES = ' La app puede llamar a contactos, agendar, abrir y leer el calendario, poner alarmas, abrir el Reloj y anotar cuando se pide como una orden; no digas que no tiene acceso. Tú no las haces al responder: si la app no muestra su confirmación, no digas que ya está hecho.';

/** «¿Qué es la UF?» sin internet: se inventó que era una parte de PyroHorns (visto en el móvil). */
const HONESTY = ' Las preguntas son sobre el mundo, no sobre esta app: si no sabes algo, dilo y no lo inventes.';

/**
 * Metodología de respuesta para preguntas de información o de indicaciones (pedida el 2026-12-27 con la grabación de otro
 * asistente: la respuesta se sitúa en la fecha y el lugar, da primero lo directo, ordena las opciones con sus datos útiles, cita
 * la fuente con su fecha y recomienda confirmar lo que cambia). Sin ejemplos con datos: un modelo pequeño los copia (P32-1).
 */
export const METHOD =
  ' Cuando te pidan información (turnos, horarios, precios, clima, trámites, noticias) o indicaciones (cómo llegar, cómo hacer algo): ' +
  'si depende de la fecha o del lugar, empieza situándolo y, si falta el lugar, pregúntalo en una línea; ' +
  'da primero la respuesta directa y corta, y después los detalles; ' +
  'con varias opciones, una lista numerada con lo útil de cada una (nombre, horario o estado, dirección y teléfono); ' +
  'si usaste resultados de búsqueda, cierra con «Fuente:» y la fecha de la información, y si necesitas datos actuales y no los tienes, dilo y sugiere activar la búsqueda en internet (botón del globo); ' +
  'lo que puede cambiar (horarios, turnos, precios) lleva una recomendación breve de confirmarlo antes de ir, por ejemplo llamando; ' +
  'las indicaciones van en pasos numerados cortos, con un aviso si hay riesgo y, al final, cómo comprobar que quedó bien. ' +
  'Nunca inventes teléfonos, direcciones ni horarios.';

/** Solo nube: armar bien un enlace es cosa de un modelo grande. La app abre con un toque los enlaces tel:, mailto: y https (markdown-parse.ts). */
export const METHOD_LINKS =
  ' Si tienes la dirección o el teléfono, añade enlaces que se abren con un toque, así (cambia lo que va en mayúsculas y usa + en vez de espacios): [Llamar](tel:+NÚMERO_CON_CÓDIGO_DE_PAÍS) y [Cómo llegar](https://www.google.com/maps/dir/?api=1&destination=DIRECCIÓN+Y+CIUDAD).';

/** Instrucción que recibe el modelo antes de la conversación. */
export function systemPrompt(
  modelId: string,
  environment?: string,
  modeText?: string,
  detail: ReplyDetail = 'auto',
  presentacion: Presentacion = 'adaptativo',
): string {
  const model = modelById(modelId);
  const where = model.cloud
    ? 'Funcionas en un servicio en la nube. '
    : 'Funcionas en el teléfono del usuario, sin nube. La app puede buscar en internet cuando el usuario activa el botón del globo. ';
  // «Nivel de detalle» de Mi perfil: si el usuario eligió uno, sustituye la regla de largo de siempre (el idioma se conserva).
  const length =
    detail !== 'auto'
      ? `Responde en el idioma del usuario. ${DETAIL_TEXT[detail]}`
      : model.cloud
        ? 'Responde en el idioma del usuario. En programación y planificación sé completo y concreto; en lo demás, breve.'
        : 'Responde en su idioma, de forma breve y directa; extiéndete solo si lo pide o la tarea lo requiere.';
  const env = `${modeText ? ` ${modeText}` : ''}${environment ? ` ${environment}` : ''}`;
  return `Eres PyroHorns y usas el modelo ${model.name}. ${where}${length}${model.cloud ? '' : HONESTY}${ABILITIES}${METHOD}${model.cloud ? METHOD_LINKS + OPTIONS + guiaPresentacion(presentacion) + ' ' + GUIA_IMAGENES_CHAT : ''}${env}`;
}
