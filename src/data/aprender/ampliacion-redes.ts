/**
 * P095: tres lecciones nuevas de «Cómo viajan los datos», de los protocolos que el estudio de Protocol Explorer mostró que faltaban
 * (WebSocket, ICMP y SSH). Textos, diagramas y prácticas propios; cada práctica se probó.
 */
import type { VLesson } from '@/lib/aprender/tipos';
import { F, L, N, need, start } from './arma';

export const REDES_NUEVAS: { despuesDe: string; leccion: VLesson }[] = [
  {
    despuesDe: 'http',
    leccion: {
      id: 'websocket',
      title: 'WebSocket: una conversación abierta',
      summary: 'Cuando el servidor también necesita hablar primero.',
      nodes: [
        N('cli', '📱', 'Cliente', 50, 95, 'Tu navegador o tu app.'),
        N('canal', '🔁', 'Canal abierto', 160, 95, 'La misma conexión TCP, ya convertida en un canal de dos vías.'),
        N('srv', '🖥️', 'Servidor', 270, 95, 'Puede mandar mensajes cuando quiera.'),
      ],
      links: [L('cli', 'canal'), L('canal', 'srv')],
      steps: [
        { text: 'En **HTTP** el cliente pregunta y el servidor responde; el servidor **no puede hablar primero**. Para un chat o un marcador en vivo habría que preguntar cada segundo (**sondeo**): un desperdicio.', focus: ['cli', 'srv'], flow: [F('cli', 'srv', '¿algo nuevo?', 'info'), F('srv', 'cli', 'no', 'bad')] },
        { text: '**WebSocket** empieza como una petición HTTP normal con la cabecera `Upgrade: websocket` y una clave aleatoria, `Sec-WebSocket-Key`.', flow: [F('cli', 'srv', 'Upgrade: websocket', 'info')], state: { cli: 'pide cambiar' } },
        { text: 'El servidor contesta **101 Switching Protocols** y un `Sec-WebSocket-Accept`: un hash de tu clave más un texto fijo del estándar. Así demuestra que entendió el protocolo.', flow: [F('srv', 'cli', '101 Switching', 'ok')], state: { srv: 'acepta' } },
        { text: 'Desde ahí la **misma conexión TCP** deja de ser HTTP y se vuelve un **canal de dos vías**: cualquiera de los dos manda mensajes cuando quiere.', focus: ['canal'], flow: [F('srv', 'cli', 'gol al 89′', 'ok'), F('cli', 'srv', 'hola', 'info')], state: { canal: 'abierto' } },
        { text: 'Los mensajes viajan en **tramas** pequeñas (de 2 a 14 bytes de cabecera), de texto o binarias, con **ping/pong** para comprobar que el otro sigue ahí.', focus: ['canal'] },
        { text: 'Sirve para chats, marcadores en vivo, edición compartida y avisos. A cambio, el servidor **mantiene una conexión abierta por cada cliente** y tú tienes que **reconectar** si se corta.', focus: ['srv'], state: { srv: '10 000 abiertos' } },
      ],
      breve: {
        que: 'Una conexión que empieza como HTTP y se convierte en un canal abierto donde ambos lados hablan cuando quieren.',
        porque: 'Permite tiempo real (chat, marcadores, edición compartida) sin preguntar una y otra vez.',
        compromiso: 'El servidor sostiene una conexión por cliente y hay que manejar reconexiones y mensajes perdidos.',
      },
      quiz: [
        { q: '¿Con qué código HTTP acepta el servidor pasar a WebSocket?', options: ['200', '101', '301', '404'], answer: 1, why: '101 significa «cambio de protocolo»: a partir de ahí esa conexión ya no habla HTTP.' },
        { q: 'Una vez abierto el canal, ¿quién puede mandar un mensaje primero?', options: ['Solo el cliente', 'Solo el servidor', 'Cualquiera de los dos', 'Nadie'], answer: 2, why: 'Es la diferencia clave con HTTP: el canal es de dos vías.' },
      ],
      practice: {
        goal: 'Calcular a mano el `Sec-WebSocket-Accept` del ejemplo del estándar (RFC 6455).',
        script: `${need('openssl', 'coreutils')}
clave="dGhlIHNhbXBsZSBub25jZQ=="
printf %s "\${clave}258EAFA5-E914-47DA-95CA-C5AB0DC85B11" | openssl dgst -sha1 -binary | base64`,
        question: 'El resultado debería ser `s3pPLMBiTxaQ9kYGzzhZRbK+xOo=`. ¿Qué se hizo con la clave?',
        answer: 'Se le pegó el texto fijo del estándar, se calculó su SHA-1 y se pasó a base64. Así el servidor prueba que entiende WebSocket; no es cifrado ni seguridad.',
      },
    },
  },
  {
    despuesDe: 'tcp',
    leccion: {
      id: 'icmp',
      title: 'ICMP: ping y traceroute',
      summary: 'Los mensajes de control de la red y el truco del TTL.',
      nodes: [
        N('yo', '💻', 'Tu equipo', 35, 95, 'Manda los paquetes de prueba.'),
        N('r1', '📡', 'Router 1', 112, 95, 'El primer salto.'),
        N('r2', '📡', 'Router 2', 198, 95, 'El segundo salto.'),
        N('dest', '🌍', 'Destino', 280, 95, 'El equipo que quieres alcanzar.'),
      ],
      links: [L('yo', 'r1'), L('r1', 'r2'), L('r2', 'dest')],
      steps: [
        { text: '**ICMP** son los **mensajes de control** de la red: errores y diagnósticos. Viaja dentro de paquetes IP, pero **no tiene puertos** ni es para datos de aplicaciones.', focus: ['yo', 'dest'] },
        { text: '**ping** manda un **Echo Request** al destino; si está y responde, devuelve un **Echo Reply**. El tiempo de ida y vuelta es la **latencia**.', flow: [F('yo', 'dest', 'echo?', 'info'), F('dest', 'yo', 'echo', 'ok')], state: { yo: '24 ms' } },
        { text: 'Cada paquete IP lleva un **TTL** (tiempo de vida). Cada router lo **baja en 1**; si llega a 0, el router **lo descarta** y avisa al origen con *Time Exceeded*. Así un paquete perdido no da vueltas para siempre.', focus: ['r1', 'r2'], state: { yo: 'TTL 64' } },
        { text: '**traceroute** usa ese aviso a propósito: manda un paquete con **TTL 1**, y el router 1 responde que se acabó el tiempo.', flow: [F('yo', 'r1', 'TTL 1', 'info'), F('r1', 'yo', 'time exceeded', 'bad')], state: { r1: 'lo descartó' } },
        { text: 'Luego manda con **TTL 2**: responde el router 2. Después **TTL 3**… hasta que contesta el destino. Así dibuja el **camino completo**, salto a salto.', flow: [F('yo', 'r2', 'TTL 2', 'info'), F('r2', 'yo', 'time exceeded', 'bad')], state: { r2: 'lo descartó' } },
        { text: 'Ojo: muchos cortafuegos **bloquean ICMP**. Que un ping no responda **no prueba** que el equipo esté caído.', focus: ['dest'], state: { dest: 'no responde ≠ caído' } },
      ],
      breve: {
        que: 'ICMP lleva avisos y pruebas de la red; ping mide la ida y vuelta y traceroute usa el TTL para mapear el camino.',
        porque: 'Es la herramienta básica para saber si algo es alcanzable, cuánto tarda y por dónde pasa.',
        compromiso: 'Se puede bloquear o limitar por seguridad, y entonces las pruebas dan una imagen incompleta.',
      },
      quiz: [
        { q: '¿Para qué sirve el TTL de un paquete IP?', options: ['Evitar que un paquete dé vueltas para siempre', 'Cifrar el paquete', 'Medir el ancho de banda', 'Elegir el puerto'], answer: 0, why: 'Cada router lo reduce; al llegar a 0 el paquete se descarta, así los bucles no se acumulan.' },
        { q: 'Un ping no recibe respuesta. ¿Significa siempre que el servidor está caído?', options: ['Sí, siempre', 'No: puede haber un cortafuegos que bloquea ICMP', 'Solo en Wi-Fi', 'Sí, si el TTL es 64'], answer: 1, why: 'Muchos servidores filtran ICMP. Para comprobar un servicio conviene probar su puerto real.' },
      ],
      practice: {
        goal: 'Probar tu propia interfaz con ping y ver el TTL por defecto.',
        script: `${start('icmp')}
ping -c 3 127.0.0.1 2>&1 || echo "ping no está disponible o no tiene permiso aquí."
cat /proc/sys/net/ipv4/ip_default_ttl 2>/dev/null || true`,
        question: '¿Por qué `ping 127.0.0.1` responde casi al instante?',
        answer: 'Porque 127.0.0.1 es tu propio equipo (*loopback*): el paquete no sale a ninguna red. Los milisegundos sobran: solo pasa por el sistema.',
      },
    },
  },
  {
    despuesDe: 'websocket',
    leccion: {
      id: 'ssh',
      title: 'SSH: una terminal segura a distancia',
      summary: 'Cifrado, huella del servidor y llaves en lugar de contraseñas.',
      nodes: [
        N('cli', '💻', 'Cliente', 50, 95, 'Tu equipo: corre `ssh`.'),
        N('srv', '🖥️', 'Servidor', 270, 95, 'Escucha en el puerto 22.'),
        N('llave', '🔑', 'Tu par de llaves', 50, 160, 'La privada se queda contigo; la pública se comparte.'),
        N('huella', '🪪', 'Huella del servidor', 270, 160, 'Identifica al servidor y se guarda en `known_hosts`.'),
      ],
      links: [L('cli', 'srv', 'puerto 22'), L('llave', 'cli'), L('huella', 'srv')],
      steps: [
        { text: '**SSH** te da una **terminal remota cifrada** (y copia de archivos) sobre redes en las que no confías. Usa el **puerto 22**.', focus: ['cli', 'srv'] },
        { text: 'Primero cliente y servidor acuerdan los algoritmos y hacen un **intercambio de claves** (como Diffie-Hellman): nace una **clave de sesión**. Desde ahí todo va **cifrado**.', flow: [F('cli', 'srv', 'propuesta', 'info'), F('srv', 'cli', 'acepto', 'ok')], state: { cli: 'clave de sesión' } },
        { text: '**¿Eres tú, servidor?** El servidor muestra su **huella**. La primera vez el cliente te pregunta si confías y la guarda; si después **cambia**, te avisa con un mensaje grande: puede ser un impostor en medio.', flow: [F('huella', 'srv', 'huella', 'info'), F('srv', 'cli', 'esta es mi huella', 'secret')], focus: ['huella'] },
        { text: '**¿Eres tú, usuario?** Con contraseña, o mejor con un **par de llaves**: la **privada** nunca sale de tu equipo y el servidor tiene tu **pública** en `authorized_keys`.', focus: ['llave'], flow: [F('llave', 'cli', 'privada', 'secret')] },
        { text: 'Para entrar, tu cliente **firma** con la llave privada datos propios de esta sesión y el servidor comprueba la firma con tu llave pública. **La llave privada no viaja nunca**.', flow: [F('cli', 'srv', 'firma de la sesión', 'ok')], state: { srv: 'entras' } },
        { text: 'Buenas costumbres: llaves **ed25519**, llave privada con **frase de paso**, contraseñas **desactivadas** en el servidor y revisar cualquier aviso de huella cambiada.', focus: ['llave', 'huella'] },
      ],
      breve: {
        que: 'SSH abre una terminal remota cifrada y comprueba quién es el servidor y quién eres tú.',
        porque: 'Es la forma normal y segura de administrar servidores, copiar archivos y abrir túneles.',
        compromiso: 'Hay que cuidar la llave privada y la lista de huellas; perderlas o ignorar un aviso quita la seguridad.',
      },
      quiz: [
        { q: 'La primera vez que conectas, SSH muestra una huella. ¿Para qué?', options: ['Para comprobar que el servidor es el que crees', 'Para cifrar tu contraseña', 'Para acelerar la conexión', 'Para ver tu dirección IP'], answer: 0, why: 'Guarda la huella y, si algún día cambia, te avisa: podría ser otro equipo haciéndose pasar por el servidor.' },
        { q: '¿Qué archivo debes guardar en secreto?', options: ['La llave privada', 'La llave pública', 'known_hosts', 'authorized_keys'], answer: 0, why: 'La pública se reparte sin problema; quien tenga la privada puede entrar como tú.' },
      ],
      practice: {
        goal: 'Crear un par de llaves ed25519 de prueba y ver su huella.',
        script: `${need('openssh-client')}
${start('ssh')}
rm -f clave clave.pub
ssh-keygen -t ed25519 -f clave -N "" -q
ssh-keygen -lf clave.pub
cat clave.pub`,
        question: '¿Cuál de los dos archivos (`clave` o `clave.pub`) podrías enviarle a un servidor sin riesgo?',
        answer: '`clave.pub`, la pública. La privada (`clave`) no debe salir de tu equipo; esta es solo de prueba y se puede borrar.',
      },
    },
  },
];
