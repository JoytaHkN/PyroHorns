// P062: los botones de arriba de una nota (Fijar, Color, Hacer lista, Etiquetas, Recordar…) se acomodan en filas y no se pierden
// por la derecha en una franja que se desliza.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { check, done } from './helpers';

const src = readFileSync(join(process.cwd(), 'src/app/note.tsx'), 'utf8');
const franja = src.slice(src.indexOf("label={keep.pinned ? '📌 Fijada'") - 400, src.indexOf("label={keep.pinned ? '📌 Fijada'"));
check(franja.includes("flexWrap: 'wrap'"), 'los botones van en filas que se acomodan al ancho');
check(!franja.includes('horizontal'), 'ya no es una franja horizontal que corta los botones');
done();
