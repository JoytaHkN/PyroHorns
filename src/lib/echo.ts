/**
 * El modelo del teléfono a veces empieza repitiendo en negrita lo que se le dijo (visto el 2026-11-29). Se quita antes de
 * mostrarlo, leerlo y guardarlo, para que tampoco lo imite en el turno siguiente.
 */
const words = (s: string): string[] => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

function repeats(bold: string, question: string): boolean {
  const said = words(question);
  const echoed = words(bold);
  if (!echoed.length || !said.length) return false;
  // «R.I.P.» son tres letras sueltas: se compara también todo junto.
  if (echoed.join('') === said.join('')) return true;
  const hits = echoed.filter((w) => said.includes(w)).length;
  return echoed.length >= 4 && hits >= echoed.length * 0.8 && echoed.length >= said.length * 0.6;
}

/** `final` falso mientras llega: una repetición a medias se retiene hasta saber si lo es. */
export function withoutEcho(reply: string, question: string, final: boolean): string {
  const start = reply.trimStart();
  if (!start.startsWith('*')) return reply;
  const closed = start.match(/^\*\*([^*\n]+)\*\*[\s.:,-]*/);
  if (closed) {
    if (!repeats(closed[1]!, question)) return reply;
    const rest = start.slice(closed[0].length);
    // Si no dijo nada más, se deja como está: mejor la repetición que una respuesta vacía.
    return rest || !final ? rest : reply;
  }
  if (final) return reply;
  const partial = words(start).join('');
  return words(question).join('').startsWith(partial) ? '' : reply;
}
