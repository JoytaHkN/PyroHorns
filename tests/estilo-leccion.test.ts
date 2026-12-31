// P056: el estilo de las lecciones llevado a los diagramas del chat y de los cuadernos (A) y a las guías de pasos (B).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { conexionesDe, geometriaDiagrama, leerDiagrama, sitioEtiqueta } from '@/lib/bloques-visuales';
import { anchoCuaderno } from '@/lib/cuaderno-diagram';
import { alternarPaso, pasoActual, pasosDeInicio, textoAvance } from '@/lib/guias';
import { useGuias } from '@/store/guias';
import { check, done } from './helpers';

const fuente = (r: string) => readFileSync(join(process.cwd(), r), 'utf8');

// Guías: qué paso toca y el avance.
check(pasoActual([], 4) === 1, 'sin marcar, toca el 1');
check(pasoActual([1, 2], 4) === 3, 'con 1 y 2 hechos, toca el 3');
check(pasoActual([2], 4) === 1, 'el primero sin marcar, aunque haya otros hechos después');
check(pasoActual([1, 2, 3], 4, [4]) === null, 'el opcional no impide «todo listo»');
check(pasoActual([1, 2, 3, 4], 4) === null, 'todos hechos');
check(textoAvance([1], 4, [4]) === 'Paso 2 de 4', 'texto «Paso N de M»');
check(textoAvance([1, 2, 3], 4, [4]) === '✓ Todo listo', 'texto de terminado');
check(JSON.stringify(alternarPaso([3, 1], 2, 4)) === '[1,2,3]', 'marcar deja la lista ordenada');
check(JSON.stringify(alternarPaso([1, 2, 3], 2, 4)) === '[1,3]', 'marcar de nuevo desmarca');
check(JSON.stringify(alternarPaso([1], 9, 4)) === '[1]' && JSON.stringify(alternarPaso([1, 7], 2, 4)) === '[1,2]', 'fuera de la guía no se marca y lo viejo fuera de rango se limpia');

// La tienda recuerda por guía y «Empezar de nuevo» borra solo esa.
useGuias.getState().alternar('mi-pc', 1, 4);
useGuias.getState().alternar('otra', 2, 3);
check(JSON.stringify(useGuias.getState().hechos['mi-pc']) === '[1]', 'la tienda guarda lo marcado');
useGuias.getState().reiniciar('mi-pc');
check(useGuias.getState().hechos['mi-pc'] === undefined && JSON.stringify(useGuias.getState().hechos.otra) === '[2]', 'reiniciar solo toca su guía');

// Pasos de un inicio de sesión en curso.
const estados = (p: ReturnType<typeof pasosDeInicio>) => p.map((x) => x.estado).join(',');
check(estados(pasosDeInicio({})) === 'actual,pendiente,pendiente', 'preparando: el primero en curso');
check(estados(pasosDeInicio({ url: 'https://a.b' })) === 'hecho,actual,pendiente', 'con la página: abrirla');
check(pasosDeInicio({ url: 'https://a.b', code: 'ABCD-EFGH' })[1]!.titulo.includes('escribir el código'), 'con código: dice que se escribe en la página');
const conCodigo = pasosDeInicio({ url: 'https://a.b', needsCode: true });
check(estados(conCodigo) === 'hecho,hecho,actual,pendiente' && conCodigo[2]!.titulo.includes('Pegar'), 'esperando el código: pegarlo aquí');

// Diagrama del chat: conexiones de un elemento y etiquetas sin montarse.
const d = leerDiagrama('Usuario -> App: pide\nApp -> Servidor: consulta\nServidor -> Base de datos\nApp -> Caché')!;
const app = d.nodos.find((n) => n.texto === 'App')!.id;
const c = conexionesDe(d, app);
check(c.entran.join() === 'Usuario' && c.salen.join() === 'Servidor,Caché' && c.aristas.length === 3, 'App viene de Usuario y va a Servidor y Caché');
check(conexionesDe(d, 99).aristas.length === 0, 'un id que no existe no tiene conexiones');
for (const ancho of [240, 300, 360]) {
  const g = geometriaDiagrama(d, ancho);
  const puestas: { x: number; y: number; w: number; h: number }[] = [];
  g.flechas.forEach((f) => {
    if (!f.etiqueta) return;
    const w = Math.min(120, f.etiqueta.length * 6 + 14);
    const s = sitioEtiqueta(f, g.cajas, w, 16, puestas);
    if (!s) return;
    const r = { ...s, w, h: 16 };
    const choca = (b: { x: number; y: number; w: number; h: number }) => r.x < b.x + b.w && r.x + r.w > b.x && r.y < b.y + b.h && r.y + r.h > b.y;
    check(!g.cajas.some(choca) && !puestas.some(choca), `a ${ancho} puntos, la etiqueta «${f.etiqueta}» no tapa cajas ni otras etiquetas`);
    puestas.push(r);
  });
  check(puestas.length >= 1, `a ${ancho} puntos, al menos una etiqueta encuentra sitio`);
}
check(sitioEtiqueta({ x1: 0, y1: 0, x2: 0, y2: 10 }, [{ x: -100, y: -100, w: 300, h: 300 }], 40, 16) === null, 'si todo está tapado, no se dibuja');

// Cuadernos: ancho según el espacio.
check(anchoCuaderno(100) === 240 && anchoCuaderno(330) === 330 && anchoCuaderno(900) === 480, 'el diagrama del cuaderno va de 240 a 480');

// Las pantallas usan el estilo.
const mipc = fuente('src/app/mi-pc.tsx');
check((mipc.match(/<PasoTarjeta /g) ?? []).length === 5 && mipc.includes('<AvanceGuia '), 'Mi PC: 5 pasos en tarjetas (el 5, RustDesk, P064) y su avance');
check(!/SectionLabel>\{?`?Paso \d/.test(mipc) && !mipc.includes('Paso 1 ·'), 'Mi PC: sin los títulos viejos «Paso N ·»');
check(!mipc.includes("<T size={11} selectable style={{ fontFamily: fonts.mono }}>"), 'Mi PC: todos los comandos en su recuadro con «Copiar»');
check((fuente('src/app/inicio-sesion.tsx').match(/<PasosEnCurso /g) ?? []).length === 2, 'Inicio de sesión: pasos en curso para las cuentas y Antigravity');
const cuaderno = fuente('src/components/cuaderno/diagram.tsx');
check(cuaderno.includes('<PanelCuadricula') && !cuaderno.includes('width={WIDTH}') && !cuaderno.includes('width={size}'), 'cuaderno: panel y ancho adaptable');
const chat = fuente('src/components/bloques-visuales.tsx');
check(chat.includes('<PanelCuadricula') && chat.includes('conexionesDe(') && chat.includes('sitioEtiqueta('), 'chat: panel, resaltado y etiquetas en sitio libre');

done();
