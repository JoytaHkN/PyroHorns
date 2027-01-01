/**
 * P095: tres lecciones nuevas de «Diseñado para crecer», de los temas que el estudio de SimuVeda mostró que faltaban (expulsión de
 * caché, pool de conexiones y candados distribuidos). Textos, diagramas y prácticas propios; cada práctica se probó.
 */
import type { VLesson } from '@/lib/aprender/tipos';
import { F, L, N, start } from './arma';

export const DISENO_NUEVAS: { despuesDe: string; leccion: VLesson }[] = [
  {
    despuesDe: 'cache',
    leccion: {
      id: 'expulsion',
      title: 'Caché llena: qué se expulsa',
      summary: 'LRU, LFU y FIFO: quién sale cuando ya no cabe nada.',
      nodes: [
        N('app', '📱', 'Aplicación', 45, 95, 'Pide datos una y otra vez.'),
        N('cache', '⚡', 'Caché', 160, 40, 'Rápida y pequeña: cabe muy poco.'),
        N('bd', '🗄️', 'Base de datos', 275, 95, 'Lenta, pero tiene todo.'),
        N('politica', '🧠', 'Política', 160, 155, 'La regla que decide quién sale.'),
      ],
      links: [L('app', 'cache', 'pide'), L('cache', 'bd', 'si falla', true), L('politica', 'cache', 'expulsa')],
      widget: 'replacement',
      steps: [
        { text: 'Una **caché** es rápida porque es **pequeña**. Cuando se llena y llega un dato nuevo, alguien tiene que **salir**.', focus: ['cache'], state: { cache: '3 de 3' } },
        { text: 'Si el dato pedido no está (**fallo**), se va a la base de datos, se **guarda en la caché** y, si no cabe, se **expulsa** otro.', flow: [F('app', 'cache', 'X', 'info'), F('cache', 'bd', 'no está', 'bad'), F('bd', 'cache', 'X', 'ok')] },
        { text: '**LRU** expulsa lo **menos usado recientemente**. Apuesta a que lo que usaste hace poco lo volverás a usar. Es la más común.', focus: ['politica'], state: { politica: 'LRU' } },
        { text: '**LFU** expulsa lo **menos usado en total**: protege a los datos populares, pero uno que fue famoso hace meses puede quedarse ocupando un hueco.', focus: ['politica'], state: { politica: 'LFU' } },
        { text: '**FIFO** expulsa al **más antiguo** sin mirar el uso, y el **TTL** borra por **tiempo** aunque la caché no esté llena. Son simples, pero menos listas.', focus: ['politica'], state: { politica: 'FIFO / TTL' } },
        { text: 'Trampa clásica: un **barrido** (recorrer una sola vez muchos datos) llena una caché LRU de cosas de **un solo uso** y echa a las populares. Algunas cachés tienen políticas «a prueba de barridos».', focus: ['cache'], state: { cache: 'contaminada' } },
        { text: 'Lo habitual es poder **elegir** la política (Redis, por ejemplo, ofrece varias) y **medir** la tasa de aciertos con tus datos reales antes de decidir.', focus: ['politica'] },
      ],
      predice: { q: 'Una tarea recorre una sola vez muchos datos nuevos. ¿Qué le pasa a una caché LRU pequeña?', options: ['Guarda lo más útil', 'Se llena de datos de un solo uso y expulsa a los populares', 'No cambia nada', 'Se apaga'], answer: 1, why: 'Cada dato nuevo es «el más reciente» y echa a los viejos, aunque los viejos fueran los que de verdad se repiten.' },
      prueba: ['Elige «Barrido» y mira los aciertos con LRU y con FIFO.', 'Con «Clásica», compara LRU y LFU con 3 huecos.', 'Sube los huecos de 3 a 5 con LRU: ¿cuánto sube la tasa de aciertos?'],
      breve: {
        que: 'La política de expulsión decide qué dato sale de la caché cuando no cabe uno nuevo.',
        porque: 'Una buena política mantiene altos los aciertos y baja la carga (y el costo) de la base de datos.',
        compromiso: 'Las políticas listas necesitan llevar la cuenta de cada acceso; las simples gastan menos pero aciertan menos.',
      },
      quiz: [
        { q: 'Tu caché guarda lo que más se usó alguna vez, aunque hace meses que nadie lo pide. ¿Qué política es?', options: ['FIFO', 'LRU', 'LFU', 'TTL'], answer: 2, why: 'LFU cuenta usos totales: un dato famoso del pasado puede quedarse mucho tiempo.' },
        { q: '¿Qué ventaja tiene un TTL?', options: ['Los datos caducan por tiempo y no se quedan viejos', 'Hace la caché más grande', 'Evita todos los fallos', 'Cifra los datos'], answer: 0, why: 'Caduca aunque la caché no esté llena: evita servir datos desactualizados.' },
      ],
      practice: {
        goal: 'Simular a mano una caché de 3 huecos con LRU y con FIFO sobre los mismos accesos.',
        script: `${start('expulsion')}
sim() {
  printf '%s\\n' A B C A D A E B A | awk -v cap=3 -v pol="$1" '
    function buscar(k,  i) { for (i = 1; i <= n; i++) if (c[i] == k) return i; return 0 }
    function mostrar(  i, s) { s = ""; for (i = 1; i <= n; i++) s = s c[i] " "; return s }
    { k = $1; i = buscar(k); sale = ""
      if (i) { h++; if (pol == "LRU") { for (j = i; j < n; j++) c[j] = c[j + 1]; c[n] = k } ; estado = "acierto" }
      else { f++; if (n == cap) { sale = c[1]; for (j = 1; j < n; j++) c[j] = c[j + 1]; n-- } c[++n] = k; estado = "fallo  " }
      printf "  %s: %s  [ %s]%s\\n", k, estado, mostrar(), (sale != "" ? "  sale " sale : "") }
    END { printf "  => aciertos %d, fallos %d\\n", h, f }'
}
echo "LRU (sale el menos reciente):"; sim LRU
echo "FIFO (sale el más antiguo):"; sim FIFO`,
        question: '¿Por qué LRU acierta una vez más que FIFO con estos accesos?',
        answer: 'La A se usa seguido: LRU la pasa al final cada vez que acierta y la conserva; FIFO solo mira cuándo entró y la expulsa aunque esté en plena actividad.',
      },
    },
  },
  {
    despuesDe: 'basedatos',
    leccion: {
      id: 'pool',
      title: 'Pool de conexiones',
      summary: 'No abrir una conexión nueva a la base de datos por cada petición.',
      nodes: [
        N('req', '👥', 'Peticiones', 45, 95, 'Llegan muchas a la vez.'),
        N('pool', '🏊', 'Pool', 160, 95, 'Un grupo fijo de conexiones ya abiertas, listas para prestarse.'),
        N('bd', '🗄️', 'Base de datos', 275, 95, 'Solo acepta unos cientos de conexiones.'),
        N('cola', '⏳', 'Cola de espera', 160, 160, 'Quien llega cuando todas están ocupadas.'),
      ],
      links: [L('req', 'pool', 'pide una'), L('pool', 'bd'), L('req', 'cola', 'si no hay', true)],
      steps: [
        { text: 'Abrir una conexión a la base de datos es **caro**: apretón de manos de TCP, TLS (si lo hay) y el inicio de sesión. Son decenas de milisegundos.', focus: ['bd'] },
        { text: 'Y la base de datos acepta **pocas conexiones a la vez**. Abrir una por cada petición es **lento** y, con picos, la **satura**.', focus: ['req', 'bd'], flow: [F('req', 'bd', 'conectar…', 'bad')], state: { bd: 'saturada' } },
        { text: 'Un **pool** abre un número **fijo** de conexiones **una vez** y las mantiene calientes.', focus: ['pool'], state: { pool: '3 abiertas' } },
        { text: 'Cada petición **toma prestada** una conexión, hace su consulta y la **devuelve**. No hay apretón de manos: es casi instantáneo.', flow: [F('req', 'pool', 'toma', 'ok'), F('pool', 'bd', 'consulta', 'info'), F('bd', 'req', 'datos', 'ok')], state: { pool: '2 libres' } },
        { text: 'Si **todas están ocupadas**, la petición espera en una **cola**. Si espera demasiado, falla por tiempo agotado.', flow: [F('req', 'cola', 'espera', 'bad')], focus: ['cola'], state: { pool: '0 libres' } },
        { text: 'Tamaño: **muy chico** y las peticiones hacen cola; **muy grande**, y con muchos servidores juntos (tamaño × servidores) sobrepasas el tope de la base de datos. Empieza pequeño y **mide**.', focus: ['pool', 'bd'] },
      ],
      breve: {
        que: 'Un pool mantiene abiertas unas pocas conexiones a la base de datos y las presta a cada petición.',
        porque: 'Quita el costo de conectar en cada consulta y protege a la base de datos de quedarse sin conexiones.',
        compromiso: 'Un pool chico hace cola; uno grande (multiplicado por los servidores) sobrecarga a la base de datos.',
      },
      quiz: [
        { q: '¿Qué ahorra un pool de conexiones?', options: ['El apretón de manos y el inicio de sesión de cada consulta', 'El espacio en disco', 'Los índices', 'La electricidad del servidor'], answer: 0, why: 'Las conexiones ya están abiertas: cada petición solo las pide prestadas.' },
        { q: 'Tienes 10 servidores y un pool de 50 en cada uno. La base de datos acepta 300. ¿Qué pasa?', options: ['Nada: 50 es menor que 300', 'Pueden pedirle 500 conexiones y se rechazan', 'Se reparten solas', 'Siempre hay suficiente'], answer: 1, why: '10 × 50 = 500 conexiones posibles contra un tope de 300: hay que dimensionar el pool pensando en todos los servidores juntos.' },
      ],
      practice: {
        goal: 'Ver el costo de conectar y cómo se ahorra al reutilizar una conexión.',
        script: `curl -s -o /dev/null -w 'conectar: %{time_connect}s  total: %{time_total}s\\n' https://example.com https://example.com`,
        question: 'Fíjate en `conectar` de la segunda línea. ¿Por qué es casi 0?',
        answer: 'Porque curl reutilizó la conexión ya abierta de la primera petición. Es la misma idea que un pool: pagar el apretón de manos una sola vez.',
      },
    },
  },
  {
    despuesDe: 'colas',
    leccion: {
      id: 'candados',
      title: 'Candados distribuidos y arriendos',
      summary: 'Que solo una máquina haga el trabajo, aunque otra se caiga o se duerma.',
      nodes: [
        N('a', '🧑‍💻', 'Trabajador A', 45, 40, 'Toma el candado primero.'),
        N('b', '🧑‍💻', 'Trabajador B', 45, 150, 'Lo toma después de que caduca el de A.'),
        N('servicio', '🔒', 'Servicio de candado', 160, 95, 'Reparte el candado con un arriendo y un número creciente.'),
        N('almacen', '🗄️', 'Almacén', 275, 95, 'Donde se escribe el resultado.'),
      ],
      links: [L('a', 'servicio', 'pide'), L('b', 'servicio', 'pide'), L('a', 'almacen', 'escribe', true), L('b', 'almacen', 'escribe')],
      steps: [
        { text: 'Varias máquinas pueden hacer el mismo trabajo, pero **solo una debe hacerlo a la vez**. Se usa un **candado** en un servicio compartido.', focus: ['servicio'] },
        { text: 'Si el que tiene el candado **se cae**, el candado no se suelta nunca. Por eso se **arrienda**: el candado **caduca** a los T segundos si no se renueva.', focus: ['servicio'], state: { servicio: 'arriendo 10 s' } },
        { text: 'A pide el candado y recibe el arriendo con el **número 33**.', flow: [F('a', 'servicio', 'pide', 'info'), F('servicio', 'a', 'token 33', 'ok')], state: { a: 'token 33' } },
        { text: 'A se **congela** (por ejemplo, una pausa larga del recolector de basura) más allá de los 10 s: su arriendo **caduca** sin que se entere.', focus: ['a'], state: { a: 'congelado', servicio: 'caducó' } },
        { text: 'B pide el candado y recibe el **token 34**. Escribe su resultado en el almacén.', flow: [F('b', 'servicio', 'pide', 'info'), F('servicio', 'b', 'token 34', 'ok'), F('b', 'almacen', '34: escribe', 'ok')], state: { b: 'token 34', almacen: 'último: 34' } },
        { text: 'A **despierta**, todavía cree que tiene el candado y escribe: ¡**pisa** lo de B y corrompe el dato!', flow: [F('a', 'almacen', '33: escribe', 'bad')], state: { a: 'sigue creyendo' } },
        { text: 'La defensa es el **token de cierre** (*fencing token*): el almacén recuerda el **número más alto** que vio y **rechaza** los menores. La escritura de A con el 33 se rechaza.', focus: ['almacen'], flow: [F('almacen', 'a', '33 < 34: no', 'bad')], state: { almacen: 'rechaza el 33' } },
      ],
      breve: {
        que: 'Un candado con arriendo que caduca, más un número creciente que el almacén usa para rechazar escrituras atrasadas.',
        porque: 'Evita que dos máquinas hagan a la vez el mismo trabajo o escriban el mismo dato, incluso si una se cae o se congela.',
        compromiso: 'Un arriendo corto caduca bajo un trabajador lento; uno largo deja parado el trabajo si el dueño se cae. Ninguno es seguro por sí solo.',
      },
      quiz: [
        { q: '¿Para qué sirve el arriendo (lease) de un candado?', options: ['Que el candado de un trabajador caído no bloquee a todos para siempre', 'Cifrar los datos', 'Acelerar las consultas', 'Contar usuarios'], answer: 0, why: 'Al caducar, otro puede tomarlo aunque el primero haya desaparecido.' },
        { q: '¿Quién rechaza la escritura atrasada con el token 33?', options: ['El trabajador que se durmió', 'El almacén, que recuerda el token más alto', 'Nadie', 'El balanceador'], answer: 1, why: 'Solo el almacén ve todas las escrituras; por eso es donde se comprueba el número.' },
      ],
      practice: {
        goal: 'Simular un almacén que rechaza escrituras con un token viejo.',
        script: `${start('candados')}
echo 0 > ultimo
guardar() { t=$1; v=$2; u=$(cat ultimo); if [ "$t" -ge "$u" ]; then echo "$t" > ultimo; echo "token $t: escrito ($v)"; else echo "token $t: RECHAZADO (ya vi el $u)"; fi; }
guardar 33 "trabajador A"
guardar 34 "trabajador B"
guardar 33 "A despierta tarde"`,
        question: 'La tercera escritura se rechaza. ¿Qué habría pasado sin el token?',
        answer: 'El almacén habría aceptado el 33 y habría pisado lo que escribió B con el 34: dos trabajadores creyendo que tenían el candado corrompen el dato.',
      },
    },
  },
];
