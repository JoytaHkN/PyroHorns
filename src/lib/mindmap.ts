/** El esquema que escribe el modelo (secciones y puntos, o listas con sangría) como árbol para dibujarlo. Puro. */
export interface MapNode {
  text: string;
  children: MapNode[];
}

/** Etiquetas que algunos modelos anteponen a cada línea («Rama principal:», «Subsubidea:»). */
const LABEL = /^(?:tema(?: central| principal)?|rama(?: principal| secundaria)?|(?:sub-?)*ideas?(?: principal)?|subtema|secci[oó]n)\s*\d*\s*[:\-–]\s*/i;

export function parseOutline(text: string, subject: string): MapNode {
  const root: MapNode = { text: subject, children: [] };
  const stack: { level: number; node: MapNode }[] = [{ level: -1, node: root }];
  /** Con títulos «##», los puntos cuelgan del último título. */
  let heading = false;
  for (const raw of text.split('\n')) {
    const title = raw.match(/^\s*(#{1,6})\s+(.*)$/);
    const item = raw.match(/^(\s*)(?:[-*•+]|\d+[.)])\s+(.*)$/);
    const body = (title?.[2] ?? item?.[2] ?? raw).replace(/\*\*|__|`/g, '').trim().replace(LABEL, '').replace(/[:：]\s*$/, '').trim();
    if (!body || LABEL.test(`${body}:`)) continue;
    let level: number;
    if (title) {
      heading = true;
      level = title[1]!.length - 1;
    } else if (item) level = (heading ? 10 : 0) + item[1]!.replace(/\t/g, '  ').length;
    else if (/^\s*\*\*.+\*\*:?\s*$/.test(raw)) {
      heading = true;
      level = 1;
    } else continue;
    while (stack[stack.length - 1]!.level >= level) stack.pop();
    const node: MapNode = { text: body, children: [] };
    stack[stack.length - 1]!.node.children.push(node);
    stack.push({ level, node });
  }
  // Un solo tronco con ramas: ese es el centro del mapa.
  const only = root.children.length === 1 ? root.children[0]! : null;
  return only?.children.length ? only : root;
}

/** Todo lo que cuelga de una rama, en orden y con su profundidad (para dibujarlo sin sangrías interminables). */
export function flatten(node: MapNode, depth = 0): { text: string; depth: number }[] {
  return node.children.flatMap((c) => [{ text: c.text, depth: Math.min(depth, 2) }, ...flatten(c, depth + 1)]);
}
