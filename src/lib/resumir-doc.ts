/**
 * P071 (parte 2, función «resumen-doc»): resumir un documento de «Mis documentos» con el modelo de contexto enorme del reparto. Parte
 * pura: rearma el texto desde los fragmentos guardados y arma el pedido (breve o detallado), sin inventar. La orquestación (elegir el
 * modelo, llamar al agente, apuntar el catastro) está en `resumir-doc-run.ts`.
 */

/** Tope de letras que se le mandan al modelo (un documento enorme se recorta y se avisa). El modelo de «contexto» aguanta mucho. */
export const RESUMEN_MAX_LETRAS = 120_000;

/** Rearma el texto del documento desde sus fragmentos, en orden; recorta al tope y avisa si se pasó. */
export function textoDeChunks(chunks: readonly { pos: number; text: string }[], tope = RESUMEN_MAX_LETRAS): { texto: string; recortado: boolean } {
  const ordenado = [...chunks].sort((a, b) => a.pos - b.pos).map((c) => c.text).join('\n').trim();
  return ordenado.length <= tope ? { texto: ordenado, recortado: false } : { texto: ordenado.slice(0, tope), recortado: true };
}

const NO_INVENTAR = 'Usa solo lo que dice el documento; no inventes datos, cifras ni nombres. Si algo no está, no lo pongas. Responde en el idioma del documento.';

/** El pedido para el modelo: breve (En pocas palabras + Puntos clave + Ojo) o detallado (por secciones), en Markdown. */
export function promptResumen(o: { nombre: string; texto: string; detallado: boolean; recortado: boolean }): string {
  const aviso = o.recortado ? 'El documento es muy largo: resume solo la parte que recibes y dilo al final en una línea.' : '';
  const forma = o.detallado
    ? 'Haz un resumen DETALLADO en Markdown, recorriendo el documento por secciones o capítulos: un encabezado «## » por sección con un párrafo breve de lo que dice cada una. Al final, una sección «## Ojo» con lo que conviene no pasar por alto.'
    : 'Haz un resumen BREVE en Markdown con tres partes: «## En pocas palabras» (dos o tres frases), «## Puntos clave» (lista de 4 a 7 viñetas) y «## Ojo» (lo importante que no hay que pasar por alto).';
  return [`Resume este documento: «${o.nombre}».`, forma, NO_INVENTAR, aviso, '', 'Documento:', o.texto].filter(Boolean).join('\n');
}

/** Limpia la respuesta del modelo: quita una valla de código que envuelva todo y espacios sobrantes. */
export function limpiarResumen(raw: string | null | undefined): string {
  let t = (raw ?? '').trim();
  const valla = t.match(/^```[a-z]*\n([\s\S]*?)\n```$/i);
  if (valla) t = valla[1]!.trim();
  return t;
}
