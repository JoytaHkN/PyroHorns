// P054: el diagrama de cada lección cabe en el teléfono sin que una etiqueta caiga sobre otro nodo, con letra normal y grande.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { COURSES } from '@/data/aprender';
import { acomodar, separacionVertical } from '@/lib/aprender/diagrama-layout';
import { CANVAS_H, CANVAS_W } from '@/lib/aprender/tipos';
import { check, done } from './helpers';

const capas = [
  { id: 'a', x: 75, y: 25 },
  { id: 'b', x: 75, y: 70 },
  { id: 'c', x: 75, y: 115 },
  { id: 'd', x: 245, y: 25 },
];
check(separacionVertical(capas) === 45, 'separación entre capas apiladas');
const chico = acomodar({ nodos: capas, lienzo: { w: CANVAS_W, h: CANVAS_H }, ancho: 330, altoMax: 260, linea: 15, conEstado: true });
check(chico.nodo >= 24 && chico.nodo <= 40, 'iconos entre 24 y 40 dp');
check(chico.etiquetas.a!.lado === 'derecha' || chico.etiquetas.a!.lado === 'izquierda', 'capas apretadas con estado: la etiqueta va al costado');
const alto = acomodar({ nodos: capas, lienzo: { w: CANVAS_W, h: CANVAS_H }, ancho: 700, altoMax: 200, linea: 15, conEstado: false });
check(alto.alto <= 200 + 16 && alto.dx > 6, 'en pantallas anchas no pasa del alto máximo y se centra');
const suelto = acomodar({ nodos: [{ id: 'a', x: 60, y: 90 }, { id: 'b', x: 260, y: 90 }], lienzo: { w: CANVAS_W, h: CANVAS_H }, ancho: 330, altoMax: 260, linea: 15, conEstado: true });
check(suelto.etiquetas.a!.lado === 'abajo' && suelto.etiquetas.a!.lineas === 2, 'nodos sueltos: etiqueta debajo, en dos líneas');

// Todas las lecciones, con letra normal (13) y grande (14, el tope del diagrama), en teléfonos de 330 y 300 dp de ancho útil.
let revisadas = 0;
let angostas = 0;
const choca = (a: { x0: number; x1: number; y0: number; y1: number }, b: typeof a) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
for (const ancho of [330, 300])
  for (const linea of [13, 14])
    for (const c of COURSES)
      for (const l of c.lessons) {
        const h = l.height ?? CANVAS_H;
        const conEstado = l.steps.some((s) => s.state && Object.keys(s.state).length > 0);
        const a = acomodar({ nodos: l.nodes, lienzo: { w: CANVAS_W, h }, ancho, altoMax: 290, linea, conEstado });
        revisadas++;
        const cajas = l.nodes.map((n) => a.etiquetas[n.id]!.caja);
        l.nodes.forEach((n, i) => {
          if (a.etiquetas[n.id]!.lineas === 1) angostas++;
          for (const [j, o] of l.nodes.entries()) {
            if (j === i) continue;
            const ox = a.dx + o.x * a.scale;
            const oy = a.dy + o.y * a.scale;
            const r = a.nodo / 2;
            if (choca(cajas[i]!, { x0: ox - r, x1: ox + r, y0: oy - r, y1: oy + r })) check(false, `${c.id}/${l.id} (${ancho} dp, línea ${linea}): la etiqueta de «${n.label}» toca el icono de «${o.label}»`);
            if (j > i && choca(cajas[i]!, cajas[j]!)) check(false, `${c.id}/${l.id} (${ancho} dp, línea ${linea}): las etiquetas de «${n.label}» y «${o.label}» se montan`);
          }
        });
      }
check(revisadas > 40, `revisadas ${revisadas / 4} lecciones en 4 tamaños`);
console.log(`etiquetas en una línea: ${angostas}`);

const ui = readFileSync(join(process.cwd(), 'src/components/aprender/diagram.tsx'), 'utf8');
check(ui.includes('acomodar(') && ui.includes('maxFontSizeMultiplier={1.1}') && ui.includes('et.caja'), 'el diagrama usa el acomodo y no crece sin tope con la letra');
done();
