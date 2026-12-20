import { modelById } from '@/data/models';
import { DETAIL_TEXT, type ReplyDetail } from './profile-prefs';

/**
 * Para que las preguntas del modelo se puedan responder tocando (pedido por el usuario el 2026-11-25). Solo en la nube:
 * un modelo pequeño del teléfono respondió copiando el ejemplo (P32-1); en esos basta «pregunta + lista» (options.ts).
 */
const OPTIONS =
  ' Solo cuando necesites que el usuario decida algo, haz la pregunta y pon al final las respuestas posibles así:\n' +
  '```opciones\nPrimera respuesta\nSegunda respuesta\n```';

/** Para que el modelo no diga que no tiene acceso al teléfono (P37-2). Sin ejemplos: un modelo pequeño los copia. */
const ABILITIES = ' La app puede llamar a contactos, agendar, abrir y leer el calendario, poner alarmas, abrir el Reloj y anotar cuando se pide como una orden; no digas que no tiene acceso. Tú no las haces al responder: si la app no muestra su confirmación, no digas que ya está hecho.';

/** «¿Qué es la UF?» sin internet: se inventó que era una parte de PyroHorns (visto en el móvil). */
const HONESTY = ' Las preguntas son sobre el mundo, no sobre esta app: si no sabes algo, dilo y no lo inventes.';

/** Instrucción que recibe el modelo antes de la conversación. */
export function systemPrompt(modelId: string, environment?: string, modeText?: string, detail: ReplyDetail = 'auto'): string {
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
  return `Eres PyroHorns y usas el modelo ${model.name}. ${where}${length}${model.cloud ? '' : HONESTY}${ABILITIES}${model.cloud ? OPTIONS : ''}${env}`;
}
