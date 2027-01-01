/**
 * P095: seis lecciones nuevas de «El sistema operativo por dentro», de los temas que el estudio de OS Visualized mostró que faltaban
 * (concurrencia, memoria, archivos, virtualización y «todo junto»). Textos, diagramas y prácticas propios; cada práctica se probó.
 */
import type { VLesson } from '@/lib/aprender/tipos';
import { F, L, N, start } from './arma';

export const SO_NUEVAS: { despuesDe: string; leccion: VLesson }[] = [
  {
    despuesDe: 'hilos',
    leccion: {
      id: 'mutex',
      title: 'Candados: exclusión mutua y semáforos',
      summary: 'Cómo evitar que dos hilos pisen el mismo dato.',
      nodes: [
        N('a', '🧵', 'Hilo A', 45, 40, 'Quiere cambiar el dato compartido.'),
        N('b', '🧵', 'Hilo B', 45, 150, 'También quiere cambiarlo, a la vez.'),
        N('candado', '🔒', 'Candado', 160, 95, 'Un mutex: solo un hilo a la vez puede tenerlo.'),
        N('dato', '📦', 'Dato compartido', 270, 95, 'El contador, la lista o el archivo que los dos tocan.'),
      ],
      links: [L('a', 'candado', 'pide'), L('b', 'candado', 'pide'), L('candado', 'dato', 'protege')],
      steps: [
        { text: 'Dos hilos quieren cambiar el **mismo dato** a la vez. Sin coordinación sus pasos se **entremezclan** y uno pisa el resultado del otro: una **condición de carrera**.', focus: ['a', 'b', 'dato'] },
        { text: 'La solución es la **exclusión mutua**: el trozo de código que toca el dato (la **sección crítica**) solo lo puede ejecutar **un hilo a la vez**.', focus: ['candado'] },
        { text: 'El hilo A pide el **candado** (`lock()`). Está libre, así que lo **toma** y entra a la sección crítica.', flow: [F('a', 'candado', 'lock()', 'ok')], state: { candado: 'de A' }, focus: ['a'] },
        { text: 'El hilo B pide el mismo candado: está ocupado, así que **se bloquea** y espera. Mientras espera **no gasta CPU**.', flow: [F('b', 'candado', 'espera', 'bad')], state: { b: 'dormido' }, focus: ['b'] },
        { text: 'A termina y **suelta** el candado (`unlock()`). El sistema **despierta** a B, que ahora sí entra.', flow: [F('a', 'candado', 'unlock()', 'ok'), F('candado', 'b', 'despierta', 'info')], state: { candado: 'de B', b: 'entra' } },
        { text: 'Un **semáforo** es lo mismo con un **contador**: deja pasar hasta N hilos a la vez (por ejemplo, 3 conexiones simultáneas). Un mutex es un semáforo de 1.', focus: ['candado'], state: { candado: 'cuenta: 3' } },
      ],
      breve: {
        que: 'Un candado deja que solo un hilo a la vez ejecute la sección crítica.',
        porque: 'Sin él, dos hilos pisan el mismo dato y el resultado cambia de una ejecución a otra, sin dar error.',
        compromiso: 'Los hilos esperan (menos velocidad) y, con varios candados, aparece el interbloqueo.',
      },
      quiz: [
        { q: 'El hilo B pide un candado que ya tiene A. ¿Qué hace?', options: ['Lo rompe y entra', 'Se bloquea y espera a que A lo suelte', 'Copia el dato y sigue', 'Termina con error siempre'], answer: 1, why: 'Queda dormido en la cola del candado; no gasta CPU y el sistema lo despierta cuando A lo suelta.' },
        { q: '¿En qué se diferencian un mutex y un semáforo?', options: ['En nada', 'El mutex deja pasar a uno; el semáforo, a hasta N', 'El semáforo solo sirve en discos', 'El mutex siempre es más lento'], answer: 1, why: 'El semáforo lleva un contador de permisos; el mutex es el caso de un solo permiso.' },
      ],
      practice: {
        goal: 'Probar un candado real entre dos procesos con `flock`.',
        script: `${start('mutex')}
rm -f candado.lock
( flock -n 9 || exit 1; echo "A: tengo el candado"; sleep 4 ) 9>candado.lock &
sleep 1
( flock -n 9 && echo "B: lo conseguí" || echo "B: ocupado, no entro" ) 9>candado.lock
wait
( flock -n 9 && echo "B (después): ahora sí lo conseguí" ) 9>candado.lock`,
        question: '¿Por qué B no entró la primera vez y sí la segunda?',
        answer: 'Porque A tenía el candado mientras dormía; al terminar A lo soltó y B pudo tomarlo. `-n` significa «no esperar»: sin él, B se habría quedado dormido hasta su turno.',
      },
    },
  },
  {
    despuesDe: 'mutex',
    leccion: {
      id: 'interbloqueo',
      title: 'Interbloqueo: cuando todos esperan',
      summary: 'Dos procesos, dos llaves y ninguno avanza.',
      nodes: [
        N('p1', '🧑‍💻', 'Proceso 1', 50, 95, 'Necesita las llaves A y B.'),
        N('p2', '🧑‍💻', 'Proceso 2', 270, 95, 'También necesita las dos.'),
        N('ra', '🔑', 'Llave A', 160, 35, 'Solo puede tenerla uno.'),
        N('rb', '🗝️', 'Llave B', 160, 155, 'Solo puede tenerla uno.'),
      ],
      links: [L('p1', 'ra'), L('p2', 'rb'), L('p1', 'rb', 'quiere', true), L('p2', 'ra', 'quiere', true)],
      steps: [
        { text: 'Dos procesos necesitan **dos recursos** cada uno (llaves, candados, archivos). Cada recurso solo puede tenerlo uno a la vez.', focus: ['p1', 'p2'] },
        { text: 'El proceso 1 toma la **llave A**.', flow: [F('p1', 'ra', 'tiene', 'ok')], focus: ['ra'], state: { ra: 'de P1' } },
        { text: 'El proceso 2 toma la **llave B**. Hasta aquí, todo normal.', flow: [F('p2', 'rb', 'tiene', 'ok')], focus: ['rb'], state: { rb: 'de P2' } },
        { text: 'Ahora el 1 pide la **B** y el 2 pide la **A**. Los dos se quedan **esperando** lo que tiene el otro.', flow: [F('p1', 'rb', 'quiere', 'bad'), F('p2', 'ra', 'quiere', 'bad')], state: { p1: 'espera B', p2: 'espera A' } },
        { text: 'Es un **interbloqueo** (*deadlock*): una **espera circular** que nadie rompe. El programa se queda congelado y no da ningún error.', focus: ['p1', 'p2', 'ra', 'rb'] },
        { text: 'Necesita cuatro condiciones a la vez: **exclusión mutua**, **retener y esperar**, **sin desalojo** y **espera circular**. Quita una y no ocurre.', focus: ['ra', 'rb'] },
        { text: 'La receta práctica: **tomar siempre los candados en el mismo orden** (A y luego B, todos) o usar **tiempos de espera** para soltar y reintentar.', focus: ['p1', 'p2'], state: { p1: 'A → B', p2: 'A → B' } },
      ],
      breve: {
        que: 'Dos o más procesos esperan cada uno algo que tiene otro, y ninguno puede avanzar.',
        porque: 'Un programa o un servidor se congela sin dar error, y cuesta encontrar la causa.',
        compromiso: 'Evitarlo exige reglas (orden de candados, tiempos de espera); detectarlo y matar a uno pierde trabajo.',
      },
      quiz: [
        { q: 'Para evitar este interbloqueo sin cambiar nada más, basta con…', options: ['Tomar siempre los candados en el mismo orden', 'Usar más RAM', 'Reiniciar cada hora', 'Quitar los comentarios del código'], answer: 0, why: 'Si todos piden primero A y luego B, nadie puede quedarse con B esperando A: se rompe la espera circular.' },
        { q: '¿Cuál NO es una de las cuatro condiciones del interbloqueo?', options: ['Exclusión mutua', 'Retener y esperar', 'Espera circular', 'Prioridad alta'], answer: 3, why: 'Las cuatro son: exclusión mutua, retener y esperar, no poder quitarle el recurso y espera circular.' },
      ],
      practice: {
        goal: 'Provocar un interbloqueo con dos candados en orden contrario y ver cómo los tiempos de espera lo rompen.',
        script: `${start('interbloqueo')}
rm -f llaveA llaveB
( exec 3>llaveA; flock 3; echo "P1 tiene A"; sleep 1; exec 4>llaveB; flock -w 3 4 && echo "P1 terminó" || echo "P1: no pudo tomar B (espera circular)" ) &
( exec 3>llaveB; flock 3; echo "P2 tiene B"; sleep 1; exec 4>llaveA; flock -w 3 4 && echo "P2 terminó" || echo "P2: no pudo tomar A (espera circular)" ) &
wait`,
        question: 'Cambia el script para que los dos tomen primero `llaveA` y luego `llaveB`. ¿Qué pasa?',
        answer: 'Los dos terminan: el que llega segundo espera a que el primero suelte A y nunca hay espera circular. Sin `-w 3`, el script original se quedaría colgado para siempre.',
      },
    },
  },
  {
    despuesDe: 'memoria',
    leccion: {
      id: 'reemplazo',
      title: 'Reemplazo de páginas: quién sale de la RAM',
      summary: 'Cuando la memoria se llena hay que elegir una víctima.',
      nodes: [
        N('prog', '📱', 'Programa', 45, 95, 'Pide páginas de memoria mientras corre.'),
        N('ram', '🧮', 'RAM', 160, 40, 'Tiene pocos marcos; cuando se llenan, alguien debe salir.'),
        N('disco', '💾', 'Disco', 160, 155, 'Guarda las páginas que no caben en la RAM.'),
        N('politica', '🧠', 'Política', 275, 95, 'La regla que elige a la víctima.'),
      ],
      links: [L('prog', 'ram', 'pide'), L('ram', 'disco', 'sale la víctima', true), L('disco', 'ram', 'entra la nueva'), L('politica', 'ram', 'elige')],
      widget: 'replacement',
      steps: [
        { text: 'La RAM tiene **pocos marcos** y el programa usa más páginas de las que caben. Cuando pide una que no está en la RAM ocurre un **fallo de página**.', focus: ['prog', 'ram'], flow: [F('prog', 'ram', 'página 5', 'bad')] },
        { text: 'Si queda un marco libre, la página se trae del disco y listo. El problema es cuando **la RAM está llena**.', focus: ['ram', 'disco'], flow: [F('disco', 'ram', 'página 5', 'info')], state: { ram: '3 de 3' } },
        { text: 'Entonces el sistema elige una **víctima**, la manda al disco y pone la nueva en su lugar. Quién es la víctima lo decide la **política**.', focus: ['politica'], flow: [F('politica', 'ram', 'elige', 'info'), F('ram', 'disco', 'sale', 'bad')] },
        { text: '**FIFO**: sale la más **antigua**. Es simple, pero puede sacar justo la que más se usa.', focus: ['politica'], state: { politica: 'FIFO' } },
        { text: '**LRU**: sale la **menos usada recientemente**. Apuesta a que lo que se usó hace poco se volverá a usar (**localidad**). Suele ser la mejor de las reales.', focus: ['politica'], state: { politica: 'LRU' } },
        { text: 'El **óptimo** saca la que tardará más en volver a usarse. Es imposible en la práctica (habría que conocer el futuro) y sirve de **vara** para medir a las demás.', focus: ['politica'], state: { politica: 'Óptimo' } },
        { text: 'Curiosidad: con FIFO, darle **más memoria puede causar más fallos** (la **anomalía de Belady**). Con LRU y el óptimo eso nunca pasa.', focus: ['ram'] },
      ],
      predice: { q: 'Con FIFO y la secuencia de Belady, ¿qué pasa si pasas de 3 a 4 marcos de memoria?', options: ['Siempre hay menos fallos', 'Puede haber más fallos', 'Queda exactamente igual', 'El programa se cuelga'], answer: 1, why: 'Con 3 marcos hay 9 fallos y con 4 hay 10: la anomalía de Belady. Compruébalo abajo.' },
      prueba: ['Elige «Belady» y FIFO: compara 3 y 4 huecos.', 'Cambia a LRU con los mismos huecos: ¿desaparece la anomalía?', 'Con «Barrido» y cualquier política, ¿cuántos aciertos hay? ¿Por qué?'],
      breve: {
        que: 'Cuando la RAM está llena, el sistema elige una página víctima y la manda al disco.',
        porque: 'Elegir mal (sacar la que se va a usar enseguida) dispara los fallos de página y el equipo se vuelve lentísimo.',
        compromiso: 'Las políticas listas (LRU) cuestan seguimiento; las simples (FIFO) pueden fallar más, incluso con más memoria.',
      },
      quiz: [
        { q: '¿Qué política expulsa la página que se usó hace más tiempo?', options: ['FIFO', 'LRU', 'Óptimo', 'Aleatoria'], answer: 1, why: 'LRU (*least recently used*) saca la menos usada recientemente; FIFO saca la que entró primero, aunque se use mucho.' },
        { q: '¿Por qué el algoritmo óptimo no se usa en la realidad?', options: ['Es muy lento', 'Necesita conocer los accesos futuros', 'Gasta demasiado disco', 'Solo funciona en Linux'], answer: 1, why: 'Para elegir a la que tardará más en volver necesita saber el futuro; solo sirve para comparar.' },
      ],
      practice: {
        goal: 'Mirar los fallos de página y el uso de swap del sistema.',
        script: `free -h
vmstat 1 3
grep -E 'pgfault|pgmajfault' /proc/vmstat 2>/dev/null || echo "Este kernel no publica los fallos de página."`,
        question: '¿Cuál es la diferencia entre un fallo «menor» (`pgfault`) y uno «mayor» (`pgmajfault`)?',
        answer: 'El menor se resuelve sin tocar el disco (la página ya estaba en RAM, solo faltaba enlazarla); el mayor obliga a leer del disco y es el que se nota.',
      },
    },
  },
  {
    despuesDe: 'archivos',
    leccion: {
      id: 'diario',
      title: 'Apagón sin perder datos: el diario',
      summary: 'Anotar antes de hacer para poder repetir o descartar.',
      nodes: [
        N('app', '📝', 'Guardar archivo', 45, 95, 'Una operación que cambia varias cosas a la vez.'),
        N('diario', '📒', 'Diario', 160, 40, 'Una libreta donde se anota lo que se va a hacer.'),
        N('datos', '💾', 'Sitio final', 275, 95, 'Bloques de datos, inodo y mapa de espacio libre.'),
        N('luz', '⚡', 'Apagón', 160, 155, 'Puede llegar en cualquier momento.'),
      ],
      links: [L('app', 'diario', 'intención'), L('diario', 'datos', 'aplicar'), L('luz', 'datos', 'corta', true)],
      steps: [
        { text: 'Guardar un archivo cambia **varias cosas**: los bloques de datos, el inodo y el mapa de espacio libre. Si se va la luz a mitad, quedan a medias: el sistema de archivos queda **inconsistente**.', focus: ['app', 'datos'] },
        { text: 'El remedio antiguo era `fsck`: revisar **todo el disco** tras un mal apagado. Con discos grandes puede tardar minutos u horas.', focus: ['luz'], flow: [F('luz', 'datos', 'corte', 'bad')] },
        { text: 'Con **diario** (*journaling*), antes de tocar nada se **anota la intención** en el diario: la lista de cambios que se van a hacer.', flow: [F('app', 'diario', 'intención', 'info')], focus: ['diario'] },
        { text: 'Cuando la anotación está completa se marca como **confirmada** (*commit*). Ese es el punto sin retorno.', focus: ['diario'], state: { diario: 'confirmada' } },
        { text: 'Solo **después** se aplican los cambios a su sitio final.', flow: [F('diario', 'datos', 'aplicar', 'ok')], focus: ['datos'] },
        { text: 'Si hay un apagón, al arrancar el sistema **lee el diario**: lo confirmado que no terminó se **repite**; lo que no llegó a confirmarse se **descarta**. Queda consistente en segundos.', focus: ['diario', 'luz'], state: { diario: 'repetir o descartar' } },
        { text: 'El costo: escribir dos veces. Por eso muchos sistemas solo llevan en el diario los **metadatos** (la estructura) y no el contenido de los archivos.', focus: ['diario'] },
      ],
      breve: {
        que: 'El diario anota cada cambio antes de hacerlo, para poder repetirlo o descartarlo entero tras un corte.',
        porque: 'Un apagón a mitad de guardar ya no deja el disco roto ni obliga a revisarlo completo al arrancar.',
        compromiso: 'Se escribe dos veces (más desgaste y algo menos de velocidad), o solo se protege la estructura y no el contenido.',
      },
      quiz: [
        { q: 'Tras un apagón, una operación estaba en el diario pero **sin confirmar**. ¿Qué se hace con ella?', options: ['Se repite', 'Se descarta', 'Se borra el disco', 'Se aplica a medias'], answer: 1, why: 'Sin confirmar, nunca llegó a ser una operación completa: se ignora y el disco queda como estaba antes.' },
        { q: '¿Por qué el diario se escribe **antes** de cambiar los datos?', options: ['Por estética', 'Para poder repetir o descartar la operación entera tras un corte', 'Porque así ocupa menos', 'Para cifrar el disco'], answer: 1, why: 'Lo anotado primero es lo que permite reconstruir la operación completa si algo se interrumpe.' },
      ],
      practice: {
        goal: 'Ver qué sistema de archivos usa este equipo y si guarda un diario.',
        script: `df -T / | tail -2
stat -f -c 'Tipo de sistema de archivos: %T' /
ls /proc/fs 2>/dev/null | head -5 || true`,
        question: 'Si el tipo fuera `ext4`, ¿qué tendría que ver con esta lección?',
        answer: 'ext4 lleva un diario (por defecto de metadatos). Al montarse tras un corte, repite o descarta lo anotado en él, en lugar de revisar todo el disco.',
      },
    },
  },
  {
    despuesDe: 'diario',
    leccion: {
      id: 'virtualizacion',
      title: 'Máquinas virtuales y contenedores',
      summary: 'Dos formas de hacer que un equipo parezca varios.',
      nodes: [
        N('vm', '💻', 'Máquina virtual', 70, 40, 'Un equipo simulado, con su propio sistema completo.'),
        N('hip', '🧩', 'Hipervisor', 70, 110, 'Reparte el hardware real entre varias máquinas virtuales.'),
        N('cont', '📦', 'Contenedor', 250, 40, 'Un grupo de procesos aislados que comparten el kernel.'),
        N('kernel', '🐧', 'Kernel común', 250, 110, 'El del anfitrión: todos los contenedores usan el mismo.'),
        N('hw', '🖥️', 'Hardware', 160, 165, 'CPU, RAM y disco reales.'),
      ],
      links: [L('vm', 'hip'), L('hip', 'hw'), L('cont', 'kernel'), L('kernel', 'hw')],
      steps: [
        { text: 'A veces hace falta correr **varios sistemas aislados** en un mismo equipo. Hay dos caminos: **máquinas virtuales** y **contenedores**.', focus: ['hw'] },
        { text: 'Una **máquina virtual** simula un equipo entero. Un **hipervisor** reparte el hardware real y cada máquina trae **su propio sistema operativo completo**, con su propio kernel.', focus: ['vm', 'hip'], flow: [F('vm', 'hip', 'cree tener CPU', 'info'), F('hip', 'hw', 'reparte', 'ok')] },
        { text: 'Aislamiento **muy fuerte** (un fallo dentro no sale), pero es **pesada**: gigas de disco y decenas de segundos o minutos en arrancar.', focus: ['vm'], state: { vm: 'GB · minutos' } },
        { text: 'Un **contenedor** no trae kernel: **comparte el del anfitrión**. Lo aíslan dos funciones del kernel: los **namespaces** (qué puede *ver*) y los **cgroups** (cuánta CPU y RAM puede *usar*).', focus: ['cont', 'kernel'], flow: [F('cont', 'kernel', 'syscalls', 'info')] },
        { text: 'Es **ligero** (megas y arranque en segundos), pero el aislamiento es **más débil**: un fallo grave del kernel afecta a todos los contenedores.', focus: ['cont'], state: { cont: 'MB · segundos' } },
        { text: 'Dónde los ves: **Docker** usa contenedores; la nube alquila máquinas virtuales. El Debian de esta app no es ninguno: **PRoot** traduce rutas y usa el kernel del teléfono.', focus: ['kernel'] },
      ],
      breve: {
        que: 'Una máquina virtual simula un equipo con su propio sistema; un contenedor aísla procesos compartiendo el kernel.',
        porque: 'Permiten correr muchas cosas aisladas en un mismo equipo y mover un programa con todo lo que necesita.',
        compromiso: 'La máquina virtual aísla más pero pesa; el contenedor es ligero pero comparte el kernel (y sus fallos).',
      },
      quiz: [
        { q: '¿Qué comparte un contenedor con su anfitrión?', options: ['El kernel', 'Todo el disco', 'Nada', 'La BIOS'], answer: 0, why: 'Por eso arranca tan rápido: no hay otro sistema que iniciar, solo procesos aislados.' },
        { q: '¿Qué limita cuánta CPU y RAM puede usar un contenedor?', options: ['Los cgroups', 'Los namespaces', 'El hipervisor', 'Los inodos'], answer: 0, why: 'Los cgroups ponen los topes de recursos; los namespaces deciden lo que el contenedor puede ver.' },
      ],
      practice: {
        goal: 'Mirar los «namespaces» y los grupos de control de un proceso.',
        script: `ls -l /proc/self/ns
cat /proc/self/cgroup | head -3`,
        question: '¿Qué lista `ls -l /proc/self/ns` y por qué importa para los contenedores?',
        answer: 'Los espacios de nombres del proceso (red, procesos, montajes, usuarios…). Un contenedor es, en esencia, un grupo de procesos con espacios de nombres propios.',
      },
    },
  },
  {
    despuesDe: 'arranque',
    leccion: {
      id: 'teclazo',
      title: 'Qué pasa cuando pulsas una tecla',
      summary: 'Todo el curso junto, en unos pocos milisegundos.',
      nodes: [
        N('tecla', '⌨️', 'Teclado', 40, 95, 'Manda un código cuando pulsas una tecla.'),
        N('cpu', '⚙️', 'CPU', 125, 40, 'Recibe el aviso y cambia a modo kernel.'),
        N('kernel', '🧠', 'Kernel', 125, 150, 'Traduce el código a una letra y la deja en una cola.'),
        N('editor', '📝', 'Editor', 235, 40, 'Proceso bloqueado esperando que escribas.'),
        N('pantalla', '🖥️', 'Pantalla', 275, 150, 'Dibuja la letra.'),
      ],
      links: [L('tecla', 'cpu', 'interrupción'), L('cpu', 'kernel'), L('kernel', 'editor', 'read()'), L('editor', 'pantalla', 'dibujar')],
      steps: [
        { text: 'Pulsas la **a**. El teclado manda un **código de tecla** a su controlador, y este levanta una **interrupción**: un aviso urgente a la CPU.', flow: [F('tecla', 'cpu', 'interrupción', 'info')], focus: ['tecla'] },
        { text: 'La CPU **deja lo que hacía**, pasa a **modo kernel** y corre el manejador de esa interrupción.', focus: ['cpu'], state: { cpu: 'modo kernel' } },
        { text: 'El **controlador** (driver) del teclado traduce el código a un **carácter** según tu distribución (`a`, `A`, `ñ`…) y lo deja en la **cola de entrada** de la ventana activa.', flow: [F('cpu', 'kernel', 'código', 'info')], focus: ['kernel'] },
        { text: 'El **editor** estaba **bloqueado** esperando entrada. Ahora pasa a **listo** y el **planificador** le da un turno de CPU.', flow: [F('kernel', 'editor', 'despierta', 'ok')], focus: ['editor'], state: { editor: 'listo' } },
        { text: 'El editor pide la letra con una **llamada al sistema** (`read`), la guarda en su **memoria** y actualiza el texto.', focus: ['editor'], state: { editor: 'corriendo' } },
        { text: 'Pide dibujar: el kernel y la tarjeta gráfica pintan los **píxeles** de la letra en la pantalla. Todo en unos pocos milisegundos.', flow: [F('editor', 'pantalla', 'píxeles', 'ok')], focus: ['pantalla'] },
        { text: 'En ese viaje apareció casi todo el curso: **interrupciones**, **modo kernel**, **controladores**, **estados de un proceso**, **planificador**, **llamadas al sistema** y **memoria**.', focus: ['cpu', 'kernel', 'editor'] },
      ],
      breve: {
        que: 'Una tecla viaja del teclado a la pantalla pasando por una interrupción, el kernel, el planificador y el programa.',
        porque: 'Une en un solo ejemplo los conceptos del curso y enseña por qué la entrada/salida no necesita que la CPU esté esperando.',
        compromiso: 'La CPU atiende cada aviso al instante (latencia baja), pero cada cambio de modo y de proceso tiene un costo.',
      },
      quiz: [
        { q: '¿Cómo le avisa el teclado a la CPU de que hay una tecla?', options: ['Con una interrupción', 'Esperando su turno sin avisar', 'Por Wi-Fi', 'Escribiendo un archivo'], answer: 0, why: 'Así la CPU no tiene que preguntar constantemente (*polling*): el dispositivo la interrumpe cuando hace falta.' },
        { q: 'Mientras nadie teclea, ¿en qué estado está el editor?', options: ['Bloqueado esperando entrada', 'Corriendo al 100 %', 'Terminado', 'Nuevo'], answer: 0, why: 'Está bloqueado: no usa CPU hasta que llega un evento que lo despierta.' },
      ],
      practice: {
        goal: 'Ver cuántas interrupciones ha atendido cada CPU.',
        script: `head -6 /proc/interrupts 2>/dev/null || echo "Este kernel no publica /proc/interrupts."
grep -c ^processor /proc/cpuinfo`,
        question: 'Si `/proc/interrupts` aparece, ¿qué significa que una línea crezca cuando tecleas?',
        answer: 'Que cada pulsación llegó como una interrupción: el contador de esa línea sube en la CPU que la atendió.',
      },
    },
  },
];
