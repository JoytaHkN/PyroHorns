import type { Course } from '@/lib/aprender/tipos';
import { F, L, N, need, start } from './arma';

export const ARQUITECTURA: Course = {
  id: 'arquitectura',
  title: 'Arquitectura de sistemas',
  emoji: '📐',
  subtitle: 'Medir, estimar y decidir como en una entrevista de diseño',
  web: 'dts',
  subjects: ['cloud', 'taller', 'infra', 'titulo1', 'formul'],
  lessons: [
    {
      id: 'latencia',
      title: 'Latencia y rendimiento',
      summary: 'Cuánto tarda una petición y cuántas caben por segundo.',
      nodes: [
        N('tel', '📱', 'Teléfono', 40, 95),
        N('antena', '📶', 'Antena 4G/5G', 120, 95, 'El primer salto: entre 10 y 40 ms.'),
        N('cdn', '🏢', 'Servidor en Santiago', 200, 35, 'Cerca: pocos milisegundos de ida y vuelta.'),
        N('lejos', '🌎', 'Servidor en EE. UU.', 280, 155, 'Lejos: la luz por fibra tarda unos 120 ms en ir y volver.'),
      ],
      links: [L('tel', 'antena'), L('antena', 'cdn'), L('antena', 'lejos')],
      steps: [
        { text: '**Latencia**: cuánto tarda **una** petición en ir y volver. **Rendimiento** (throughput): cuántas se completan **por segundo**. Son cosas distintas.', focus: ['tel'] },
        { text: 'Algunas cifras para tener en la cabeza: leer de RAM ≈ 0,0001 ms; de un SSD ≈ 0,1 ms; ida y vuelta dentro de un centro de datos ≈ 0,5 ms.', focus: ['cdn'] },
        { text: 'Desde el teléfono, el primer salto por la antena ya cuesta **10 a 40 ms**.', flow: [F('tel', 'antena', '20 ms', 'info')] },
        { text: 'Un servidor en Santiago responde en pocos milisegundos más.', flow: [F('antena', 'cdn', '+5 ms', 'ok'), F('cdn', 'tel', 'total ≈ 25 ms', 'ok')] },
        { text: 'Uno en Estados Unidos suma **≈ 120 ms** por ida y vuelta, y ningún programa lo puede bajar: es la velocidad de la luz en la fibra. Por eso existen las **CDN**: copias cerca de ti.', flow: [F('antena', 'lejos', '+120 ms', 'bad'), F('lejos', 'tel', 'total ≈ 140 ms', 'bad')] },
        { text: 'Una página que necesita 4 idas y vueltas seguidas (DNS, TCP, TLS, HTTP) multiplica esa latencia. Menos viajes suele ganar a servidores más rápidos.' },
      ],
      quiz: [
        {
          q: 'Un servidor atiende 1 000 peticiones por segundo y cada una tarda 200 ms. ¿Qué es cada cifra?',
          options: ['Las dos son latencia', '1 000/s es rendimiento y 200 ms es latencia', '1 000/s es latencia y 200 ms es rendimiento', 'Las dos son rendimiento'],
          answer: 1,
          why: 'Rendimiento = cantidad por tiempo; latencia = tiempo de cada una.',
        },
      ],
      practice: {
        goal: 'Medir la latencia real de cada etapa de una conexión.',
        script: `${need('curl', 'ca-certificates')}
for sitio in https://example.com https://www.google.cl; do curl -o /dev/null -s -w "$sitio  conexión %{time_connect}s · total %{time_total}s\\n" $sitio; done`,
        question: '¿Por qué un sitio puede tardar mucho más que otro con una página igual de chica?',
        answer: 'Por la distancia al servidor (latencia de red), no por el tamaño: cada ida y vuelta suma.',
      },
    },
    {
      id: 'percentiles',
      title: 'Percentiles: el promedio miente',
      summary: 'p50, p95 y p99: mirar a los que peor lo pasan.',
      widget: 'percentiles',
      nodes: [
        N('rapidas', '🐇', '9 de 10: ≈ 11 ms', 60, 95),
        N('lenta', '🐢', '1 de 10: 300 ms', 260, 95),
        N('prom', '📏', 'Promedio', 160, 30, 'Mezcla todo en un número que no le pasa a nadie.'),
        N('p99', '🎯', 'p99', 160, 165, 'El tiempo bajo el cual cae el 99 % de las peticiones.'),
      ],
      links: [L('rapidas', 'prom', undefined, true), L('lenta', 'prom', undefined, true), L('lenta', 'p99')],
      steps: [
        { text: 'Mides 10 peticiones: nueve tardan unos 11 ms y una tarda **300 ms**.', focus: ['rapidas', 'lenta'] },
        { text: 'El **promedio** da **40 ms**. Pero ninguna tardó 40: o fue rápida o fue muy lenta. El promedio esconde a los que sufren.', focus: ['prom'], state: { prom: '40 ms' } },
        { text: 'El **p50** (mediana) es el tiempo que supera la mitad: **11 ms**. Es la experiencia típica.', focus: ['rapidas'], state: { rapidas: 'p50 = 11 ms' } },
        { text: 'El **p99** es el tiempo que supera el 99 %: **300 ms**. Habla de la **cola**: el 1 % peor.', focus: ['p99', 'lenta'], state: { p99: '300 ms' } },
        { text: 'Si una página hace 100 peticiones, casi todas las visitas se topan con al menos una del 1 % lento. Por eso se diseña mirando p95 y p99, no el promedio.', focus: ['p99'] },
      ],
      quiz: [
        {
          q: '¿Qué dice un p95 de 800 ms?',
          options: ['Que el promedio es 800 ms', 'Que el 95 % de las peticiones tarda 800 ms o menos', 'Que el 95 % tarda más de 800 ms', 'Que hubo 95 errores'],
          answer: 1,
          why: 'El percentil 95 es el valor bajo el cual cae el 95 % de las mediciones.',
        },
      ],
      practice: {
        goal: 'Calcular promedio y percentiles de una lista de tiempos.',
        script: `printf "10\\n12\\n11\\n13\\n9\\n10\\n12\\n11\\n300\\n14\\n" | sort -n > tiempos.txt
awk '{ s += $1; v[NR] = $1 } END { printf "promedio %.0f ms · p50 %d ms · p90 %d ms · p99 %d ms\\n", s/NR, v[int(NR*0.5)], v[int(NR*0.9)], v[NR] }' tiempos.txt`,
        question: 'Si arreglas solo la petición de 300 ms, ¿qué número cambia más?',
        answer: 'El promedio y el p99 bajan mucho; el p50 casi no se mueve.',
      },
    },
    {
      id: 'calculo',
      title: 'El cálculo a ojo',
      summary: 'Estimar consultas por segundo y almacenamiento antes de diseñar.',
      widget: 'capacity',
      nodes: [
        N('usuarios', '👥', '1 M de usuarios al día', 45, 95),
        N('qps', '📈', 'Consultas por segundo', 165, 35),
        N('disco', '💾', 'Almacenamiento', 165, 160),
        N('srv', '🖥️', 'Servidores', 280, 95),
      ],
      links: [L('usuarios', 'qps'), L('usuarios', 'disco'), L('qps', 'srv')],
      steps: [
        { text: 'Antes de dibujar cajas, se **estima**. Ejemplo: 1 millón de usuarios activos al día, 10 acciones cada uno.', focus: ['usuarios'] },
        { text: '10 millones de acciones ÷ 86 400 segundos del día ≈ **116 por segundo** en promedio.', flow: [F('usuarios', 'qps', '10 M / día', 'info')], state: { qps: '≈ 116 /s' } },
        { text: 'Pero el uso no es parejo: en la hora punta hay unas **3 veces** más. Se diseña para **≈ 350 por segundo**.', focus: ['qps'], state: { qps: 'punta ≈ 350 /s' } },
        { text: 'Si 1 de cada 10 acciones escribe 500 bytes: 1 millón de escrituras al día × 500 B = **500 MB al día**, unos **180 GB al año**.', flow: [F('usuarios', 'disco', 'escrituras', 'info')], state: { disco: '500 MB/día' } },
        { text: 'Si un servidor aguanta unas 1 000 consultas por segundo, bastan **2** (uno de reserva). Las cifras no tienen que ser exactas: sirven para no diseñar algo 100 veces más grande o más chico de lo necesario.', flow: [F('qps', 'srv', '350 /s', 'ok')], state: { srv: '2 alcanzan' } },
      ],
      quiz: [
        {
          q: 'Un día tiene unos…',
          options: ['8 640 segundos', '86 400 segundos', '864 000 segundos', '1 millón de segundos'],
          answer: 1,
          why: '24 × 60 × 60 = 86 400. Redondeado a 100 000, las cuentas a ojo salen fáciles.',
        },
      ],
      practice: {
        goal: 'Hacer el cálculo a ojo en la terminal.',
        script: `awk 'BEGIN {
  dau = 1000000; acciones = 10; punta = 3; escribe = 0.1; bytes = 500
  qps = dau * acciones / 86400
  printf "promedio %.0f/s · punta %.0f/s\\n", qps, qps * punta
  printf "almacenamiento %.0f MB/día · %.0f GB/año\\n", dau * acciones * escribe * bytes / 1e6, dau * acciones * escribe * bytes * 365 / 1e9
}'`,
        question: '¿Qué pasa con el almacenamiento si cada escritura guarda una foto de 2 MB en vez de 500 bytes?',
        answer: 'Se multiplica por 4 000: unos 2 TB al día. Las fotos van a un almacenamiento de objetos, no a la base de datos.',
      },
    },
    {
      id: 'monolito',
      title: 'Monolito o microservicios',
      summary: 'Una sola aplicación o muchas pequeñas.',
      nodes: [
        N('mono', '🧱', 'Monolito', 55, 95, 'Todo en un programa: un solo despliegue, llamadas internas instantáneas.'),
        N('gw', '🚪', 'Puerta de entrada', 165, 95, 'Recibe las peticiones y las manda al servicio que corresponde.'),
        N('m1', '🧩', 'Usuarios', 275, 30),
        N('m2', '🧩', 'Pagos', 275, 95),
        N('m3', '🧩', 'Correos', 275, 160),
      ],
      links: [L('gw', 'm1'), L('gw', 'm2'), L('gw', 'm3'), L('m2', 'm3', 'red', true)],
      steps: [
        { text: 'Un **monolito** es una sola aplicación con todo dentro. Fácil de crear, probar y desplegar. Así empiezan casi todos, y muchos siguen así con éxito.', focus: ['mono'], hide: ['gw', 'm1', 'm2', 'm3'] },
        { text: 'Cuando el equipo crece a decenas de personas, todos tocan el mismo código y un error en «correos» puede botar «pagos».', focus: ['mono'], hide: ['gw', 'm1', 'm2', 'm3'], state: { mono: 'un error lo bota todo' } },
        { text: '**Microservicios**: cada parte es un programa aparte, con su propia base de datos, y se comunican por la red.', hide: ['mono'], focus: ['m1', 'm2', 'm3'], flow: [F('gw', 'm2', 'pagar'), F('m2', 'm3', 'enviar recibo', 'info')] },
        { text: 'Ventajas: cada equipo despliega a su ritmo y cada servicio escala por separado. Si «correos» cae, «pagos» sigue.', hide: ['mono'], state: { m3: 'caído', m2: 'sigue ✓' } },
        { text: 'El costo: cada llamada interna ahora es una **petición de red** que puede fallar o tardar, y hay que monitorear muchas piezas. Regla práctica: empezar con un monolito ordenado y separar solo lo que lo necesite.', hide: ['mono'], flow: [F('m2', 'm3', 'tiempo agotado', 'bad')] },
      ],
      quiz: [
        {
          q: '¿Cuál es el principal costo de pasar a microservicios?',
          options: ['Que el código es más corto', 'Que las llamadas entre partes pasan por la red y el sistema es más difícil de operar', 'Que no se puede escalar', 'Que solo funciona en la nube'],
          answer: 1,
          why: 'Lo que antes era una llamada interna instantánea ahora puede fallar, tardar o duplicarse.',
        },
      ],
      practice: {
        goal: 'Levantar dos «servicios» locales y llamar uno desde el otro.',
        script: `${need('python3', 'curl')}
${start('servicios')}
mkdir -p pagos && echo '{"estado": "pagado"}' > pagos/index.json
python3 -m http.server 8801 --bind 127.0.0.1 --directory pagos >/dev/null 2>&1 &
pagos=$!
sleep 1
curl -s http://127.0.0.1:8801/index.json
kill $pagos; wait $pagos 2>/dev/null
curl -s --max-time 2 http://127.0.0.1:8801/index.json || echo "el servicio de pagos no responde"`,
        question: '¿Qué debería hacer el servicio que llama cuando el otro no responde?',
        answer: 'Tener un tiempo máximo de espera, reintentar con cuidado (idempotencia) y mostrar un error claro en vez de quedarse colgado.',
      },
    },
    {
      id: 'idempotencia',
      title: 'APIs e idempotencia',
      summary: 'Reintentar sin cobrar dos veces.',
      nodes: [
        N('app', '📱', 'App', 45, 95),
        N('api', '🏦', 'API de pagos', 275, 95),
        N('red', '⚡', 'Red inestable', 160, 165),
        N('reg', '📒', 'Claves ya vistas', 275, 25, 'La API recuerda cada clave de idempotencia y su resultado.'),
      ],
      links: [L('app', 'api'), L('app', 'red', undefined, true), L('red', 'api', undefined, true), L('api', 'reg')],
      steps: [
        { text: 'Pagas $10 000. La petición llega y el cobro se hace…', hide: ['reg'], flow: [F('app', 'api', 'POST /pagos', 'info')], state: { api: 'cobrado ✓' } },
        { text: '…pero la **respuesta se pierde** en el camino. La app no sabe si se cobró.', hide: ['reg'], flow: [F('api', 'red', 'OK', 'bad')], state: { app: '¿se pagó?' } },
        { text: 'Si **reintenta** a ciegas, cobra **dos veces**. Reintentar es necesario en redes inestables… pero peligroso.', hide: ['reg'], flow: [F('app', 'api', 'POST /pagos (otra vez)', 'bad')], state: { api: '¡cobrado 2 veces!' } },
        { text: 'Solución: cada pago lleva una **clave de idempotencia** única. La API la anota junto con el resultado.', flow: [F('app', 'api', 'clave 7c1…', 'info'), F('api', 'reg', 'anotar', 'ok')], state: { api: 'cobrado ✓', app: '' } },
        { text: 'Si llega un reintento con la misma clave, la API **no cobra de nuevo**: devuelve el resultado guardado. Hacerlo una o diez veces da lo mismo: eso es **idempotente**.', flow: [F('app', 'api', 'clave 7c1… (otra vez)'), F('reg', 'api', 'ya visto'), F('api', 'app', 'OK (el mismo)', 'ok')] },
        { text: 'En HTTP, GET, PUT y DELETE deben ser idempotentes por diseño; **POST no**, por eso los pagos necesitan la clave.' },
      ],
      quiz: [
        {
          q: '¿Qué hace una API idempotente al recibir dos veces la misma petición?',
          options: ['La ejecuta dos veces', 'Devuelve error siempre', 'La ejecuta una sola vez y repite el mismo resultado', 'Se cae'],
          answer: 2,
          why: 'El efecto es el mismo con una o con muchas repeticiones.',
        },
      ],
      practice: {
        goal: 'Una «API» en bash que recuerda claves y no cobra dos veces.',
        script: `${start('idempotencia')}
: > vistas.txt
pagar() { if grep -qx "$1" vistas.txt; then echo "clave $1: ya cobrado, devuelvo el mismo recibo"; else echo "$1" >> vistas.txt; echo "clave $1: cobro hecho"; fi; }
pagar abc123
pagar abc123
pagar xyz789`,
        question: '¿Qué pasaría si la app generara una clave nueva en cada reintento?',
        answer: 'La API vería cada reintento como un pago distinto y volvería a cobrar: la clave se crea una vez por pago y se reutiliza en sus reintentos.',
      },
    },
    {
      id: 'cap',
      title: 'CAP: consistencia o disponibilidad',
      summary: 'Qué hacer cuando la red se corta entre dos centros de datos.',
      nodes: [
        N('n1', '🗄️', 'Nodo Santiago', 60, 60),
        N('n2', '🗄️', 'Nodo Lima', 260, 60),
        N('corte', '✂️', 'Corte de red', 160, 60),
        N('c1', '🙂', 'Cliente 1', 60, 165),
        N('c2', '🙂', 'Cliente 2', 260, 165),
      ],
      links: [L('n1', 'n2', 'replicación'), L('c1', 'n1'), L('c2', 'n2')],
      steps: [
        { text: 'Tus datos están copiados en dos centros, Santiago y Lima, que se mantienen sincronizados.', hide: ['corte'], flow: [F('n1', 'n2', 'saldo = 100', 'info')], state: { n1: 'saldo 100', n2: 'saldo 100' } },
        { text: 'Se **corta la red** entre los dos (una **partición**). En sistemas distribuidos tarde o temprano pasa.', focus: ['corte'], flow: [F('n1', 'corte', 'cambios', 'bad')] },
        { text: 'El cliente 1 gasta 30 en Santiago. Ahora el cliente 2 consulta en Lima. ¿Qué responde Lima?', flow: [F('c1', 'n1', 'gastar 30'), F('c2', 'n2', '¿saldo?')], state: { n1: 'saldo 70' } },
        { text: 'Opción **consistencia** (C): Lima dice «no puedo asegurarte el dato, intenta después». Correcto, pero **no disponible**. Es lo que quiere un banco.', focus: ['n2'], flow: [F('n2', 'c2', 'error, reintenta', 'bad')] },
        { text: 'Opción **disponibilidad** (A): Lima responde «100», un dato **viejo**. Siempre responde, pero a veces mal. Sirve para un contador de «me gusta».', focus: ['n2'], flow: [F('n2', 'c2', 'saldo 100', 'info')] },
        { text: 'El **teorema CAP** dice que, durante una partición, hay que elegir entre C y A. Sin cortes, se pueden tener las dos.' },
      ],
      quiz: [
        {
          q: 'Para el stock de un producto con una sola unidad, durante un corte de red conviene…',
          options: ['Disponibilidad: vender en los dos lados', 'Consistencia: no vender si no se puede confirmar', 'Borrar el producto', 'Da lo mismo'],
          answer: 1,
          why: 'Vender la misma unidad dos veces es peor que pedir que reintenten.',
        },
      ],
      practice: {
        goal: 'Ver dos copias que divergen cuando se corta la sincronización.',
        script: `${start('cap')}
echo 100 > santiago.txt && cp santiago.txt lima.txt
echo 70 > santiago.txt
echo "Santiago: $(cat santiago.txt) · Lima: $(cat lima.txt)"
cp santiago.txt lima.txt
echo "después de sincronizar → Lima: $(cat lima.txt)"`,
        question: 'Si durante el corte alguien hubiera escrito 90 en Lima, ¿cuál valor es el correcto al volver la red?',
        answer: 'Ninguno por sí solo: es un conflicto. Hay que resolverlo con reglas (el último gana, sumar los cambios…) o evitarlo eligiendo consistencia.',
      },
    },
    {
      id: 'observabilidad',
      title: 'Logs, métricas y trazas',
      summary: 'Saber qué pasa dentro de un sistema que no puedes ver.',
      nodes: [
        N('app', '🖥️', 'Servicio', 160, 30),
        N('logs', '📜', 'Logs', 45, 120, 'Qué pasó, con detalle: un registro por evento.'),
        N('metricas', '📊', 'Métricas', 160, 120, 'Números en el tiempo: peticiones por segundo, errores, p99.'),
        N('trazas', '🧵', 'Trazas', 275, 120, 'El recorrido de una petición por todos los servicios, con lo que tardó cada uno.'),
        N('alerta', '🚨', 'Alerta', 160, 175),
      ],
      links: [L('app', 'logs'), L('app', 'metricas'), L('app', 'trazas'), L('metricas', 'alerta')],
      steps: [
        { text: 'En producción no puedes poner un punto de parada. Necesitas que el sistema **cuente** qué le pasa.', focus: ['app'] },
        { text: '**Logs**: un registro por evento, con hora y detalle. «12:01:07 pago 81 rechazado: tarjeta vencida». Sirven para investigar un caso.', flow: [F('app', 'logs', 'evento', 'info')] },
        { text: '**Métricas**: números en el tiempo. Peticiones por segundo, % de errores, p99. Baratas de guardar y perfectas para gráficos.', flow: [F('app', 'metricas', 'contadores', 'info')], state: { metricas: 'errores 0,2 %' } },
        { text: '**Trazas**: siguen **una** petición por todos los servicios. Muestran que de 900 ms, 700 se fueron esperando al servicio de correos.', flow: [F('app', 'trazas', 'recorrido', 'info')] },
        { text: 'Sobre las métricas se ponen **alertas**: «si los errores pasan el 2 % por 5 minutos, avisar». Las buenas alertas avisan de lo que sufre el usuario, no de cada detalle.', flow: [F('metricas', 'alerta', 'errores 3 %', 'bad')], state: { metricas: 'errores 3 %' } },
        { text: 'PyroHorns hace algo parecido en **Diagnóstico**: registra eventos y tiempos para encontrar qué demora o calienta el teléfono.' },
      ],
      quiz: [
        {
          q: 'Quieres saber por qué UNA petición tardó 3 segundos pasando por 5 servicios. ¿Qué usas?',
          options: ['Métricas', 'Una traza', 'Una alerta', 'El promedio'],
          answer: 1,
          why: 'La traza muestra el tramo de cada servicio en esa petición concreta.',
        },
      ],
      practice: {
        goal: 'Generar logs y sacar métricas de ellos.',
        script: `${start('observabilidad')}
for i in $(seq 1 20); do echo "$(date +%T) nivel=$([ $((RANDOM % 10)) -eq 0 ] && echo error || echo info) ms=$((RANDOM % 300))"; done > app.log
head -5 app.log
grep -c "nivel=error" app.log
awk -F'ms=' '{ s += $2 } END { printf "promedio %.0f ms en %d peticiones\\n", s/NR, NR }' app.log`,
        question: '¿Qué alerta pondrías con estos datos?',
        answer: 'Por ejemplo: avisar si más del 10 % de las líneas son «error» en los últimos 5 minutos, o si el p99 de «ms» pasa de un límite.',
      },
    },
    {
      id: 'acortador',
      title: 'Caso práctico: un acortador de enlaces',
      summary: 'Juntar todo en un diseño completo.',
      nodes: [
        N('user', '🙂', 'Usuario', 40, 95),
        N('api', '🚪', 'API', 135, 95),
        N('gen', '🎲', 'Generador de código', 135, 25, '7 caracteres de 62 posibles (a–z, A–Z, 0–9): 3,5 billones de códigos.'),
        N('bd', '🗄️', 'Base de datos', 260, 35, 'código → enlace largo. Pocas escrituras, muchísimas lecturas.'),
        N('cache', '⚡', 'Caché', 260, 155, 'Los enlaces más visitados, en RAM.'),
        N('redir', '↪️', 'Redirección', 135, 165),
      ],
      links: [L('user', 'api'), L('api', 'gen'), L('api', 'bd'), L('api', 'cache'), L('cache', 'bd', undefined, true), L('api', 'redir')],
      steps: [
        { text: 'Requisitos: acortar enlaces y redirigir rápido. Estimación: 1 millón de enlaces nuevos al día, pero **100 visitas por cada uno**: es un sistema de **lectura**.', focus: ['user', 'api'], hide: ['cache', 'redir'] },
        { text: 'Crear: la API genera un **código** de 7 caracteres (62⁷ ≈ 3,5 billones de combinaciones) y guarda código → enlace.', flow: [F('user', 'api', 'acortar'), F('api', 'gen', 'nuevo'), F('gen', 'api', 'aZ3k9Qx', 'info'), F('api', 'bd', 'guardar', 'ok')], hide: ['cache', 'redir'] },
        { text: 'Visitar: con 100 lecturas por escritura, una **caché** delante de la base es obligatoria. Los enlaces populares se sirven desde RAM.', flow: [F('user', 'api', '/aZ3k9Qx'), F('api', 'cache', '¿aZ3k9Qx?'), F('cache', 'api', 'enlace largo', 'ok')], hide: ['redir'] },
        { text: 'Si no está en caché, se busca en la base (con índice por código) y se guarda en la caché.', flow: [F('api', 'cache', '¿otro?'), F('cache', 'api', 'no está', 'bad'), F('api', 'bd', 'SELECT', 'info'), F('api', 'cache', 'guardar', 'info')], hide: ['redir'] },
        { text: 'Se responde con una **redirección**: 301 (permanente: el navegador la recuerda, menos carga) o 302 (temporal: cada visita pasa por ti y puedes contarla).', flow: [F('api', 'redir', '302'), F('redir', 'user', 've al enlace', 'ok')] },
        { text: 'Para crecer: varias copias de la API tras un balanceador, réplicas de lectura y una **cola** para contar visitas sin frenar la redirección. Todo lo que viste en estos dos cursos.' },
      ],
      quiz: [
        {
          q: '¿Por qué la caché es tan importante en un acortador?',
          options: ['Porque hay muchas más lecturas que escrituras', 'Porque los códigos son largos', 'Porque la base no tiene índices', 'Porque es más seguro'],
          answer: 0,
          why: 'Cada enlace se crea una vez y se visita cientos: casi todo el tráfico son lecturas repetidas.',
        },
      ],
      practice: {
        goal: 'Un acortador mínimo con SQLite.',
        script: `${need('sqlite3')}
${start('acortador')}
sqlite3 enlaces.db "CREATE TABLE IF NOT EXISTS e(codigo TEXT PRIMARY KEY, url TEXT);"
codigo=$(head -c 64 /dev/urandom | tr -dc 'a-zA-Z0-9' | head -c 7)
sqlite3 enlaces.db "INSERT INTO e VALUES('$codigo', 'https://example.com/un/enlace/muy/largo');"
echo "corto: /$codigo"
sqlite3 enlaces.db "SELECT url FROM e WHERE codigo = '$codigo';"`,
        question: '¿Qué pasa si por mala suerte se genera un código que ya existe?',
        answer: 'El INSERT falla por la clave primaria: se genera otro código y se reintenta. Con 3,5 billones de combinaciones casi nunca ocurre.',
      },
    },
  ],
};
