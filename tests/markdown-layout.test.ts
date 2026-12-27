// Markdown que cabe en la pantalla: listas con sangría francesa, citas, rayas, tablas y código con desplazamiento lateral
// propio, sin anchos fijos y a la izquierda por defecto. Los textos de prueba son inventados.
import { readFileSync } from 'node:fs';
import { parseBlocks, tableColumnWidths, type Block, type ListItem } from '@/components/markdown-parse';
import { check, done } from './helpers';

const kinds = (bs: Block[]) => bs.map((b) => b.kind).join(',');
const items = (b: Block | undefined): ListItem[] => (b?.kind === 'list' ? b.items : []);

// --- Listas ---------------------------------------------------------------------------------------------------------
const resp = [
  'Cómo queda:',
  '- **Deuda:** es el cupo total menos el disponible, y suma en «Debes».',
  '- Una compra de $1.234 baja el disponible.',
  '',
  'Límites:',
  '1. No vincula compras anteriores.',
  '2. Dos pagos iguales el mismo día cuentan como uno.',
].join('\n');
const r = parseBlocks(resp);
check(kinds(r) === 'para,list,para,list', 'párrafo + lista de viñetas + párrafo + lista numerada');
check(items(r[1]).length === 2 && items(r[1]).every((it) => it.marker === '•' && !it.ordered && it.depth === 0), 'viñetas «-» como «•» de nivel 0');
check(items(r[1])[0]!.text.startsWith('**Deuda:**'), 'la negrita del punto queda para el parser en línea');
check(items(r[3]).map((it) => it.marker).join(' ') === '1. 2.' && items(r[3]).every((it) => it.ordered), 'numerada: conserva el número escrito');

const nested = parseBlocks('- uno\n  - uno.a\n    - uno.a.i\n  - uno.b\n- dos\n\t- dos.a');
check(items(nested[0]).map((it) => it.depth).join('') === '012101', 'listas anidadas por sangría (también con tabulador)');
check(items(nested[0]).map((it) => it.marker).join('') === '•◦▪◦•◦', 'viñeta distinta por nivel');
check(items(parseBlocks('1. a\n   - b\n2. c')[0]).map((it) => `${it.depth}${it.ordered ? 'n' : 'v'}`).join(',') === '0n,1v,0n', 'viñetas dentro de una numerada');
const deep = items(parseBlocks(Array.from({ length: 9 }, (_, i) => `${' '.repeat(i * 2)}- n${i}`).join('\n'))[0]);
check(deep.length === 9 && Math.max(...deep.map((it) => it.depth)) === 4, 'como mucho 5 niveles: no se come el ancho');

const cont = parseBlocks('- primero\n  sigue el primero\n- segundo\nPárrafo aparte');
check(kinds(cont) === 'list,para' && items(cont[0])[0]!.text === 'primero\nsigue el primero', 'línea con sangría sigue el punto; sin sangría, párrafo aparte');
check(kinds(parseBlocks('Texto\n- a\n- b')) === 'para,list', 'una lista justo debajo de un párrafo');
const tasks = items(parseBlocks('- [ ] pendiente\n- [x] hecha')[0]);
check(tasks.map((t) => `${t.marker}${t.text}`).join('|') === '☐pendiente|☑hecha', 'casillas de tareas');
check(items(parseBlocks('• punto con viñeta pegada de otro sitio')[0]).length === 1, 'viñeta «•» escrita a mano');

for (const s of ['*cursiva* al empezar', '**Negrita:** al empezar', '-sin espacio', '2026 fue un año', '-5 grados', '1.5 litros']) {
  check(parseBlocks(s).every((b) => b.kind === 'para'), `no es lista: ${s}`);
}

// --- Citas y rayas --------------------------------------------------------------------------------------------------
const q = parseBlocks('Antes\n> cita **larga**\n> - con punto\n>\n> otra línea\nDespués');
check(kinds(q) === 'para,quote,para', 'cita entre dos párrafos');
const inner = q[1]?.kind === 'quote' ? q[1].blocks : [];
check(kinds(inner) === 'para,list,para', 'la cita lleva sus propios bloques (párrafo, lista, párrafo)');
check(kinds(parseBlocks('> > dentro')) === 'quote' && kinds((parseBlocks('> > dentro')[0] as { blocks: Block[] }).blocks) === 'quote', 'citas anidadas');
check(kinds(parseBlocks('a\n---\nb')) === 'para,rule,para' && kinds(parseBlocks('* * *')) === 'rule', 'raya horizontal');
check(kinds(parseBlocks('| a | b |\n|---|---|\n| 1 | 2 |')) === 'table', 'la raya de una tabla no es raya horizontal');
check(parseBlocks('```sh\n- no es lista\n> ni cita\n```')[0]!.kind === 'code', 'dentro del código no hay listas ni citas');
check(kinds(parseBlocks('- a ▍')) === 'list' && kinds(parseBlocks('```js\nlet x = 1 ▍')) === 'code', 'con el cursor de streaming al final');

// --- Tablas ---------------------------------------------------------------------------------------------------------
const rows = [
  ['Col', 'Descripción'],
  ['a', 'una frase bastante larga que en un teléfono no cabe en una sola línea de la celda'],
];
for (const scale of [0.88, 1, 1.15, 1.3]) {
  const px = Math.round(15 * scale);
  const w = tableColumnWidths(rows, px);
  check(w.length === 2 && w[0]! >= Math.round(px * 5) && w[1]! <= Math.round(px * 16) && w[1]! > w[0]!, `columnas a medida con letra ${scale}`);
}
const wide = tableColumnWidths([['x'], ['https://example.com/una/direccion/larguisima/sin/espacios/para/probar']], 15);
check(wide[0] === Math.round(15 * 16), 'una dirección larguísima no ensancha la columna sin límite (se parte en la celda)');
check(tableColumnWidths([['**a**', '[b](https://example.com/muy/larga)']], 15).every((x) => x === 75), 'la negrita y la dirección del enlace no cuentan en el ancho');
check(tableColumnWidths([], 15).length === 0, 'tabla vacía');

// --- Contrato de diseño (código) -----------------------------------------------------------------------------------
const md = readFileSync('src/components/markdown.tsx', 'utf8');
const text = readFileSync('src/components/text.tsx', 'utf8');
const fixed = /\b(?:width|maxWidth|minWidth)\s*:\s*\d/;
check(!fixed.test(md) && !fixed.test(text), 'sin anchos fijos en dp en el Markdown ni en T (se calculan con el tamaño de letra)');
check((md.match(/<ScrollView horizontal/g) ?? []).length === 2, 'desplazamiento lateral solo en dos sitios (código y tablas)');
check(/<ScrollView horizontal[^>]*>\s*<T weight="mono"/.test(md), 'el código se desplaza de lado en vez de partirse');
check(/flexWrap: 'wrap'/.test(md), 'los botones del bloque de código bajan de fila con letra grande');
check(/justify && justified\(/.test(text) && !/justified\(weight/.test(text), 'T no justifica si no se le pide');
for (const f of ['src/app/taller-chat.tsx', 'src/components/message.tsx']) {
  const s = readFileSync(f, 'utf8');
  check(/<Markdown text=/.test(s) && !/<Markdown[^>]*\bjustify\b/.test(s), `${f}: las respuestas del chat, a la izquierda`);
}
for (const f of ['src/components/restore-screen.tsx', 'src/components/backup-password.tsx']) {
  check(!/textAlign: 'justify'/.test(readFileSync(f, 'utf8')), `${f}: sin justificar a mano`);
}

done();
