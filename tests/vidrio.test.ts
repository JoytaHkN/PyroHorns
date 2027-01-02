import { ESCALA_TIPO, tamanoDeEscala } from '../src/lib/escala-tipo';
import { FONDOS_APP, NIVELES_VIDRIO, azar, contraste, edificios, esFondoApp, esNivelVidrio, mezclar, parametrosVidrio, ventanas, type Rgb } from '../src/lib/vidrio';
import { check, done } from './helpers';

// Niveles: completo es el más transparente y desenfoca; apagado y «sin fondo al que apuntar» vuelven a casi opaco.
const comp = parametrosVidrio('completo', true, false, true);
const lig = parametrosVidrio('ligero', true, false, true);
const off = parametrosVidrio('apagado', true, false, true);
const sinFondo = parametrosVidrio('completo', true, false, false);
check(comp.intensity > lig.intensity && lig.intensity > 0, 'completo desenfoca más que ligero');
check(comp.alpha < lig.alpha && lig.alpha < off.alpha, 'cuanto más vidrio, más transparente la tarjeta');
check(off.intensity === 0 && sinFondo.intensity === 0, 'apagado y sin fondo no desenfocan');
check(sinFondo.alpha === off.alpha, 'sin fondo al que apuntar la tarjeta queda como apagado (se lee el texto)');
check(comp.alpha <= 0.34 && comp.alpha >= 0.14, 'completo queda en el rango del video (14–34 %)');
check(esNivelVidrio('completo') && !esNivelVidrio('x') && esFondoApp('foto') && !esFondoApp(3), 'validadores');
check(NIVELES_VIDRIO.length === 3 && FONDOS_APP.length === 3, 'tres niveles y tres fondos');

// Escena: repetible y con ventanas encendidas.
const a = azar(5);
const b = azar(5);
check(a() === b() && a() === b(), 'el azar con semilla se repite');
const ed = edificios();
const primero = ed[0]!;
check(ed.length > 8 && ed.every((e) => e.alto > 0 && e.ancho > 0), 'la ciudad tiene edificios');
check(ed.some((e) => e.plano === 0) && ed.some((e) => e.plano === 1), 'dos planos de edificios');
const vs = ed.flatMap((e, i) => ventanas(e, 170, 100 + i));
const enc = vs.filter((v) => v.encendida).length;
check(vs.length > 100 && enc > vs.length * 0.2 && enc < vs.length * 0.6, `ventanas encendidas en proporción (${enc}/${vs.length})`);
check(JSON.stringify(ventanas(primero, 170, 1)) === JSON.stringify(ventanas(primero, 170, 1)), 'las ventanas no cambian entre dibujos');

// Contraste (V5): el texto sobre el vidrio debe llegar a 4,5 con el fondo más claro que puede haber detrás.
const textoOscuro: Rgb = [245, 245, 248]; // pal.text en oscuro (claro sobre oscuro)
const fondoNocheClaro: Rgb = [217, 133, 63]; // horizonte ámbar, lo más claro de la escena de noche
const veloNoche = mezclar(fondoNocheClaro, [8, 6, 14], 0.3);
const tarjetaNoche = mezclar(veloNoche, [16, 16, 20], comp.alpha);
check(contraste(textoOscuro, tarjetaNoche) >= 4.5, `noche: texto sobre tarjeta completa ${contraste(textoOscuro, tarjetaNoche).toFixed(1)}:1 ≥ 4,5`);
const textoClaro: Rgb = [26, 26, 34];
const fondoDia: Rgb = [143, 180, 222]; // lo más oscuro de la escena de día (cielo alto)
const velo = mezclar(fondoDia, [255, 255, 255], 0.22);
const compClaro = parametrosVidrio('completo', false, false, true);
const tarjetaDia = mezclar(velo, [244, 240, 242], compClaro.alpha);
check(contraste(textoClaro, tarjetaDia) >= 4.5, `día: texto sobre tarjeta completa ${contraste(textoClaro, tarjetaDia).toFixed(1)}:1 ≥ 4,5`);
check(contraste([0, 0, 0], [255, 255, 255]) > 20.9, 'contraste negro/blanco = 21');

// Escala tipográfica: pocos tamaños y ninguno pierde el orden.
const usados = new Set([11, 12, 13, 14, 15, 16, 17, 18, 20, 22, 24, 26, 30, 34, 36, 40, 44].map(tamanoDeEscala));
check(usados.size <= 5, `17 tamaños caen en ${usados.size} (${[...usados].join(', ')})`);
check(tamanoDeEscala(9) === 9 && tamanoDeEscala(10) === 10, 'lo muy pequeño no se toca');
check(tamanoDeEscala(62) === 62, 'una cifra enorme no se toca');
let orden = true;
let prev = 0;
for (let n = 9; n <= 60; n++) {
  const t = tamanoDeEscala(n);
  if (t < prev) orden = false;
  prev = t;
}
check(orden, 'la escala nunca invierte el orden');
check(Object.values(ESCALA_TIPO).every((n, i, l) => i === 0 || n > (l[i - 1] ?? 0)), 'la escala crece');
done();
