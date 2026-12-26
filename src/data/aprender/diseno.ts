import type { Course } from '@/lib/aprender/tipos';
import { F, L, N, need, start } from './arma';

export const DISENO: Course = {
  id: 'diseno',
  title: 'Diseñado para crecer',
  emoji: '🏗️',
  subtitle: 'Cómo un sistema aguanta de 10 a 10 millones de usuarios',
  web: 'dts-curso',
  subjects: ['cloud', 'admcloud', 'segbd', 'infra', 'segcloud'],
  lessons: [
    {
      id: 'escalar',
      title: 'Escalar: hacia arriba o hacia los lados',
      summary: 'Una máquina más grande o más máquinas.',
      nodes: [
        N('users', '👥', 'Usuarios', 45, 95),
        N('srv', '🖥️', 'Servidor', 160, 95),
        N('grande', '🗄️', 'Servidor enorme', 160, 25, 'Escalar vertical: más CPU y RAM en la misma máquina.'),
        N('s2', '🖥️', 'Servidor 2', 275, 45),
        N('s3', '🖥️', 'Servidor 3', 275, 145),
      ],
      links: [L('users', 'srv'), L('srv', 's2', undefined, true), L('srv', 's3', undefined, true)],
      steps: [
        { text: 'Empiezas con **un servidor**. Funciona… hasta que llegan muchos usuarios y se pone lento.', hide: ['grande', 's2', 's3'], flow: [F('users', 'srv', 'peticiones')], state: { srv: 'CPU 95 %' } },
        { text: '**Escalar vertical**: comprar una máquina más grande. Es lo más simple, pero tiene **techo** (no hay máquinas infinitas) y si esa cae, cae todo.', hide: ['s2', 's3'], focus: ['grande'] },
        { text: '**Escalar horizontal**: agregar **más máquinas** iguales y repartir el trabajo. Casi sin techo, y si una cae, las demás siguen.', hide: ['grande'], focus: ['s2', 's3'], flow: [F('users', 'srv', '1/3'), F('users', 's2', '1/3'), F('users', 's3', '1/3')] },
        { text: 'Para eso los servidores deben ser **sin estado**: si tu sesión vive en la memoria del servidor 1 y la próxima petición cae en el 2, te desconecta. La sesión va a una base o caché compartida.', hide: ['grande'], focus: ['srv', 's2'] },
        { text: 'Y alguien tiene que repartir las peticiones: el **balanceador de carga**, la siguiente lección.', hide: ['grande'] },
      ],
      quiz: [
        {
          q: '¿Qué necesita un servidor para poder escalar horizontal sin problemas?',
          options: ['Más RAM', 'No guardar estado propio: que cualquier copia pueda atender cualquier petición', 'Un disco más grande', 'Otra versión del sistema'],
          answer: 1,
          why: 'Si el estado está en un lugar compartido, da igual qué copia te atienda.',
        },
      ],
      practice: {
        goal: 'Ver cuántos núcleos tienes y repartir trabajo entre ellos.',
        script: `nproc
time (for i in 1 2 3 4; do sh -c 'i=0; while [ $i -lt 150000 ]; do i=$((i+1)); done'; done)
time (for i in 1 2 3 4; do sh -c 'i=0; while [ $i -lt 150000 ]; do i=$((i+1)); done' & done; wait)`,
        question: '¿Por qué la segunda versión termina antes?',
        answer: 'Reparte las 4 tareas entre varios núcleos a la vez: es escalar «hacia los lados» dentro del mismo equipo.',
      },
    },
    {
      id: 'balanceador',
      title: 'El balanceador de carga',
      summary: 'Repartir peticiones y sacar a los que fallan.',
      nodes: [
        N('users', '👥', 'Usuarios', 40, 95),
        N('lb', '⚖️', 'Balanceador', 140, 95, 'Recibe todo y lo reparte. Revisa cada pocos segundos que los servidores respondan.'),
        N('s1', '🖥️', 'Servidor 1', 265, 30),
        N('s2', '🖥️', 'Servidor 2', 265, 95),
        N('s3', '🖥️', 'Servidor 3', 265, 160),
      ],
      links: [L('users', 'lb'), L('lb', 's1'), L('lb', 's2'), L('lb', 's3')],
      steps: [
        { text: 'Los usuarios no conocen los servidores: se conectan al **balanceador**, que tiene una sola dirección.', focus: ['lb'], flow: [F('users', 'lb', 'petición')] },
        { text: '**Por turnos** (round robin): 1, 2, 3, 1, 2, 3… Simple y parejo si todas las peticiones pesan lo mismo.', flow: [F('lb', 's1', '1'), F('lb', 's2', '2'), F('lb', 's3', '3')] },
        { text: '**Menos conexiones**: al que esté más desocupado. Mejor cuando hay peticiones lentas y rápidas mezcladas.', state: { s1: '8 activas', s2: '2 activas', s3: '5 activas' }, flow: [F('lb', 's2', 'nueva', 'ok')] },
        { text: 'Cada pocos segundos revisa la **salud** de cada uno. El 2 no responde…', state: { s2: 'no responde' }, flow: [F('lb', 's2', '¿estás?', 'bad')] },
        { text: '…y lo **saca** de la lista hasta que se recupere. Los usuarios ni se enteran.', state: { s2: 'fuera' }, flow: [F('lb', 's1', 'petición', 'ok'), F('lb', 's3', 'petición', 'ok')] },
        { text: 'Pero el balanceador también puede caer: en producción se usan **dos** (uno de reserva) o el servicio de la nube, que ya es redundante.', focus: ['lb'] },
      ],
      quiz: [
        {
          q: '¿Qué hace el balanceador cuando un servidor deja de responder a la revisión de salud?',
          options: ['Se apaga', 'Deja de enviarle peticiones hasta que se recupere', 'Le manda el doble', 'Reinicia a los usuarios'],
          answer: 1,
          why: 'Así una falla no llega a los usuarios.',
        },
      ],
      practice: {
        goal: 'Simular un reparto por turnos en bash.',
        script: `servidores=(s1 s2 s3)
for peticion in $(seq 1 7); do echo "petición $peticion → \${servidores[$(( (peticion-1) % 3 ))]}"; done`,
        question: '¿Cómo cambiarías el bucle si s2 está caído?',
        answer: 'Sacándolo de la lista: `servidores=(s1 s3)` y repartiendo con `% 2`.',
      },
    },
    {
      id: 'cache',
      title: 'Caché: no pedir dos veces lo mismo',
      summary: 'Guardar a mano lo que se pide mucho.',
      widget: 'cache',
      nodes: [
        N('app', '🖥️', 'Servidor', 45, 95),
        N('cache', '⚡', 'Caché (RAM)', 160, 30, 'Rápida (menos de 1 ms) pero chica: guarda solo lo más pedido.'),
        N('bd', '🗄️', 'Base de datos', 275, 95, 'Tiene todo, pero cada consulta tarda decenas de milisegundos.'),
      ],
      links: [L('app', 'cache'), L('app', 'bd'), L('bd', 'cache', 'guardar', true)],
      steps: [
        { text: 'Mil personas abren el mismo perfil por minuto. Pedirlo mil veces a la base de datos es un desperdicio: siempre es lo mismo.', focus: ['bd'] },
        { text: 'Primero se mira la **caché**. La primera vez no está (**fallo**)…', flow: [F('app', 'cache', '¿perfil 42?'), F('cache', 'app', 'no está', 'bad')], state: { cache: 'fallo' } },
        { text: '…así que se pide a la base (lento) y se **guarda** en la caché.', flow: [F('app', 'bd', 'SELECT…'), F('bd', 'app', 'perfil 42', 'info'), F('app', 'cache', 'guardar', 'info')], state: { bd: '50 ms' } },
        { text: 'Las siguientes 999 veces está en caché (**acierto**): menos de 1 ms, y la base descansa.', flow: [F('app', 'cache', '¿perfil 42?'), F('cache', 'app', 'perfil 42', 'ok')], state: { cache: 'acierto · 1 ms' } },
        { text: 'Lo difícil es **invalidar**: si el usuario cambia su foto, la caché tiene la vieja. Se usa un tiempo de vida (TTL) o se borra la entrada al escribir.', focus: ['cache'], state: { cache: 'TTL 5 min' } },
      ],
      quiz: [
        {
          q: 'Con 90 % de aciertos, caché de 1 ms y base de 50 ms, ¿cuánto tarda en promedio una lectura?',
          options: ['1 ms', '6 ms', '45 ms', '51 ms'],
          answer: 1,
          why: 'Siempre 1 ms de caché + el 10 % de las veces 50 ms de base = 1 + 5 = 6 ms.',
        },
      ],
      practice: {
        goal: 'Ponerle una caché a una «consulta» lenta.',
        script: `lento() { sleep 1; echo "datos de $1"; }
declare -A cache
consultar() { if [ -n "\${cache[$1]}" ]; then echo "acierto: \${cache[$1]}"; else r=$(lento "$1"); cache[$1]=$r; echo "fallo: $r"; fi; }
time consultar perfil42
time consultar perfil42
time consultar perfil7`,
        question: '¿Cuánto tardó cada consulta y por qué?',
        answer: 'La primera y la tercera, cerca de 1 s (fallo: fueron a «la base»); la segunda, casi nada (acierto: ya estaba en la caché).',
      },
    },
    {
      id: 'basedatos',
      title: 'Bases de datos: índices y réplicas',
      summary: 'Encontrar rápido y leer desde varias copias.',
      nodes: [
        N('app', '🖥️', 'Servidor', 45, 95),
        N('primaria', '✍️', 'Primaria', 160, 95, 'Recibe todas las escrituras.'),
        N('r1', '📖', 'Réplica 1', 275, 35, 'Copia de solo lectura, que se actualiza sola.'),
        N('r2', '📖', 'Réplica 2', 275, 155),
        N('indice', '📑', 'Índice', 160, 25, 'Como el índice de un libro: dice dónde está cada valor sin leer todo.'),
      ],
      links: [L('app', 'primaria'), L('primaria', 'r1', 'copia'), L('primaria', 'r2', 'copia'), L('app', 'r1', undefined, true), L('indice', 'primaria', undefined, true)],
      steps: [
        { text: 'Buscar un correo en una tabla de un millón de usuarios **sin índice** = leer las filas una por una.', focus: ['primaria'], hide: ['indice', 'r1', 'r2'], state: { primaria: '1 000 000 filas' } },
        { text: 'Con un **índice** (un árbol ordenado) llega en unos 20 saltos. Cuesta algo de espacio y hace un poco más lentas las escrituras.', focus: ['indice'], hide: ['r1', 'r2'], state: { primaria: '≈ 20 pasos' } },
        { text: 'Cuando hay muchas lecturas, se agregan **réplicas**: copias que reciben cada cambio de la primaria.', hide: ['indice'], flow: [F('app', 'primaria', 'INSERT', 'info'), F('primaria', 'r1', 'cambio'), F('primaria', 'r2', 'cambio')] },
        { text: 'Las escrituras van a la primaria; las lecturas se reparten entre las réplicas.', hide: ['indice'], flow: [F('app', 'r1', 'SELECT', 'ok'), F('app', 'r2', 'SELECT', 'ok')] },
        { text: 'Ojo con el **retraso de replicación**: si escribes y lees al instante desde una réplica, puede que aún no tenga tu cambio. Lo que acabas de escribir se lee desde la primaria.', hide: ['indice'], focus: ['r1'], state: { r1: '200 ms atrás' } },
      ],
      quiz: [
        {
          q: '¿Qué cuesta agregar un índice?',
          options: ['Nada', 'Espacio extra y escrituras algo más lentas', 'Que las lecturas sean más lentas', 'Perder datos'],
          answer: 1,
          why: 'Cada escritura también debe actualizar el índice.',
        },
      ],
      practice: {
        goal: 'Medir una búsqueda con y sin índice en SQLite.',
        script: `${need('sqlite3')}
${start('indices')}
rm -f prueba.db
sqlite3 prueba.db "CREATE TABLE u(id INTEGER PRIMARY KEY, correo TEXT); WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 300000) INSERT INTO u(correo) SELECT 'user' || i || '@ejemplo.cl' FROM n;"
sqlite3 prueba.db ".timer on" "EXPLAIN QUERY PLAN SELECT * FROM u WHERE correo = 'user299999@ejemplo.cl';" "SELECT * FROM u WHERE correo = 'user299999@ejemplo.cl';"
sqlite3 prueba.db "CREATE INDEX i_correo ON u(correo);"
sqlite3 prueba.db ".timer on" "EXPLAIN QUERY PLAN SELECT * FROM u WHERE correo = 'user299999@ejemplo.cl';" "SELECT * FROM u WHERE correo = 'user299999@ejemplo.cl';"`,
        question: '¿Qué cambia en el plan de consulta después de crear el índice?',
        answer: 'Pasa de «SCAN u» (leer toda la tabla) a «SEARCH u USING … INDEX i_correo», y el tiempo baja mucho.',
      },
    },
    {
      id: 'reparto',
      title: 'Repartir datos: hash consistente',
      summary: 'Partir los datos entre servidores sin moverlo todo al crecer.',
      widget: 'ring',
      nodes: [
        N('a', '🅰️', 'Servidor A', 160, 25),
        N('b', '🅱️', 'Servidor B', 250, 95),
        N('c', '©️', 'Servidor C', 160, 165),
        N('d', '🆕', 'Servidor D', 70, 95, 'Se agrega a mitad de camino.'),
        N('clave', '🔑', 'usuario:42', 60, 30),
      ],
      links: [L('a', 'b', undefined, true), L('b', 'c', undefined, true), L('c', 'd', undefined, true), L('d', 'a', undefined, true)],
      steps: [
        { text: 'Cuando los datos no caben en una base, se **parten** (sharding): cada servidor guarda una parte. ¿Cómo saber dónde está cada clave?', hide: ['d'] },
        { text: 'Lo obvio: `hash(clave) % 3` → servidor 0, 1 o 2. Funciona… hasta que agregas un cuarto servidor: con `% 4` casi **todas** las claves cambian de lugar.', hide: ['d'], flow: [F('clave', 'a', '% 3 → A')] },
        { text: '**Hash consistente**: servidores y claves se ubican en un **anillo** de 0 a 359 grados según su hash. Cada clave va al primer servidor que encuentra avanzando por el anillo.', hide: ['d'], flow: [F('clave', 'b', 'avanza → B', 'ok')], state: { clave: '128°' } },
        { text: 'Llega el servidor **D**. Solo se mueven las claves del tramo entre el servidor anterior y D: más o menos **1 de cada 4**. El resto ni se entera.', focus: ['d'], flow: [F('c', 'd', 'parte del tramo', 'info')], state: { d: 'recibe ≈ 25 %' } },
        { text: 'En la práctica cada servidor aparece en el anillo **muchas veces** (nodos virtuales), para que el reparto quede parejo. Así lo hacen Cassandra, DynamoDB o los balanceadores de caché.' },
      ],
      quiz: [
        {
          q: 'Con hash consistente, al agregar un servidor…',
          options: ['Se mueven todas las claves', 'Solo se mueven las claves del tramo que el nuevo servidor toma', 'No se mueve ninguna', 'Hay que apagar el sistema'],
          answer: 1,
          why: 'Esa es la gracia: el resto del anillo no cambia.',
        },
      ],
      practice: {
        goal: 'Comparar cuántas claves se mueven con `% N` al pasar de 3 a 4 servidores.',
        script: `movidas=0
for k in $(seq 1 1000); do h=$(echo -n "clave$k" | cksum | cut -d' ' -f1); [ $((h % 3)) -ne $((h % 4)) ] && movidas=$((movidas+1)); done
echo "con % N se movieron $movidas de 1000"`,
        question: '¿Cuántas se moverían con hash consistente, más o menos?',
        answer: 'Cerca de 250 (la parte que le toca al nuevo servidor), en vez de unas 750.',
      },
    },
    {
      id: 'colas',
      title: 'Colas de mensajes',
      summary: 'Dejar el trabajo pesado para después, sin perderlo.',
      nodes: [
        N('web', '🖥️', 'Servidor web', 45, 95),
        N('cola', '📬', 'Cola', 160, 95, 'Guarda los mensajes en orden hasta que alguien los procese.'),
        N('w1', '👷', 'Trabajador 1', 275, 35),
        N('w2', '👷', 'Trabajador 2', 275, 155),
      ],
      links: [L('web', 'cola'), L('cola', 'w1'), L('cola', 'w2')],
      steps: [
        { text: 'Subes un video. Convertirlo tarda 2 minutos: si el servidor web lo hace en el momento, te deja esperando y se satura.', focus: ['web'] },
        { text: 'Mejor: el servidor deja un **mensaje** en una **cola** («convertir video 81») y te responde al tiro: «lo estamos procesando».', flow: [F('web', 'cola', 'video 81', 'info')], state: { cola: '1 pendiente' } },
        { text: 'Los **trabajadores** toman mensajes de la cola a su ritmo. Si llegan mil de golpe, la cola los guarda: el sistema no se cae, solo se demora.', flow: [F('cola', 'w1', 'video 81', 'ok'), F('cola', 'w2', 'video 82', 'ok')], state: { cola: '998 pendientes' } },
        { text: 'Si un trabajador falla a la mitad, el mensaje **vuelve a la cola** y lo toma otro. Nada se pierde.', flow: [F('w1', 'cola', 'falló', 'bad'), F('cola', 'w2', 'video 81', 'ok')] },
        { text: 'Consecuencia: un mensaje puede procesarse **más de una vez**. El trabajo debe ser **idempotente**: hacerlo dos veces deja lo mismo que una (lo verás en Arquitectura).', focus: ['w2'] },
      ],
      quiz: [
        {
          q: '¿Qué gana el sistema con una cola cuando llega un pico de trabajo?',
          options: ['Hace el trabajo más rápido', 'Lo absorbe: guarda lo pendiente y los trabajadores avanzan a su ritmo', 'Borra lo que sobra', 'Nada'],
          answer: 1,
          why: 'La cola separa recibir de procesar.',
        },
      ],
      practice: {
        goal: 'Una cola con un archivo FIFO: un productor y un trabajador.',
        script: `${start('cola')}
rm -f cola && mkfifo cola
( while read tarea; do echo "trabajador: procesando $tarea"; sleep 1; done < cola ) &
for i in 1 2 3; do echo "video-$i"; done > cola
wait`,
        question: '¿Qué pasa si el productor escribe más rápido que el trabajador?',
        answer: 'Los mensajes esperan en la cola (aquí el FIFO tiene un búfer chico y frena al productor; una cola real los guarda en disco).',
      },
    },
    {
      id: 'limites',
      title: 'Límites de uso',
      summary: 'La cubeta de fichas: ráfagas sí, abusos no.',
      widget: 'bucket',
      nodes: [
        N('cli', '📱', 'Cliente', 45, 95),
        N('cubeta', '🪣', 'Cubeta · 5 fichas', 160, 95, 'Cada petición gasta una ficha. Se rellena sola: 1 ficha por segundo.'),
        N('api', '🖥️', 'API', 275, 95),
      ],
      links: [L('cli', 'cubeta'), L('cubeta', 'api')],
      steps: [
        { text: 'Una API pública debe protegerse de quien la llama mil veces por segundo, sea por error o por ataque.', focus: ['api'] },
        { text: '**Cubeta de fichas**: cada cliente tiene una cubeta con 5 fichas. Cada petición gasta una.', state: { cubeta: '5 fichas' }, flow: [F('cli', 'cubeta', 'petición'), F('cubeta', 'api', 'pasa', 'ok')] },
        { text: 'Una **ráfaga** de 5 peticiones pasa entera: la cubeta queda vacía.', state: { cubeta: '0 fichas' }, flow: [F('cli', 'cubeta', '2'), F('cli', 'cubeta', '3'), F('cli', 'cubeta', '4'), F('cli', 'cubeta', '5')] },
        { text: 'La sexta se **rechaza** con un código **429** («demasiadas peticiones») y la indicación de cuándo reintentar.', state: { cubeta: '0 fichas' }, flow: [F('cli', 'cubeta', '6'), F('cubeta', 'cli', '429', 'bad')] },
        { text: 'La cubeta se rellena sola, **1 ficha por segundo**. Quien llama a ritmo normal nunca nota el límite.', state: { cubeta: '1 ficha' }, flow: [F('cli', 'cubeta', '7'), F('cubeta', 'api', 'pasa', 'ok')] },
      ],
      quiz: [
        {
          q: '¿Qué código HTTP indica que superaste el límite?',
          options: ['200', '404', '429', '500'],
          answer: 2,
          why: '429 Too Many Requests: el cliente debe esperar antes de reintentar.',
        },
      ],
      practice: {
        goal: 'Una cubeta de fichas en bash.',
        script: `fichas=3
for t in 0 0 0 0 1 2; do
  [ "$t" -gt 0 ] && fichas=$((fichas + t > 3 ? 3 : fichas + t))
  if [ $fichas -gt 0 ]; then fichas=$((fichas-1)); echo "+$t s: pasa (quedan $fichas)"; else echo "+$t s: 429"; fi
done`,
        question: '¿Por qué la cuarta petición falla y la quinta pasa?',
        answer: 'Las tres primeras gastaron las fichas; un segundo después entró una ficha nueva.',
      },
    },
    {
      id: 'despliegue',
      title: 'Desplegar sin miedo',
      summary: 'Integración y entrega continuas, de a poco y con vuelta atrás.',
      nodes: [
        N('dev', '👩‍💻', 'Cambio', 40, 35),
        N('git', '🌿', 'Git', 140, 35, 'Cada cambio queda registrado y se puede deshacer.'),
        N('ci', '🤖', 'Pruebas automáticas', 255, 35, 'Compila y corre las pruebas en cada envío.'),
        N('art', '📦', 'Artefacto', 255, 155, 'Un APK, una imagen de contenedor: lo que se instala.'),
        N('canario', '🐤', 'Canario 5 %', 140, 155, 'Primero lo recibe una parte pequeña de los usuarios.'),
        N('prod', '🚀', 'Todos', 40, 155),
      ],
      links: [L('dev', 'git'), L('git', 'ci'), L('ci', 'art'), L('art', 'canario'), L('canario', 'prod')],
      steps: [
        { text: 'Escribes un cambio y lo subes a **Git**.', flow: [F('dev', 'git', 'push')] },
        { text: 'La **integración continua** compila y corre las pruebas solas. Si algo falla, el cambio no avanza. (Así se compila el APK de PyroHorns: en GitHub Actions, en cada envío.)', focus: ['ci'], flow: [F('git', 'ci', 'compilar + probar', 'info')], state: { ci: '193 pruebas ✓' } },
        { text: 'Sale un **artefacto** (APK, imagen) idéntico al que se probó.', flow: [F('ci', 'art', 'build', 'ok')] },
        { text: 'Se entrega primero a un **canario**: el 5 % de los usuarios. Se miran los errores y la latencia.', flow: [F('art', 'canario', '5 %', 'info')], state: { canario: 'errores 0,1 %' } },
        { text: 'Si todo va bien, se amplía a todos. Si algo empeora, **vuelta atrás** a la versión anterior en minutos.', flow: [F('canario', 'prod', '100 %', 'ok')] },
      ],
      quiz: [
        {
          q: '¿Para qué sirve un despliegue canario?',
          options: ['Para que sea más rápido', 'Para que un error afecte a pocos usuarios y se detecte antes de llegar a todos', 'Para no tener pruebas', 'Para ahorrar servidores'],
          answer: 1,
          why: 'Se limita el daño de un error y se puede volver atrás a tiempo.',
        },
      ],
      practice: {
        goal: 'Un mini «CI» local: solo se publica si la prueba pasa.',
        script: `${start('ci')}
printf 'suma() { echo $(($1 + $2)); }\\n' > app.sh
printf '. ./app.sh\\n[ "$(suma 2 3)" = 5 ] && echo "prueba OK" || { echo "prueba FALLÓ"; exit 1; }\\n' > prueba.sh
sh prueba.sh && cp app.sh publicado.sh && echo "publicado ✓"`,
        question: 'Cambia `$1 + $2` por `$1 - $2` en app.sh y repite. ¿Qué pasa?',
        answer: 'La prueba falla y `publicado.sh` no se actualiza: el error no llega a «producción».',
      },
    },
  ],
};
