/**
 * P071 (parte 2): título de conversación con IA (función «titulo»). Parte pura: arma el pedido y limpia la respuesta del modelo a un
 * título corto. La orquestación (elegir el modelo del reparto, llamar al agente y renombrar sin pisar un cambio tuyo) está en
 * `engine.ts`. Solo se usa cuando el chat ya va por OpenCode (decisión del usuario del 2026-12-31).
 */

/** El pedido para el modelo: un título corto en el idioma del mensaje, sin adornos. */
export function promptTitulo(mensaje: string): string {
  return [
    'Pon un título muy corto para esta conversación: máximo 6 palabras, en el idioma del mensaje, sin comillas, sin punto final y sin la palabra «título».',
    'Responde solo con el título.',
    '',
    `Mensaje: ${mensaje.slice(0, 600)}`,
  ].join('\n');
}

/** Limpia la respuesta del modelo a un título de una línea, sin comillas ni adornos, con un tope de largo. */
export function limpiarTitulo(crudo: string): string {
  const primera = crudo.trim().split('\n').find((l) => l.trim()) ?? '';
  const sinAdornos = primera
    .replace(/^\s*(t[íi]tulo\s*:?)\s*/i, '')
    .replace(/^["'«»*#\s]+/, '')
    .replace(/["'«».*\s]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  const corto = sinAdornos.split(' ').slice(0, 8).join(' ');
  return corto.length > 48 ? `${corto.slice(0, 46)}…` : corto;
}
