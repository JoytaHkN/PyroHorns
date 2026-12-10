/** Parte un texto largo por párrafos en trozos que se puedan mostrar y traducir de a uno. Puro. */
export function splitSections(text: string, size = 1500): string[] {
  const out: string[] = [];
  let current = '';
  for (const paragraph of text.split(/\n{2,}/)) {
    const heading = paragraph.startsWith('#');
    // Un título empieza trozo nuevo, para que no quede colgando al final del anterior.
    if (current && (current.length + paragraph.length > size || (heading && current.length > size / 2))) {
      out.push(current);
      current = '';
    }
    current = current ? `${current}\n\n${paragraph}` : paragraph;
  }
  if (current) out.push(current);
  return out;
}
