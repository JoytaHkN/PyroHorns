import type { Course } from '@/lib/aprender/tipos';
import { F, L, N, need } from './arma';

export const REDES: Course = {
  id: 'redes',
  title: 'Cómo viajan los datos',
  emoji: '🌐',
  subtitle: 'Capas, IP, DNS, TCP y HTTP, paquete por paquete',
  web: 'protocol',
  subjects: ['redes1', 'enrut', 'conmut', 'segredes', 'wan', 'wifi', 'ccnas'],
  lessons: [
    {
      id: 'capas',
      title: 'Capas y encapsulación',
      summary: 'Cada capa agrega su sobre y la de enfrente lo abre.',
      nodes: [
        N('a7', '📄', 'Aplicación (HTTP)', 75, 25),
        N('a4', '📦', 'Transporte (TCP)', 75, 70),
        N('a3', '🏷️', 'Red (IP)', 75, 115),
        N('a2', '📶', 'Enlace (Wi-Fi)', 75, 160),
        N('b7', '📄', 'Aplicación', 245, 25),
        N('b4', '📦', 'Transporte', 245, 70),
        N('b3', '🏷️', 'Red', 245, 115),
        N('b2', '📶', 'Enlace', 245, 160),
      ],
      links: [L('a7', 'a4'), L('a4', 'a3'), L('a3', 'a2'), L('a2', 'b2', 'señal'), L('b2', 'b3'), L('b3', 'b4'), L('b4', 'b7')],
      steps: [
        { text: 'Mandar algo por la red es como enviar una carta dentro de varios sobres. Cada **capa** se ocupa de un problema y le agrega su **cabecera**.', focus: ['a7'], state: { a7: 'GET /index.html' } },
        { text: '**Transporte** (TCP): agrega los **puertos** (a qué programa va: 443 = HTTPS) y números para reordenar y confirmar.', focus: ['a4'], flow: [F('a7', 'a4', 'datos')], state: { a4: 'puerto 443' } },
        { text: '**Red** (IP): agrega las **direcciones IP** de origen y destino, para cruzar de red en red.', focus: ['a3'], flow: [F('a4', 'a3', 'segmento')], state: { a3: '→ 93.184.215.14' } },
        { text: '**Enlace** (Wi-Fi o Ethernet): agrega las **direcciones MAC** para llegar al siguiente equipo de esta red local, y lo convierte en ondas o señales.', focus: ['a2'], flow: [F('a3', 'a2', 'paquete'), F('a2', 'b2', 'trama', 'info')] },
        { text: 'Del otro lado se hace al revés: cada capa lee su cabecera, la quita y entrega el resto a la de arriba. A esto se le llama **encapsulación**.', flow: [F('b2', 'b3', 'paquete'), F('b3', 'b4', 'segmento'), F('b4', 'b7', 'datos', 'ok')], state: { b7: 'GET /index.html' } },
        { text: 'El modelo de enseñanza tiene **7 capas** (OSI); internet usa 4 (TCP/IP). La idea es la misma: cada capa confía en la de abajo y no le importa cómo funciona.' },
      ],
      quiz: [
        {
          q: '¿Qué capa decide a qué programa del equipo va un mensaje (por ejemplo, el navegador)?',
          options: ['Enlace', 'Red', 'Transporte, con el número de puerto', 'Física'],
          answer: 2,
          why: 'La IP lleva el mensaje al equipo; el puerto lo entrega al programa correcto.',
        },
      ],
      practice: {
        goal: 'Ver las conexiones abiertas con sus IP y puertos.',
        script: `${need('iproute2')}
(ss -tun 2>/dev/null || cat /proc/net/tcp 2>/dev/null || echo "Android no deja ver las conexiones desde aquí") | head -15`,
        question: 'En una línea `10.0.0.5:51234  142.250.0.1:443`, ¿qué es cada parte?',
        answer: 'Tu IP y un puerto al azar de tu lado; la IP del servidor y su puerto 443 (HTTPS).',
      },
    },
    {
      id: 'ip',
      title: 'Direcciones IP y subredes',
      summary: 'La dirección de cada equipo y cómo se agrupan.',
      widget: 'subnet',
      nodes: [
        N('pc', '💻', 'Notebook', 45, 40),
        N('tel', '📱', 'Teléfono', 45, 150),
        N('router', '📡', 'Router', 160, 95, 'La puerta de enlace: por donde sale todo lo que no es de esta red.'),
        N('internet', '🌍', 'Internet', 275, 95),
      ],
      links: [L('pc', 'router'), L('tel', 'router'), L('router', 'internet')],
      steps: [
        { text: 'Cada equipo de una red tiene una **dirección IP**: cuatro números del 0 al 255, como **192.168.1.10**. Son 32 bits.', focus: ['pc'], state: { pc: '192.168.1.10', tel: '192.168.1.23' } },
        { text: 'La IP tiene dos partes: la **red** y el **equipo**. «/24» significa que los primeros 24 bits son la red: **192.168.1**.x. La **máscara** 255.255.255.0 dice lo mismo.', focus: ['pc', 'tel'], state: { router: '192.168.1.1 /24' } },
        { text: 'Si el destino está en la **misma red**, se habla directo. El teléfono y el notebook comparten 192.168.1.', flow: [F('tel', 'router', 'a .10'), F('router', 'pc', 'directo', 'ok')] },
        { text: 'Si está en **otra red**, se envía a la **puerta de enlace** (el router), que lo reenvía hacia afuera.', flow: [F('pc', 'router', 'a 8.8.8.8'), F('router', 'internet', 'reenvía', 'info')] },
        { text: 'Las IP **privadas** (10.x, 172.16–31.x, 192.168.x) se repiten en millones de casas y no salen a internet tal cual. Prueba abajo a dividir redes con distintas máscaras.', focus: ['router'] },
      ],
      quiz: [
        {
          q: '¿Cuántos equipos caben en una red /24?',
          options: ['24', '254', '256', '65 534'],
          answer: 1,
          why: 'Quedan 8 bits = 256 direcciones, menos la de red y la de difusión: 254.',
        },
      ],
      practice: {
        goal: 'Ver tu IP y tus rutas.',
        script: `${need('iproute2')}
ip -brief addr 2>/dev/null || hostname -I
ip route 2>/dev/null | head -5`,
        question: 'En la ruta `default via 192.168.1.1`, ¿qué es 192.168.1.1?',
        answer: 'La puerta de enlace: el router al que se manda todo lo que no es de la red local.',
      },
    },
    {
      id: 'mac',
      title: 'MAC, ARP y el switch',
      summary: 'Cómo se encuentra un equipo dentro de la red local.',
      widget: 'binary',
      nodes: [
        N('a', '💻', 'A · .10', 45, 40, 'MAC aa:aa:aa:00:00:0a'),
        N('b', '🖨️', 'B · .23', 45, 150, 'MAC bb:bb:bb:00:00:17'),
        N('sw', '🔀', 'Switch', 160, 95, 'Aprende qué MAC está en cada puerto y reenvía solo por el puerto correcto.'),
        N('c', '📱', 'C · .31', 275, 40),
        N('d', '🖥️', 'D · .40', 275, 150),
      ],
      links: [L('a', 'sw'), L('b', 'sw'), L('sw', 'c'), L('sw', 'd')],
      steps: [
        { text: 'Dentro de la red local, los equipos se encuentran por su **dirección MAC**: 48 bits grabados en la tarjeta de red, escritos en hexadecimal (aa:bb:cc:…).', focus: ['a'] },
        { text: 'A quiere hablar con 192.168.1.23, pero no sabe su MAC. Grita a todos un **ARP**: «¿quién tiene la .23?».', flow: [F('a', 'sw', '¿quién es .23?'), F('sw', 'b', 'difusión', 'info'), F('sw', 'c', 'difusión', 'info'), F('sw', 'd', 'difusión', 'info')] },
        { text: 'Solo B responde: «la .23 soy yo, mi MAC es bb:bb:…». A lo anota en su **tabla ARP**.', flow: [F('b', 'sw', 'soy yo'), F('sw', 'a', 'MAC bb:…', 'ok')], state: { a: 'ARP: .23 → bb:…' } },
        { text: 'El **switch** fue aprendiendo en qué puerto está cada MAC. Ahora reenvía la trama **solo** por el puerto de B.', focus: ['sw'], flow: [F('a', 'sw', 'trama'), F('sw', 'b', 'trama', 'ok')], state: { sw: 'aa → 1 · bb → 2' } },
        { text: 'ARP no tiene autenticación: un equipo malicioso puede responder «la puerta de enlace soy yo» y quedarse en medio (**ARP spoofing**). Por eso en redes ajenas importa usar HTTPS.', focus: ['d'] },
      ],
      quiz: [
        {
          q: '¿Para qué sirve ARP?',
          options: ['Para cifrar', 'Para averiguar la MAC que corresponde a una IP de la red local', 'Para dar direcciones IP', 'Para traducir nombres'],
          answer: 1,
          why: 'La IP dice a quién; ARP averigua la MAC para entregarle la trama en la red local.',
        },
      ],
      practice: {
        goal: 'Pasar entre decimal, binario y hexadecimal (las MAC se escriben en hexadecimal).',
        script: `printf '%d\\n' 0xbb
printf '%x\\n' 187
n=187; b=""; while [ $n -gt 0 ]; do b=$((n % 2))$b; n=$((n / 2)); done; echo "187 en binario: $b"
cat /proc/net/arp 2>/dev/null | head -5`,
        question: '¿Cuántos bits tiene una dirección MAC y cuántos una IPv4?',
        answer: 'MAC: 48 bits (6 bytes en hexadecimal). IPv4: 32 bits (4 números de 0 a 255).',
      },
    },
    {
      id: 'nat',
      title: 'Router y NAT',
      summary: 'Muchos equipos detrás de una sola IP pública.',
      nodes: [
        N('pc', '💻', '192.168.1.10', 45, 45),
        N('tel', '📱', '192.168.1.23', 45, 145),
        N('router', '📡', 'Router con NAT', 160, 95, 'Cambia la IP privada por la pública y anota el cambio en una tabla.'),
        N('srv', '🖥️', 'Servidor', 275, 95),
      ],
      links: [L('pc', 'router'), L('tel', 'router'), L('router', 'srv', 'internet')],
      steps: [
        { text: 'En tu casa hay muchos equipos, pero tu proveedor te da **una sola IP pública**. Las de la casa son privadas.', focus: ['router'], state: { router: 'pública 200.1.2.3' } },
        { text: 'El notebook pide una página. El paquete sale de 192.168.1.10, puerto 51000.', flow: [F('pc', 'router', '.10:51000')] },
        { text: 'El router **cambia el origen** por su IP pública y otro puerto, y lo anota: «200.1.2.3:40001 ↔ .10:51000». Eso es **NAT**.', flow: [F('router', 'srv', '200.1.2.3:40001', 'info')], state: { router: '40001 → .10:51000' } },
        { text: 'El servidor responde a 200.1.2.3:40001. El router busca en su tabla y se lo entrega al notebook.', flow: [F('srv', 'router', 'respuesta'), F('router', 'pc', 'a .10:51000', 'ok')] },
        { text: 'Efecto colateral: desde afuera **nadie puede iniciar** una conexión hacia tu casa si no hay una entrada en la tabla. No es un cortafuegos, pero ayuda.', focus: ['tel'] },
      ],
      quiz: [
        {
          q: '¿Qué hace el router con NAT cuando sale un paquete?',
          options: ['Lo cifra', 'Cambia la IP privada de origen por su IP pública y recuerda el cambio', 'Lo borra', 'Le cambia el destino'],
          answer: 1,
          why: 'Así muchos equipos comparten una IP pública y las respuestas vuelven al correcto.',
        },
      ],
      practice: {
        goal: 'Comparar tu IP privada con la pública que ve internet.',
        script: `${need('curl', 'ca-certificates')}
hostname -I 2>/dev/null || ip -brief addr
curl -s https://api.ipify.org; echo`,
        question: '¿Por qué las dos direcciones son distintas?',
        answer: 'La primera es privada, dentro de tu red; la segunda es la pública del router o de tu operador, gracias a NAT.',
      },
    },
    {
      id: 'dns',
      title: 'DNS: la guía telefónica de internet',
      summary: 'De un nombre a una dirección IP.',
      nodes: [
        N('tel', '📱', 'Tu teléfono', 40, 95),
        N('resolver', '🔁', 'Resolver', 135, 95, 'El servidor DNS que usas (el de tu operador, 1.1.1.1, 8.8.8.8). Guarda respuestas un tiempo.'),
        N('raiz', '🌳', 'Raíz', 260, 25, 'Sabe quién maneja cada terminación: .cl, .com, .org…'),
        N('tld', '🇨🇱', '.cl', 280, 95, 'Sabe qué servidores manejan cada dominio .cl.'),
        N('auto', '📒', 'ns.ejemplo.cl', 260, 165, 'El servidor autoritativo: tiene la respuesta oficial.'),
      ],
      links: [L('tel', 'resolver'), L('resolver', 'raiz'), L('resolver', 'tld'), L('resolver', 'auto')],
      steps: [
        { text: 'Escribes **ejemplo.cl**, pero la red necesita una IP. Tu teléfono le pregunta a su **resolver** DNS.', flow: [F('tel', 'resolver', '¿ejemplo.cl?')] },
        { text: 'Si no lo tiene guardado, pregunta a la **raíz**: «no sé, pero pregúntale a los de **.cl**».', flow: [F('resolver', 'raiz', '¿ejemplo.cl?'), F('raiz', 'resolver', 've a .cl', 'info')] },
        { text: 'Los de .cl responden: «ese dominio lo maneja **ns.ejemplo.cl**».', flow: [F('resolver', 'tld', '¿ejemplo.cl?'), F('tld', 'resolver', 've a ns.ejemplo.cl', 'info')] },
        { text: 'El servidor **autoritativo** da la respuesta oficial: **190.0.2.10**.', flow: [F('resolver', 'auto', '¿ejemplo.cl?'), F('auto', 'resolver', '190.0.2.10', 'ok')] },
        { text: 'El resolver te la entrega y la **guarda** el tiempo que indique el TTL. La próxima vez responde al instante.', flow: [F('resolver', 'tel', '190.0.2.10', 'ok')], state: { resolver: 'guardado 1 h' } },
        { text: 'El DNS clásico viaja **sin cifrar**: tu operador ve qué dominios consultas. DNS sobre HTTPS o TLS lo oculta.', focus: ['resolver'] },
      ],
      quiz: [
        {
          q: '¿Quién tiene la respuesta oficial de la IP de un dominio?',
          options: ['La raíz', 'Tu resolver', 'El servidor autoritativo del dominio', 'Tu router'],
          answer: 2,
          why: 'La raíz y el .cl solo indican a quién preguntar; el autoritativo tiene el dato.',
        },
      ],
      practice: {
        goal: 'Resolver nombres y seguir el camino completo desde la raíz.',
        script: `${need('dnsutils')}
dig +short example.com
dig example.com | grep -A2 "ANSWER SECTION"
dig +trace example.com | grep -E "^example|^com\\.|^\\.\\s" | head`,
        question: 'En la respuesta de `dig`, ¿qué indica el número antes de `IN A`?',
        answer: 'El TTL: cuántos segundos más se puede guardar esa respuesta antes de volver a preguntar.',
      },
    },
    {
      id: 'tcp',
      title: 'TCP y UDP',
      summary: 'Entrega confiable o entrega rápida.',
      nodes: [
        N('cli', '📱', 'Cliente', 45, 95),
        N('srv', '🖥️', 'Servidor', 275, 95),
        N('red', '☁️', 'Red', 160, 165, 'Los paquetes se pueden perder, duplicar o llegar desordenados.'),
      ],
      links: [L('cli', 'srv'), L('cli', 'red', undefined, true), L('red', 'srv', undefined, true)],
      steps: [
        { text: 'TCP abre la conexión con un **saludo de tres pasos**: SYN («¿hablamos?»)…', flow: [F('cli', 'srv', 'SYN', 'info')] },
        { text: '…SYN-ACK («sí, hablemos») y ACK («listo»). Recién ahí se envían datos.', flow: [F('srv', 'cli', 'SYN-ACK', 'info'), F('cli', 'srv', 'ACK', 'ok')], state: { cli: 'conectado', srv: 'conectado' } },
        { text: 'Cada trozo lleva un **número de secuencia** y el receptor confirma lo que recibió. Si un trozo se pierde, no llega su confirmación…', flow: [F('cli', 'srv', 'trozo 1', 'ok'), F('cli', 'red', 'trozo 2', 'bad'), F('srv', 'cli', 'recibí hasta 1', 'info')], state: { red: 'trozo 2 perdido' } },
        { text: '…y el emisor lo **reenvía**. TCP también reordena y frena si la red se satura. Resultado: llega todo, en orden. Lo usan la web, el correo y las descargas.', flow: [F('cli', 'srv', 'trozo 2 (otra vez)', 'ok')] },
        { text: '**UDP** no hace nada de eso: manda y no pregunta. Si algo se pierde, se pierde. A cambio es rápido: llamadas, videojuegos, transmisiones en vivo y DNS.', flow: [F('cli', 'srv', 'UDP 1'), F('cli', 'red', 'UDP 2', 'bad'), F('cli', 'srv', 'UDP 3')], state: { srv: 'llegaron 1 y 3' } },
      ],
      quiz: [
        {
          q: 'Para una videollamada, ¿por qué se prefiere UDP?',
          options: ['Porque cifra mejor', 'Porque es mejor perder un trozo que esperar a que se reenvíe y atrasar todo', 'Porque usa menos IP', 'Porque es más nuevo'],
          answer: 1,
          why: 'En vivo, un dato atrasado ya no sirve: mejor seguir sin él.',
        },
      ],
      practice: {
        goal: 'Medir cuánto tarda el saludo TCP y el resto de una conexión.',
        script: `${need('curl', 'ca-certificates')}
curl -o /dev/null -s -w "DNS %{time_namelookup}s · TCP %{time_connect}s · TLS %{time_appconnect}s · total %{time_total}s\\n" https://example.com`,
        question: '¿Por qué el tiempo de TLS es mayor que el de TCP?',
        answer: 'Los tiempos se acumulan: después del saludo TCP viene el saludo TLS, que necesita al menos otra ida y vuelta.',
      },
    },
    {
      id: 'http',
      title: 'HTTP: pedir una página',
      summary: 'Peticiones, respuestas, códigos y cookies.',
      nodes: [
        N('nav', '🌐', 'Navegador', 45, 95),
        N('srv', '🖥️', 'Servidor web', 275, 95),
        N('cookie', '🍪', 'Cookie', 160, 165, 'Un dato que el servidor te pide guardar y devolver en cada petición (por ejemplo, tu sesión).'),
      ],
      links: [L('nav', 'srv'), L('nav', 'cookie', undefined, true)],
      steps: [
        { text: 'HTTP es texto con forma fija. El navegador pide: `GET /noticias HTTP/1.1`, más **cabeceras** (qué idioma prefiere, qué navegador es…).', hide: ['cookie'], flow: [F('nav', 'srv', 'GET /noticias', 'info')] },
        { text: 'El servidor responde con un **código**: 200 (bien), 301 (se mudó), 404 (no existe), 500 (falló el servidor). Después, cabeceras y el **contenido**.', hide: ['cookie'], flow: [F('srv', 'nav', '200 OK + HTML', 'ok')] },
        { text: 'La página trae más cosas: imágenes, estilos, scripts. Cada una es otra petición (HTTP/2 y 3 las mandan juntas por una misma conexión).', hide: ['cookie'], flow: [F('nav', 'srv', 'GET /logo.png'), F('srv', 'nav', '200', 'ok'), F('nav', 'srv', 'GET /estilo.css'), F('srv', 'nav', '200', 'ok')] },
        { text: 'HTTP **no recuerda** nada entre una petición y otra. Para mantener tu sesión, el servidor te pide guardar una **cookie**…', flow: [F('srv', 'nav', 'Set-Cookie: sesion=7f…', 'info')], focus: ['cookie'], state: { cookie: 'sesion=7f…' } },
        { text: '…y el navegador la devuelve en cada petición. Quien robe esa cookie puede hacerse pasar por ti: por eso HTTPS es obligatorio en cualquier sitio con sesión.', flow: [F('nav', 'srv', 'GET /cuenta + cookie', 'secret'), F('srv', 'nav', 'tu cuenta', 'ok')] },
      ],
      quiz: [
        {
          q: '¿Qué significa un 404?',
          options: ['Todo bien', 'El recurso no existe', 'El servidor se cayó', 'Necesitas iniciar sesión'],
          answer: 1,
          why: 'Los 4xx son errores del lado del cliente: 404 = no encontrado. Los 5xx son fallas del servidor.',
        },
      ],
      practice: {
        goal: 'Hablar HTTP directamente y ver la respuesta completa.',
        script: `${need('curl', 'ca-certificates')}
curl -si https://example.com | head -15
curl -s -o /dev/null -w "%{http_code}\\n" https://example.com/no-existe`,
        question: '¿Qué código devuelve la segunda orden y por qué?',
        answer: 'Un 404 (o similar): esa ruta no existe en el servidor.',
      },
    },
    {
      id: 'dhcp',
      title: 'DHCP: recibir una IP al conectarte',
      summary: 'Descubrir, ofrecer, pedir y confirmar.',
      nodes: [
        N('tel', '📱', 'Teléfono nuevo', 45, 95, 'Todavía no tiene IP.'),
        N('router', '📡', 'Servidor DHCP', 275, 95, 'Normalmente es el mismo router. Presta direcciones por un tiempo.'),
        N('otro', '💻', 'Otro equipo', 160, 170),
      ],
      links: [L('tel', 'router'), L('tel', 'otro', undefined, true)],
      steps: [
        { text: 'Te conectas al Wi-Fi y tu teléfono **no tiene IP**. Grita a toda la red: «**¿hay algún servidor DHCP?**» (Discover).', flow: [F('tel', 'router', 'Discover', 'info'), F('tel', 'otro', 'Discover', 'info')], state: { tel: 'sin IP' } },
        { text: 'El router ofrece: «puedes usar **192.168.1.23**» (Offer).', flow: [F('router', 'tel', 'Offer .23', 'info')] },
        { text: 'El teléfono la pide formalmente (Request)…', flow: [F('tel', 'router', 'Request .23')] },
        { text: '…y el router confirma (Ack), junto con la máscara, la puerta de enlace y los servidores DNS. Son las 4 letras **DORA**.', flow: [F('router', 'tel', 'Ack + DNS + puerta', 'ok')], state: { tel: '192.168.1.23' } },
        { text: 'La IP es un **préstamo** por un tiempo (lease). Si un equipo falso responde primero, puede darte un DNS malicioso: es el ataque de **DHCP falso**.', focus: ['otro'] },
      ],
      quiz: [
        {
          q: '¿Qué te entrega DHCP además de la IP?',
          options: ['Tu contraseña de Wi-Fi', 'Máscara, puerta de enlace y servidores DNS', 'Un certificado', 'Nada más'],
          answer: 1,
          why: 'Con eso el equipo sabe su red, por dónde salir y a quién preguntar nombres.',
        },
      ],
      practice: {
        goal: 'Ver la configuración que recibiste.',
        script: `cat /etc/resolv.conf
ip route 2>/dev/null | head -3 || echo "sin acceso a las rutas"`,
        question: '¿De dónde salió el servidor DNS que aparece en `resolv.conf`?',
        answer: 'Normalmente lo entregó DHCP (o lo fijó Android) al conectarte a la red.',
      },
    },
  ],
};
