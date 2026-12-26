import type { Course } from '@/lib/aprender/tipos';
import { F, L, N, start } from './arma';

export const SO: Course = {
  id: 'so',
  title: 'El sistema operativo por dentro',
  emoji: '🧠',
  subtitle: 'Procesos, memoria, archivos y todo lo que pasa sin que lo veas',
  web: 'os',
  subjects: ['soporte', 'adsoredes', 'hardeningso', 'virt', 'ti'],
  lessons: [
    {
      id: 'kernel',
      title: '¿Qué hace el sistema operativo?',
      summary: 'El kernel: el administrador que reparte el hardware.',
      nodes: [
        N('apps', '📱', 'Apps', 160, 25, 'Navegador, chat, juegos… Ninguna toca el hardware directamente.'),
        N('kernel', '🧠', 'Kernel', 160, 95, 'El núcleo del sistema: corre con todos los permisos y decide quién usa qué.'),
        N('cpu', '⚙️', 'CPU', 45, 165, 'El procesador. Ejecuta instrucciones, de a una por núcleo.'),
        N('ram', '🧮', 'RAM', 160, 165, 'Memoria rápida que se borra al apagar.'),
        N('disco', '💾', 'Almacenamiento', 275, 165, 'Lento pero permanente.'),
      ],
      links: [L('apps', 'kernel', 'syscalls'), L('kernel', 'cpu'), L('kernel', 'ram'), L('kernel', 'disco')],
      steps: [
        { text: 'Tu teléfono corre decenas de programas a la vez, pero tiene unos pocos núcleos, una RAM y un almacenamiento. Alguien tiene que repartir: el **sistema operativo**, y en su centro, el **kernel**.', focus: ['kernel'] },
        { text: 'Reparte la **CPU**: cada programa recibe turnos de milisegundos, tan seguidos que parece que todo corre a la vez.', focus: ['cpu'], flow: [F('kernel', 'cpu', 'turno', 'info')] },
        { text: 'Reparte la **memoria**: cada programa cree que tiene la RAM para él solo y no puede leer la de los demás.', focus: ['ram'], flow: [F('kernel', 'ram', 'páginas', 'info')] },
        { text: 'Maneja el **almacenamiento**, la red, la pantalla y los sensores a través de los **controladores**.', focus: ['disco'], flow: [F('kernel', 'disco', 'bloques', 'info')] },
        { text: 'Las apps no tocan nada de eso: se lo **piden** al kernel con **llamadas al sistema** (syscalls): abrir un archivo, leer, escribir, crear un proceso…', focus: ['apps', 'kernel'], flow: [F('apps', 'kernel', 'open()', 'ok'), F('kernel', 'apps', 'archivo 3', 'ok')] },
      ],
      quiz: [
        {
          q: '¿Por qué una app no puede leer la memoria de otra?',
          options: ['Porque no tiene tiempo', 'Porque el kernel le da a cada una su propio espacio de memoria', 'Porque la RAM es muy chica', 'Sí puede, siempre'],
          answer: 1,
          why: 'Cada proceso ve solo sus direcciones; el kernel y el hardware impiden que salga de ellas.',
        },
      ],
      practice: {
        goal: 'Mirar el hardware y el kernel desde la terminal.',
        script: `uname -a
nproc
free -h
head -20 /proc/cpuinfo`,
        question: 'El Debian de la app es Linux, pero ¿de quién es el kernel que muestra `uname -r`?',
        answer: 'Del propio Android: Debian corre sobre PRoot, que comparte el kernel del teléfono. Solo cambian los programas.',
      },
    },
    {
      id: 'procesos',
      title: 'Procesos y sus estados',
      summary: 'Un programa en ejecución pasa por listo, corriendo y bloqueado.',
      nodes: [
        N('nuevo', '🐣', 'Nuevo', 40, 95, 'Se acaba de crear (por ejemplo, con fork).'),
        N('listo', '⏳', 'Listo', 120, 30, 'Tiene todo para correr; espera su turno de CPU.'),
        N('corriendo', '🏃', 'Corriendo', 240, 30, 'Está en la CPU ahora mismo.'),
        N('bloqueado', '💤', 'Bloqueado', 180, 160, 'Espera algo lento: el disco, la red, que toques la pantalla.'),
        N('terminado', '✅', 'Terminado', 280, 120, 'Terminó; el padre recoge su código de salida.'),
      ],
      links: [L('nuevo', 'listo'), L('listo', 'corriendo', 'planificador'), L('corriendo', 'listo', 'fin del turno', true), L('corriendo', 'bloqueado', 'espera E/S'), L('bloqueado', 'listo', 'llegó'), L('corriendo', 'terminado')],
      steps: [
        { text: 'Un **proceso** es un programa en ejecución: su código, su memoria, sus archivos abiertos y un número, el **PID**.', focus: ['nuevo'], state: { nuevo: 'PID 4021' } },
        { text: 'Cuando está listo para correr entra a la **cola de listos**: tiene todo menos la CPU.', flow: [F('nuevo', 'listo', 'P1')], focus: ['listo'] },
        { text: 'El **planificador** le da un turno y pasa a **corriendo**.', flow: [F('listo', 'corriendo', 'P1', 'ok')], focus: ['corriendo'] },
        { text: 'Si se le acaba el turno, vuelve a la cola de listos y entra otro. Esto pasa cientos de veces por segundo.', flow: [F('corriendo', 'listo', 'P1', 'info')] },
        { text: 'Si pide algo lento (leer del disco, esperar la red), pasa a **bloqueado**: no gasta CPU mientras espera. Cuando llega el dato, vuelve a listos.', flow: [F('corriendo', 'bloqueado', 'P1'), F('bloqueado', 'listo', 'P1', 'ok')], focus: ['bloqueado'] },
        { text: 'Cuando termina, deja un **código de salida** (0 = todo bien) para el proceso que lo creó.', flow: [F('corriendo', 'terminado', 'P1', 'ok')], focus: ['terminado'], state: { terminado: 'salida 0' } },
      ],
      quiz: [
        {
          q: 'Un proceso espera que llegue una respuesta de internet. ¿En qué estado está?',
          options: ['Corriendo', 'Bloqueado', 'Listo', 'Terminado'],
          answer: 1,
          why: 'Mientras espera entrada/salida no puede avanzar, así que no ocupa la CPU.',
        },
      ],
      practice: {
        goal: 'Ver procesos, mandar uno al fondo y terminarlo.',
        script: `ps -eo pid,stat,comm | head -15
sleep 300 &
jobs -l
ps -o pid,stat,comm -p $!
kill %1
sleep 1
jobs -l`,
        question: '¿Qué significa la «S» en la columna STAT de `sleep`?',
        answer: 'Sleeping: está bloqueado esperando (en este caso, que pase el tiempo). «R» sería corriendo.',
      },
    },
    {
      id: 'planificacion',
      title: 'Planificación: ¿quién usa la CPU?',
      summary: 'FCFS, el más corto primero y turnos rotativos.',
      widget: 'scheduler',
      nodes: [
        N('a', '🅰️', 'A · 5 ms', 40, 30),
        N('b', '🅱️', 'B · 3 ms', 40, 95),
        N('c', '©️', 'C · 1 ms', 40, 160),
        N('cola', '📋', 'Cola', 150, 95, 'Los procesos listos, esperando turno.'),
        N('cpu', '⚙️', 'CPU', 270, 95),
      ],
      links: [L('a', 'cola'), L('b', 'cola'), L('c', 'cola'), L('cola', 'cpu')],
      steps: [
        { text: 'Llegan tres procesos casi juntos: A necesita 5 ms de CPU, B 3 ms y C 1 ms. ¿En qué orden los atiende la CPU?', flow: [F('a', 'cola', 'A'), F('b', 'cola', 'B'), F('c', 'cola', 'C')] },
        { text: '**FCFS** (el primero que llega): A, luego B, luego C. Simple, pero C, que necesitaba solo 1 ms, espera 8.', flow: [F('cola', 'cpu', 'A'), F('cola', 'cpu', 'B'), F('cola', 'cpu', 'C')], state: { cpu: 'A → B → C' } },
        { text: '**El más corto primero** (SJF): C, B, A. La espera promedio baja al mínimo… pero hay que saber cuánto va a tardar cada uno, y uno largo puede esperar para siempre.', flow: [F('cola', 'cpu', 'C', 'ok'), F('cola', 'cpu', 'B', 'ok'), F('cola', 'cpu', 'A', 'ok')], state: { cpu: 'C → B → A' } },
        { text: '**Turnos rotativos** (Round Robin): cada uno corre como máximo un **quantum** (por ejemplo, 2 ms) y vuelve a la fila. Nadie acapara la CPU: así se siente fluido.', flow: [F('cola', 'cpu', 'A'), F('cpu', 'cola', 'A', 'info'), F('cola', 'cpu', 'B'), F('cola', 'cpu', 'C')], state: { cpu: 'A B C A B A' } },
        { text: 'Linux usa una mezcla más fina (**EEVDF**, antes CFS) con prioridades: la app que tocas recibe más que una tarea de fondo. Prueba los tres abajo y compara la espera promedio.' },
      ],
      quiz: [
        {
          q: '¿Qué algoritmo da la menor espera promedio si se conoce la duración de cada proceso?',
          options: ['FCFS', 'El más corto primero', 'Round Robin con quantum 100', 'Al azar'],
          answer: 1,
          why: 'Atender primero lo corto evita que muchos esperen detrás de uno largo.',
        },
      ],
      practice: {
        goal: 'Cambiar la prioridad (nice) de un proceso.',
        script: `nice -n 5 sleep 200 &
ps -o pid,ni,comm -p $!
renice -n 15 -p $!
ps -o pid,ni,comm -p $!
kill $!`,
        question: '¿Un «nice» más alto le da más o menos CPU al proceso? ¿Y podrías volver a bajarlo a 5?',
        answer: 'Menos: es más «amable» con los demás. Bajarlo otra vez (subirle la prioridad) exige permisos de administrador; en el teléfono no se puede.',
      },
    },
    {
      id: 'hilos',
      title: 'Hilos y condiciones de carrera',
      summary: 'Dos hilos tocan el mismo dato y se pierde información.',
      widget: 'race',
      nodes: [
        N('h1', '🧵', 'Hilo 1', 45, 35),
        N('h2', '🧵', 'Hilo 2', 45, 155),
        N('mutex', '🔒', 'Candado', 160, 95, 'Mutex: solo un hilo a la vez puede estar en la sección crítica.'),
        N('contador', '🔢', 'contador', 275, 95, 'Una variable compartida por los dos hilos.'),
      ],
      links: [L('h1', 'contador'), L('h2', 'contador'), L('mutex', 'contador', undefined, true)],
      steps: [
        { text: 'Los **hilos** de un mismo proceso comparten la memoria. Es rápido… y peligroso. Los dos van a sumar 1 al mismo contador.', hide: ['mutex'], state: { contador: '5' } },
        { text: '«Sumar 1» son en realidad **tres pasos**: leer, sumar y escribir. El hilo 1 lee **5**…', hide: ['mutex'], flow: [F('contador', 'h1', '5', 'info')], state: { h1: 'leyó 5' } },
        { text: '…y justo ahí el planificador le da el turno al hilo 2, que también lee **5**.', hide: ['mutex'], flow: [F('contador', 'h2', '5', 'info')], state: { h2: 'leyó 5' } },
        { text: 'Los dos suman y escriben **6**. Debía quedar en **7**: se perdió una suma. Es una **condición de carrera**, y el resultado depende de la suerte.', hide: ['mutex'], flow: [F('h1', 'contador', '6', 'bad'), F('h2', 'contador', '6', 'bad')], state: { contador: '6 (¡debía ser 7!)' } },
        { text: 'La solución: un **candado** (mutex). Quien lo toma hace los tres pasos sin interrupciones; el otro espera.', focus: ['mutex'], flow: [F('h1', 'mutex', 'toma'), F('mutex', 'contador', '6', 'ok'), F('h2', 'mutex', 'toma'), F('mutex', 'contador', '7', 'ok')], state: { contador: '7 ✓' } },
        { text: 'Cuidado con el exceso: si el hilo 1 espera un candado del hilo 2 y el 2 espera uno del 1, se quedan esperando para siempre (**interbloqueo**).', focus: ['h1', 'h2'] },
      ],
      quiz: [
        {
          q: '¿Por qué se pierden sumas sin candado?',
          options: ['Porque la CPU se equivoca', 'Porque los dos hilos leen el mismo valor antes de que el otro escriba', 'Porque la RAM se borra', 'Porque el contador es muy grande'],
          answer: 1,
          why: 'Leer-sumar-escribir no es atómico: un cambio de hilo en medio hace que uno pise al otro.',
        },
      ],
      practice: {
        goal: 'Provocar una condición de carrera con procesos de bash y arreglarla con `flock`.',
        script: `${start('carrera')}
echo 0 > n.txt
for i in $(seq 100); do ( v=$(cat n.txt); echo $((v+1)) > n.txt ) & done; wait; cat n.txt
echo 0 > n.txt
for i in $(seq 100); do ( flock 9; v=$(cat n.txt); echo $((v+1)) > n.txt ) 9>n.lock & done; wait; cat n.txt`,
        question: '¿Por qué el primer resultado casi nunca es 100 y el segundo sí?',
        answer: 'Sin candado varios leen el mismo número antes de escribir; con `flock` solo uno a la vez hace leer-sumar-escribir.',
      },
    },
    {
      id: 'memoria',
      title: 'Memoria virtual y paginación',
      summary: 'Cada programa cree que tiene toda la memoria para él.',
      widget: 'paging',
      nodes: [
        N('app', '📱', 'Dirección virtual', 45, 95, 'La que usa el programa. No es la posición real en la RAM.'),
        N('mmu', '🧭', 'MMU + tabla', 160, 95, 'El hardware traduce usando la tabla de páginas que arma el kernel.'),
        N('tlb', '⚡', 'TLB', 160, 25, 'Una caché diminuta de traducciones recientes. Si acierta, no hay que leer la tabla.'),
        N('ram', '🧮', 'RAM (marcos)', 275, 45),
        N('swap', '💾', 'Disco (swap)', 275, 155, 'Las páginas que no caben en RAM esperan aquí. En Android se usa RAM comprimida (zram).'),
      ],
      links: [L('app', 'mmu'), L('mmu', 'ram'), L('mmu', 'swap', undefined, true), L('tlb', 'mmu', undefined, true)],
      steps: [
        { text: 'La memoria se corta en **páginas** de 4 KB. Cada programa tiene sus direcciones **virtuales**, que empiezan desde cero como si estuviera solo.', focus: ['app'], hide: ['tlb'], state: { app: '5000' } },
        { text: 'La dirección 5000 está en la **página 1** (5000 ÷ 4096), a **904 bytes** de su inicio.', focus: ['app', 'mmu'], hide: ['tlb'], flow: [F('app', 'mmu', 'pág 1 + 904', 'info')] },
        { text: 'La **tabla de páginas** dice dónde está cada página en la RAM real: la página 1 está en el **marco 7**. Dirección física: 7 × 4096 + 904 = **29576**.', focus: ['mmu', 'ram'], hide: ['tlb'], flow: [F('mmu', 'ram', 'marco 7', 'ok')], state: { ram: '29576' } },
        { text: 'Si la página no está en RAM, ocurre un **fallo de página**: el kernel la trae del disco (lento), actualiza la tabla y el programa sigue sin enterarse.', focus: ['swap'], hide: ['tlb'], flow: [F('swap', 'ram', 'página', 'bad')] },
        { text: 'Traducir en cada acceso sería lento, así que la CPU guarda las traducciones recientes en la **TLB**. Casi siempre acierta.', focus: ['tlb'], flow: [F('tlb', 'mmu', 'pág 1 → 7', 'ok')] },
        { text: 'Ventajas: cada proceso está **aislado**, se puede usar más memoria de la que hay y dos procesos pueden compartir las páginas de una misma biblioteca.' },
      ],
      quiz: [
        {
          q: 'Con páginas de 4096 bytes, ¿en qué página está la dirección 8200?',
          options: ['Página 0', 'Página 1', 'Página 2', 'Página 8'],
          answer: 2,
          why: '8200 ÷ 4096 = 2, con resto 8: página 2, desplazamiento 8.',
        },
      ],
      practice: {
        goal: 'Ver el tamaño de página y el mapa de memoria de un proceso.',
        script: `getconf PAGESIZE
head -5 /proc/meminfo
head -15 /proc/self/maps`,
        question: 'En `/proc/self/maps`, ¿qué indican las letras `r-xp` de una línea?',
        answer: 'Permisos de esas páginas: lectura y ejecución, sin escritura (es código), y privadas («p») del proceso.',
      },
    },
    {
      id: 'interrupciones',
      title: 'Interrupciones y modo kernel',
      summary: 'Cómo el hardware y los programas llaman la atención del kernel.',
      nodes: [
        N('pantalla', '👆', 'Pantalla táctil', 45, 30, 'Un dispositivo que avisa cuando pasa algo.'),
        N('app', '📱', 'App (modo usuario)', 45, 160, 'Sin permisos para tocar el hardware.'),
        N('cpu', '⚙️', 'CPU', 160, 95, 'Para lo que está haciendo, guarda su estado y salta al manejador.'),
        N('kernel', '🧠', 'Kernel (modo privilegiado)', 275, 95),
      ],
      links: [L('pantalla', 'cpu', 'IRQ'), L('app', 'cpu', 'syscall'), L('cpu', 'kernel')],
      steps: [
        { text: 'Tocas la pantalla. El controlador táctil manda una **interrupción** a la CPU: «¡pasó algo!».', focus: ['pantalla'], flow: [F('pantalla', 'cpu', 'IRQ', 'info')] },
        { text: 'La CPU **para** lo que estaba haciendo, guarda dónde iba y salta al **manejador** de esa interrupción, que es código del kernel.', focus: ['cpu', 'kernel'], flow: [F('cpu', 'kernel', 'manejador', 'ok')] },
        { text: 'El kernel lee las coordenadas, avisa a la app correspondiente y la CPU **retoma** lo que hacía. Todo en microsegundos.', flow: [F('kernel', 'app', 'toque (x, y)', 'ok')] },
        { text: 'Las apps corren en **modo usuario**, con permisos limitados. Para pedir algo usan una **llamada al sistema**, una instrucción especial que cambia la CPU a **modo privilegiado**.', focus: ['app'], flow: [F('app', 'cpu', 'write()'), F('cpu', 'kernel', 'modo kernel', 'info')] },
        { text: 'El kernel revisa que el pedido sea válido (¿ese archivo es tuyo?), lo hace y vuelve a modo usuario. Esa frontera es la que impide que una app rompa el sistema.', focus: ['kernel'], flow: [F('kernel', 'app', 'resultado', 'ok')] },
      ],
      quiz: [
        {
          q: '¿Qué pasa cuando una app hace una llamada al sistema?',
          options: ['La app pasa a tener todos los permisos', 'La CPU cambia a modo kernel, el kernel hace el trabajo y vuelve a modo usuario', 'Se reinicia el teléfono', 'Nada, es una función normal'],
          answer: 1,
          why: 'La app nunca obtiene privilegios: el kernel actúa en su nombre después de revisar el pedido.',
        },
      ],
      practice: {
        goal: 'Medir cuánto tiempo pasa un programa en modo usuario y cuánto en el kernel.',
        script: `time ls -R /usr > /dev/null
time sh -c 'i=0; while [ $i -lt 200000 ]; do i=$((i+1)); done'`,
        question: '¿Por qué `ls -R` tiene más tiempo «sys» y el bucle casi todo «user»?',
        answer: '`ls` pasa el tiempo pidiéndole al kernel leer carpetas (llamadas al sistema); el bucle solo hace cuentas en la CPU.',
      },
    },
    {
      id: 'archivos',
      title: 'Sistemas de archivos e inodos',
      summary: 'Un nombre, una ficha y unos bloques de datos.',
      nodes: [
        N('carpeta', '📁', 'Carpeta', 45, 30, 'Una lista de nombres y el número de inodo de cada uno.'),
        N('nombre', '🏷️', 'nota.txt', 45, 110),
        N('enlace', '🔗', 'copia.txt (enlace duro)', 45, 170, 'Otro nombre para el mismo inodo: no copia los datos.'),
        N('inodo', '🪪', 'Inodo 1234', 165, 110, 'La ficha del archivo: dueño, permisos, tamaño, fechas y dónde están sus bloques. No guarda el nombre.'),
        N('bloques', '🧱', 'Bloques', 280, 110, 'El contenido, en trozos de 4 KB repartidos por el disco.'),
      ],
      links: [L('carpeta', 'nombre'), L('nombre', 'inodo'), L('enlace', 'inodo', undefined, true), L('inodo', 'bloques')],
      steps: [
        { text: 'Una **carpeta** es en realidad un archivo especial: una lista de **nombres** con un número de **inodo** cada uno.', focus: ['carpeta', 'nombre'], hide: ['enlace'] },
        { text: 'El **inodo** es la ficha del archivo: dueño, permisos, tamaño, fechas y la lista de bloques. **El nombre no está ahí.**', focus: ['inodo'], hide: ['enlace'], flow: [F('nombre', 'inodo', '1234', 'info')] },
        { text: 'Los **bloques** tienen el contenido. Leer un archivo = buscar el nombre → ir al inodo → leer sus bloques.', focus: ['bloques'], hide: ['enlace'], flow: [F('nombre', 'inodo', '1234'), F('inodo', 'bloques', 'leer', 'ok')] },
        { text: 'Como el nombre está separado, un inodo puede tener **dos nombres** (enlace duro). El inodo cuenta cuántos nombres tiene.', focus: ['enlace', 'inodo'], state: { inodo: '2 nombres' } },
        { text: 'Borrar un archivo solo quita un **nombre**. Los bloques se liberan cuando el inodo se queda sin nombres y nadie lo tiene abierto. Por eso a veces se pueden recuperar archivos borrados.', focus: ['nombre'], state: { nombre: '(borrado)', inodo: '1 nombre' }, flow: [F('enlace', 'inodo', 'sigue', 'ok')] },
      ],
      quiz: [
        {
          q: '¿Dónde se guarda el nombre de un archivo?',
          options: ['En el inodo', 'En la carpeta que lo contiene', 'En el primer bloque de datos', 'En la RAM'],
          answer: 1,
          why: 'El inodo no conoce su nombre: la carpeta asocia nombres con números de inodo.',
        },
      ],
      practice: {
        goal: 'Ver inodos, crear un enlace duro y borrar uno de los nombres.',
        script: `${start('inodos')}
echo "hola" > nota.txt
ln nota.txt copia.txt
ls -li nota.txt copia.txt
stat nota.txt
rm nota.txt
cat copia.txt`,
        question: '¿Por qué `copia.txt` se sigue leyendo después de borrar `nota.txt`?',
        answer: 'Porque los dos nombres apuntaban al mismo inodo: se borró un nombre, no los datos. (Dentro de PRoot los enlaces duros pueden estar emulados.)',
      },
    },
    {
      id: 'arranque',
      title: 'Del botón de encendido al escritorio',
      summary: 'Firmware, cargador, kernel e init.',
      nodes: [
        N('boton', '🔌', 'Encendido', 40, 35),
        N('firmware', '🧬', 'Firmware', 140, 35, 'UEFI en un PC; en un teléfono, el cargador de arranque del fabricante. Revisa el hardware y busca qué arrancar.'),
        N('cargador', '🥾', 'Cargador', 255, 35, 'GRUB en un PC. Carga el kernel en memoria y le pasa sus parámetros.'),
        N('kernel', '🧠', 'Kernel', 255, 155, 'Detecta el hardware, monta el sistema de archivos raíz y arranca el primer proceso.'),
        N('init', '🌱', 'init (PID 1)', 140, 155, 'systemd en un PC; en Android, init. Arranca todos los servicios.'),
        N('login', '🔐', 'Inicio de sesión', 40, 155),
      ],
      links: [L('boton', 'firmware'), L('firmware', 'cargador'), L('cargador', 'kernel'), L('kernel', 'init'), L('init', 'login')],
      steps: [
        { text: 'Al encender, la CPU arranca en una dirección fija donde está el **firmware** (UEFI en un PC). Revisa el hardware básico.', flow: [F('boton', 'firmware', 'energía')], focus: ['firmware'] },
        { text: 'El firmware busca qué arrancar y carga el **cargador de arranque**. Con **arranque seguro**, solo acepta uno firmado.', flow: [F('firmware', 'cargador', 'firmado ✓', 'ok')], focus: ['cargador'] },
        { text: 'El cargador lleva el **kernel** a la memoria y le pasa sus parámetros.', flow: [F('cargador', 'kernel', 'vmlinuz')], focus: ['kernel'] },
        { text: 'El kernel detecta el hardware, carga controladores, monta el sistema de archivos raíz y arranca el primer proceso: **init**, con PID 1.', flow: [F('kernel', 'init', 'PID 1', 'ok')], focus: ['init'] },
        { text: 'init arranca todos los servicios (red, sonido, pantalla) y al final la pantalla de **inicio de sesión**. Todos los demás procesos descienden de él.', flow: [F('init', 'login', 'servicios', 'ok')], focus: ['login'] },
      ],
      quiz: [
        {
          q: '¿Qué proceso tiene siempre el PID 1?',
          options: ['El navegador', 'init (o systemd)', 'El kernel', 'El cargador de arranque'],
          answer: 1,
          why: 'Es el primer proceso que arranca el kernel; todos los demás descienden de él.',
        },
      ],
      practice: {
        goal: 'Ver el árbol de procesos desde el principio.',
        script: `ps -eo pid,ppid,comm | head -10
cat /proc/1/comm 2>/dev/null || echo "sin acceso al PID 1"
ls /boot 2>/dev/null | head`,
        question: '¿Por qué en el Debian de la app el PID 1 no es systemd?',
        answer: 'Porque Debian no arrancó la máquina: corre dentro de PRoot, encima de Android, que tiene su propio init.',
      },
    },
  ],
};
