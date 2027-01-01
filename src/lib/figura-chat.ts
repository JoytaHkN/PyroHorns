/**
 * P094: «Ver como figura isométrica» en el chat general. Los modelos del chat no pueden usar habilidades, así que la figura la hace
 * un agente (OpenCode o Claude Code, por la cadena de «Estudia con…») con la habilidad «anatomy», a partir de la pregunta y la
 * respuesta. Puro (sin nada nativo) para poder probarlo; `crearAnimacion` hace el trabajo.
 */
import type { PedidoAnimacion } from './animacion';
import { tituloDeRespuesta } from './respuesta-pdf';

/** Nombre de la cadena de agentes (como el de un cuaderno): el chat general usa la automática. */
export const CADENA_FIGURAS = 'Chat';
/** Lo más que se le da al agente como material: una respuesta larga no aporta más a la figura. */
export const MAX_FUENTE_FIGURA = 12000;

/** El pedido de la figura: la habilidad «anatomy» y, como material, la pregunta (si se conoce) y la respuesta. */
export function pedidoFigura(respuesta: string, pregunta = ''): PedidoAnimacion {
  const tema = tituloDeRespuesta(respuesta);
  const fuentes = [pregunta.trim() ? `PREGUNTA DEL USUARIO:\n${pregunta.trim()}` : '', `RESPUESTA:\n${respuesta.trim()}`].filter(Boolean).join('\n\n').slice(0, MAX_FUENTE_FIGURA);
  return {
    tema,
    pedido:
      'una figura isométrica interactiva que represente lo que dice la respuesta (un objeto físico bien hecho cuyo funcionamiento sea la idea), ' +
      'con las cifras y nombres tal como aparecen en el material, para entenderlo de un vistazo.',
    fuentes,
    habilidad: 'anatomy',
  };
}

/** ¿Vale la pena ofrecer la figura? Una respuesta de una línea («Listo», un saludo) no da para una figura. */
export const sirveParaFigura = (respuesta: string): boolean => respuesta.replace(/\s+/g, ' ').trim().length >= 160;
