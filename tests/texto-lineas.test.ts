import { check, done } from './helpers';
import { bajarTamano, cortaPalabra } from '@/lib/texto-lineas';

// Lo que vio Grace en la cabecera del chat con letra muy grande.
check(cortaPalabra('Nueva conversación', ['Nueva conv', 'ersación']), 'detecta «Nueva conv / ersación»');
check(cortaPalabra('Nueva conversación', ['Nueva conve', 'rsación']), 'detecta cualquier corte dentro de la palabra');
check(cortaPalabra('Nueva conversación', ['Nueva', 'conversación']) === false, 'corte entre palabras: no cuenta');
check(cortaPalabra('Nueva conversación', ['Nueva conversación']) === false, 'una sola línea: no cuenta');
check(cortaPalabra('Prueba', ['Prueba']) === false, 'título corto: no cuenta');
check(cortaPalabra('', ['']) === false, 'texto vacío: no cuenta');

// Con «…» al final (título largo recortado): solo se miran las líneas completas.
check(cortaPalabra('Reunión de apoderados del curso', ['Reunión de apo', 'derados del cu…']), 'título largo: cuenta si la primera línea parte una palabra');
check(cortaPalabra('Reunión de apoderados del curso', ['Reunión de', 'apoderados del cu…']) === false, 'título largo cortado entre palabras: no cuenta');

// Lo que Android puede cortar sin partir una palabra.
check(cortaPalabra('Paso a paso', ['Paso a', 'paso']) === false, 'tras un espacio');
check(cortaPalabra('Paso-a-paso largo', ['Paso-', 'a-paso largo']) === false, 'tras un guion');
check(cortaPalabra('Viernes 10/01/2027', ['Viernes 10/', '01/2027']) === false, 'tras una barra de fecha');
check(cortaPalabra('Primera línea\nSegunda', ['Primera línea', 'Segunda']) === false, 'tras un salto de línea del propio texto');

// Una línea que no sale en el texto (Android le puso un guion de separación): no se decide nada.
check(cortaPalabra('conversación', ['conversa-', 'ción']) === false, 'línea con guion automático: no cuenta como corte');

// Los emojis y otros caracteres de dos unidades se cuentan igual en el texto y en la línea.
check(cortaPalabra('📁 Proyecto αβγδεζηθικ', ['📁 Proyecto αβγδ', 'εζηθικ']), 'funciona con emojis delante');
check(cortaPalabra('📁 Proyecto αβγδεζηθικ', ['📁 Proyecto', 'αβγδεζηθικ']) === false, 'emojis delante, corte entre palabras');

// Bajar por pasos con suelo.
check(bajarTamano(1, 0.1, 0.6) === 0.9, 'baja un paso');
check(bajarTamano(0.65, 0.1, 0.6) === 0.6, 'no baja del suelo');
check(bajarTamano(0.6, 0.1, 0.6) === 0.6, 'en el suelo se queda');
check(bajarTamano(1 - 0.1 - 0.1, 0.1, 0.6) === 0.7, 'sin residuos de coma flotante (0,8 − 0,1 = 0,7)');

done();
