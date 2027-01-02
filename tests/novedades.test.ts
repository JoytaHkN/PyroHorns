// Las mejoras de la versión salen como aviso dentro de la app (pedido del 2027-01-02).
import { readFileSync } from 'node:fs';
import { NOVEDADES } from '../src/data/novedades';
import { debeMostrarNovedades, textoNovedades } from '../src/lib/novedades';
import { check, done } from './helpers';

check(!debeMostrarNovedades(null, '0.1.0 (abc)'), 'primera instalación: sin aviso');
check(!debeMostrarNovedades('0.1.0 (abc)', '0.1.0 (abc)'), 'misma compilación: sin aviso');
check(debeMostrarNovedades('0.1.0 (abc)', '0.1.0 (def)'), 'tras actualizar: aviso');
const { mensaje } = textoNovedades();
check(mensaje.split('\n\n').length === NOVEDADES.length && mensaje.startsWith('• '), 'una viñeta por mejora');
check(readFileSync('src/app/index.tsx', 'utf8').includes('debeMostrarNovedades(anterior, APP_BUILD)'), 'cableado al terminar la intro');
check(readFileSync('src/app/mi-perfil.tsx', 'utf8').includes('Ver novedades'), 'se puede releer desde Perfil');
done();
