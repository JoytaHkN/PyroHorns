// P083: la tira de chips avisa con «›» cuando queda algo por ver a la derecha.
import { quedaALaDerecha, resumenElegido } from '@/lib/tira-deslizable';
import { check, done } from './helpers';

check(quedaALaDerecha(600, 360, 0), 'contenido más ancho que lo visible: hay más');
check(!quedaALaDerecha(360, 360, 0), 'cabe entero: no hay más');
check(!quedaALaDerecha(600, 360, 240), 'al final del recorrido: no hay más');
check(!quedaALaDerecha(600.5, 360, 240), 'los decimales del desplazamiento no cuentan');
// P119: la tira plegable dice lo elegido.
check(resumenElegido([{ label: 'Todas', soft: true }, { label: '✓ Mi cuenta', soft: false }]) === 'Mi cuenta', 'tira: toma la ficha con soft=false y quita el ✓');
check(resumenElegido([{ label: 'A', on: false }, { label: 'B', on: true }]) === 'B', 'tira: toma la ficha con on=true');
check(resumenElegido([{ title: 'Sonido', selected: true }]) === 'Sonido', 'tira: toma el título de una pestaña elegida');
check(resumenElegido([{ label: 'Pegar' }, { label: 'Elegir' }]) === '', 'tira: sin nada marcado, vacío');
done();
