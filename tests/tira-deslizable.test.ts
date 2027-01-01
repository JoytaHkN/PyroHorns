// P083: la tira de chips avisa con «›» cuando queda algo por ver a la derecha.
import { quedaALaDerecha } from '@/lib/tira-deslizable';
import { check, done } from './helpers';

check(quedaALaDerecha(600, 360, 0), 'contenido más ancho que lo visible: hay más');
check(!quedaALaDerecha(360, 360, 0), 'cabe entero: no hay más');
check(!quedaALaDerecha(600, 360, 240), 'al final del recorrido: no hay más');
check(!quedaALaDerecha(600.5, 360, 240), 'los decimales del desplazamiento no cuentan');
done();
