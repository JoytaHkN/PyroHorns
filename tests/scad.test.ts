import { extractScad, scadName, scadPrompt, scadProblem, scadScript } from '@/lib/scad';
import { check, done } from './helpers';

check(extractScad('Aquí va:\n```openscad\ncube([10,10,10]);\n```\nlisto') === 'cube([10,10,10]);', 'saca el código del bloque');
check(extractScad('cube(5);') === 'cube(5);', 'sin bloque, todo el texto');
check(scadProblem('cube([20,20,5]);') === null && scadProblem('difference(){ cylinder(h=10,r=5); sphere(2); }') === null, 'código normal vale');
check(scadProblem('import("/etc/passwd"); cube(1);') !== null && scadProblem('include <x.scad>\ncube(1);') !== null && scadProblem('surface(file="a.dat"); cube(1);') !== null, 'no se leen archivos');
check(scadProblem('// use this\ncube([1,2,3]);') === null, 'una palabra en un comentario no molesta');
check(scadProblem('texto sin formas') !== null && scadProblem('x') !== null, 'sin formas o sin código no se ejecuta');
check(scadName('Un jarrón con asa', 5) === 'un-jarron-con-asa-5' && scadName('¿¿??', 7) === 'modelo-7', 'nombre de archivo seguro');
check(scadPrompt('un vaso').includes('Pedido: un vaso') && scadPrompt('x').includes('no uses include'), 'el pedido va con las reglas');
const s = scadScript("cube(1); // l'a", 'a-1', '/workspace/3d');
check(s.includes("'cube(1); // l'\\''a'") && s.includes('openscad -o') && s.includes('apt-get install -y openscad'), 'la orden cita bien el código');
done();
