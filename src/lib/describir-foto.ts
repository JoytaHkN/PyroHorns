/**
 * P071 (parte 2, función «describir-foto»): describir una foto con el modelo de visión de OpenCode (o Claude). Parte pura: el pedido
 * para el agente y el guion de Debian. Como el modelo «ve» la imagen leyéndola del disco (su herramienta Read), la foto se copia a una
 * carpeta de Debian y el agente deja la descripción en `descripcion.md`. La foto no sale a internet. La orquestación, en `describir-foto-run.ts`.
 */

/** Carpeta enlazada Android↔Debian donde se copia la foto a describir. */
export const CARPETA_DESCRIBIR = '/workspace/describir-foto';

/** Comilla simple segura para bash (igual criterio que el resto de guiones). */
const q = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`;

/** Lo que se le pide al agente: mirar la imagen con su lectura de imágenes y dejar una descripción en español en `descripcion.md`. */
export function textoPedidoDescribir(foto: string): string {
  return [
    `Mira la imagen «${foto}» de ESTA carpeta con tu herramienta de lectura de imágenes (Read) y descríbela en español. No inventes lo que no se vea.`,
    'Escribe la descripción en un archivo «descripcion.md» de ESTA carpeta, en Markdown, con exactamente estas dos secciones:',
    '## Qué se ve\n(dos o tres frases con lo principal de la imagen)',
    '## Detalles\n(lista de 3 a 6 viñetas: objetos, personas, colores, luz, ambiente y el texto visible si lo hay)',
    'No incluyas datos personales ni identifiques a personas por su nombre. Responde dejando el archivo; tu última línea puede ser un resumen de una frase.',
  ].join('\n\n');
}

/** Guion en Debian: entra a la carpeta, corre el agente (tope de 10 min) y avisa si dejó `descripcion.md`. */
export function scriptDescribir(o: { carpeta: string; orden: string }): string {
  return [
    `mkdir -p ${q(o.carpeta)} && cd ${q(o.carpeta)} || exit 5`,
    'rm -f descripcion.md',
    `timeout 600 ${o.orden} 2>&1 | tail -n 20`,
    'if [ -s descripcion.md ]; then echo "@@DESC_OK:$(pwd)/descripcion.md"; else echo "@@DESC_SIN"; fi',
  ].join('\n');
}

/** Limpia la descripción: quita una valla de código envolvente y espacios. */
export function limpiarDescripcion(crudo: string | null | undefined): string {
  let t = (crudo ?? '').trim();
  const valla = t.match(/^```[a-z]*\n([\s\S]*?)\n```$/i);
  if (valla) t = valla[1]!.trim();
  return t;
}
