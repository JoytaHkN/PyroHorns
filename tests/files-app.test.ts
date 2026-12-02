// Gestor de archivos + por defecto: lectura de lo que devuelve el módulo nativo (sin expo-router: ver files-app-parse).
import { parseFoundApp } from '@/lib/files-app-parse';
import { check, done } from './helpers';

check(parseFoundApp('')?.package === undefined && parseFoundApp('no es json') === null && parseFoundApp('{}') === null, 'sin nada o con basura: nada');
check(parseFoundApp('{"package":"com.ejemplo.archivos","label":"Gestor de archivos +"}')?.package === 'com.ejemplo.archivos', 'lee el paquete y el nombre');
check(parseFoundApp('{"package":"x"}')?.label === 'x', 'sin nombre usa el paquete');
check(parseFoundApp('{"package":"","label":"a"}') === null && parseFoundApp('{"package":5}') === null, 'paquete vacío o raro: nada');
done();
