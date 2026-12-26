import type { Course } from '@/lib/aprender/tipos';
import { F, L, N, need, start } from './arma';

const ana = (x = 45, y = 70) => N('ana', '👩', 'Ana', x, y, 'Quiere enviar un mensaje que solo Beto pueda leer.');
const beto = (x = 275, y = 70) => N('beto', '🧑', 'Beto', x, y, 'El destinatario.');
const eva = (x = 160, y = 160) => N('eva', '🕵️', 'Eva', x, y, 'Escucha todo lo que pasa por el camino (un Wi-Fi público, un proveedor, quien sea).');

export const CRIPTO: Course = {
  id: 'cripto',
  title: 'Secretos bien guardados',
  emoji: '🔐',
  subtitle: 'Criptografía de verdad, paso a paso: de César a HTTPS',
  web: 'secretos',
  subjects: ['cripto', 'essentials', 'webseg', 'progseg', 'segredes'],
  lessons: [
    {
      id: 'cesar',
      title: 'El cifrado César',
      summary: 'Correr las letras: el truco más antiguo y por qué ya no sirve.',
      widget: 'caesar',
      nodes: [ana(), beto(), eva(), N('clave', '🔑', 'Clave: 3', 160, 30, 'Cuántos lugares se corre cada letra. Ana y Beto la acordaron antes.')],
      links: [L('ana', 'beto'), L('ana', 'eva', undefined, true)],
      steps: [
        { text: 'Ana quiere mandarle **HOLA** a Beto. El problema: Eva ve todo lo que pasa por el camino.', focus: ['ana', 'eva'], hide: ['clave'], state: { ana: 'HOLA' } },
        { text: 'Se ponen de acuerdo en una **clave**: correr cada letra **3 lugares** en el abecedario. A→D, B→E, C→F…', focus: ['clave'] },
        { text: 'Ana cifra letra por letra: **H→K, O→R, L→O, A→D**. Lo que viaja es **KROD**.', flow: [F('ana', 'beto', 'KROD', 'secret')], state: { ana: 'KROD' } },
        { text: 'Eva lo ve pasar, pero «KROD» no le dice nada… a primera vista.', focus: ['eva'], flow: [F('ana', 'eva', 'KROD', 'bad')], state: { eva: '¿KROD?' } },
        { text: 'Beto corre cada letra **3 lugares hacia atrás** y lee **HOLA**. Cifrar y descifrar usan la misma clave.', focus: ['beto'], state: { beto: 'HOLA' } },
        {
          text: 'El problema es que solo hay **25 claves posibles**: Eva puede probarlas todas en un segundo. Y aunque no quiera probar, en español la **E** y la **A** son las letras más comunes: basta contar cuál se repite más. Pruébalo abajo con «Romper sin la clave».',
          focus: ['eva'],
          state: { eva: 'HOLA (rota)' },
        },
      ],
      quiz: [
        {
          q: '¿Por qué el César no protege nada hoy?',
          options: ['Porque solo cifra mayúsculas', 'Porque hay muy pocas claves y además las frecuencias de las letras lo delatan', 'Porque es demasiado lento', 'Porque necesita internet'],
          answer: 1,
          why: 'Con 25 claves se prueban todas al instante, y contar letras revela la clave sin probar nada.',
        },
      ],
      practice: {
        goal: 'Cifrar y descifrar con `tr`, que cambia unas letras por otras.',
        script: `${start('cesar')}
echo "HOLA MUNDO" | tr 'A-Z' 'D-ZA-C'
echo "KROD PXQGR" | tr 'D-ZA-C' 'A-Z'
# ROT13: correr 13 lugares
echo "Hola mundo" | tr 'A-Za-z' 'N-ZA-Mn-za-m'`,
        question: '¿Qué pasa si aplicas ROT13 dos veces seguidas?',
        answer: 'Vuelves al texto original: 13 + 13 = 26, la vuelta completa al abecedario.',
      },
    },
    {
      id: 'simetrica',
      title: 'Una sola llave: cifrado simétrico',
      summary: 'AES: lo que protege tus archivos, tu Wi-Fi y tus conversaciones.',
      nodes: [ana(45, 95), beto(275, 95), eva(), N('aes', '🔒', 'AES', 160, 95, 'Mezcla los bits del mensaje con la clave en 10 a 14 rondas. Es el cifrado simétrico más usado del mundo.'), N('clave', '🔑', 'Clave compartida', 160, 25, '128 o 256 bits al azar. Ana y Beto deben tener la misma.')],
      links: [L('ana', 'aes'), L('aes', 'beto'), L('clave', 'aes', undefined, true)],
      steps: [
        { text: 'Los cifrados modernos no corren letras: trabajan con **bits**. El más usado es **AES**, que mezcla el mensaje con una clave de 128 o 256 bits en muchas rondas.', focus: ['aes'] },
        { text: 'Ana mete su mensaje y la clave: sale algo que parece **ruido** puro.', flow: [F('ana', 'aes', 'mensaje', 'info'), F('aes', 'beto', '9f3a…c1', 'secret')], state: { ana: 'cifrando' } },
        { text: 'Beto usa **la misma clave** para deshacer la mezcla. Por eso se llama **simétrico**: una sola llave cierra y abre.', focus: ['beto', 'clave'], state: { beto: 'mensaje' } },
        { text: 'Con 256 bits hay 2²⁵⁶ claves posibles: un número de 78 cifras. Probarlas todas tardaría muchísimo más que la edad del universo.', focus: ['clave'] },
        { text: 'Eva solo ve ruido. Pero queda una pregunta: **¿cómo le hace llegar Ana la clave a Beto sin que Eva la vea?** Si la manda por el mismo camino, Eva la copia.', focus: ['eva'], flow: [F('ana', 'eva', 'clave', 'bad')], state: { eva: '¿y la clave?' } },
        { text: 'Ese es el **problema del reparto de claves**. Durante siglos se resolvió en persona. La siguiente lección muestra la idea de 1976 que lo cambió todo.' },
      ],
      quiz: [
        {
          q: 'En el cifrado simétrico…',
          options: ['Cada uno tiene una clave distinta', 'La misma clave sirve para cifrar y descifrar', 'No hace falta clave', 'Solo se puede cifrar texto'],
          answer: 1,
          why: 'Simétrico = la misma llave en los dos sentidos. Por eso hay que compartirla de forma segura.',
        },
      ],
      practice: {
        goal: 'Cifrar un archivo con AES-256 y comprobar que sin la clave no se lee.',
        script: `${need('openssl')}
${start('aes')}
echo "Mi secreto de prueba" > nota.txt
openssl enc -aes-256-cbc -pbkdf2 -in nota.txt -out nota.bin -pass pass:clave-larga-123
od -An -tx1 nota.bin | head -3
openssl enc -d -aes-256-cbc -pbkdf2 -in nota.bin -pass pass:clave-larga-123
openssl enc -d -aes-256-cbc -pbkdf2 -in nota.bin -pass pass:otra-clave`,
        question: '¿Qué pasa con la última orden, que usa otra clave?',
        answer: 'Falla («bad decrypt») o devuelve basura: sin la clave exacta no se recupera el texto.',
      },
    },
    {
      id: 'dh',
      title: 'Diffie-Hellman: un secreto a la vista de todos',
      summary: 'Ponerse de acuerdo en una clave sin enviarla nunca.',
      widget: 'dh',
      nodes: [ana(), beto(), eva(), N('publico', '📢', 'Público', 160, 30, 'Lo que todos ven, incluida Eva: el primo p y la base g.')],
      links: [L('ana', 'beto'), L('publico', 'ana', undefined, true), L('publico', 'beto', undefined, true)],
      steps: [
        { text: 'Ana y Beto anuncian **en público** dos números: un primo **p = 23** y una base **g = 5**. Eva también los ve.', focus: ['publico'], state: { publico: 'p = 23 · g = 5' } },
        { text: 'Cada uno elige un número **secreto** que nunca va a enviar: Ana **a = 6**, Beto **b = 15**.', focus: ['ana', 'beto'], state: { ana: 'a = 6 🤫', beto: 'b = 15 🤫' } },
        { text: 'Ana calcula 5⁶ mod 23 = **8** y lo envía. Beto calcula 5¹⁵ mod 23 = **19** y lo envía. («mod 23» es el resto de dividir por 23.)', flow: [F('ana', 'beto', '8', 'info'), F('beto', 'ana', '19', 'info')], state: { eva: 've 8 y 19' } },
        { text: 'Ana eleva lo que recibió a **su** secreto: 19⁶ mod 23 = **2**. Beto hace lo mismo: 8¹⁵ mod 23 = **2**. ¡Llegan al mismo número sin haberlo enviado!', focus: ['ana', 'beto'], state: { ana: 'secreto: 2', beto: 'secreto: 2' } },
        {
          text: 'Eva vio 23, 5, 8 y 19. Para llegar al 2 tendría que averiguar **a** o **b**: el «problema del logaritmo discreto». Con 23 se adivina; con primos de 2048 bits no lo resuelve ningún computador actual.',
          focus: ['eva'],
          state: { eva: '23, 5, 8, 19… ¿?' },
        },
        { text: 'Ese número compartido se usa como **clave de AES**. Así se abre cada conexión HTTPS que haces: lo verás en la lección 7.' },
      ],
      quiz: [
        {
          q: '¿Qué viaja por la red en Diffie-Hellman?',
          options: ['Los secretos a y b', 'El secreto final compartido', 'p, g y los resultados públicos (8 y 19)', 'Nada en absoluto'],
          answer: 2,
          why: 'Los secretos y el resultado final nunca se envían: cada uno los calcula por su lado.',
        },
      ],
      practice: {
        goal: 'Repetir las cuentas de la lección y probar con tus propios secretos.',
        script: `${need('python3')}
python3 -c "p,g=23,5; a,b=6,15; A,B=pow(g,a,p),pow(g,b,p); print('Ana envía',A,'· Beto envía',B); print('Ana llega a',pow(B,a,p),'· Beto llega a',pow(A,b,p))"`,
        question: 'Cambia a y b por otros números. ¿Siempre llegan al mismo secreto?',
        answer: 'Sí: (gᵇ)ᵃ y (gᵃ)ᵇ son el mismo número, gᵃᵇ, aunque cada uno lo calcule distinto.',
      },
    },
    {
      id: 'rsa',
      title: 'RSA: un candado que cualquiera puede cerrar',
      summary: 'Clave pública y clave privada.',
      widget: 'rsa',
      nodes: [
        ana(45, 95),
        beto(275, 95),
        eva(),
        N('publica', '🔓', 'Clave pública', 160, 30, 'Como un candado abierto: cualquiera puede cerrarlo, pero solo la clave privada lo abre.'),
        N('privada', '🗝️', 'Clave privada', 275, 165, 'Nunca sale del equipo de Beto.'),
      ],
      links: [L('ana', 'beto'), L('publica', 'ana', undefined, true), L('beto', 'privada')],
      steps: [
        { text: 'Beto genera **dos claves** relacionadas: una **pública** (un candado abierto) y una **privada** (la única llave que lo abre).', focus: ['beto', 'publica', 'privada'] },
        { text: 'Reparte el candado a todo el mundo, incluso a Eva. No pasa nada: el candado solo sirve para **cerrar**.', flow: [F('beto', 'ana', 'candado', 'info'), F('beto', 'eva', 'candado', 'info')] },
        { text: 'Ana cierra su mensaje con el candado de Beto. Con números de juguete: m = 65 → 65⁷ mod 3233 = **1317**.', flow: [F('ana', 'beto', '1317', 'secret')], state: { ana: 'm = 65' } },
        { text: 'Eva tiene el candado y el 1317, pero para abrir necesitaría descomponer **3233 = 61 × 53**. Con números de 600 cifras, nadie sabe hacerlo en un tiempo razonable.', focus: ['eva'], state: { eva: '1317 → ¿?' } },
        { text: 'Beto abre con su llave privada: 1317¹⁷⁸³ mod 3233 = **65**. El mensaje original.', focus: ['beto', 'privada'], state: { beto: '65 ✓' } },
        { text: 'También funciona al revés: lo que Beto «cierra» con su **privada** cualquiera lo abre con la pública. Eso prueba que fue Beto: es una **firma digital**.', focus: ['privada', 'publica'] },
      ],
      quiz: [
        {
          q: 'Ana quiere mandarle algo secreto a Beto con RSA. ¿Qué clave usa?',
          options: ['La privada de Ana', 'La pública de Beto', 'La privada de Beto', 'Ninguna'],
          answer: 1,
          why: 'Se cifra con la pública del destinatario, y solo su privada lo descifra.',
        },
        {
          q: '¿En qué se apoya la seguridad de RSA?',
          options: ['En que la clave pública es secreta', 'En lo difícil que es descomponer un número enorme en sus dos primos', 'En que el mensaje es corto', 'En usar contraseñas largas'],
          answer: 1,
          why: 'Si alguien separa n en p × q, puede calcular la privada. Con primos enormes no es posible hoy.',
        },
      ],
      practice: {
        goal: 'Crear un par de claves RSA de verdad y cifrar con la pública.',
        script: `${need('openssl')}
${start('rsa')}
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out privada.pem
openssl pkey -in privada.pem -pubout -out publica.pem
cat publica.pem
echo "hola Beto" | openssl pkeyutl -encrypt -pubin -inkey publica.pem -out mensaje.bin
openssl pkeyutl -decrypt -inkey privada.pem -in mensaje.bin`,
        question: '¿Por qué se puede mostrar `publica.pem` sin miedo pero no `privada.pem`?',
        answer: 'Con la pública solo se cifra o se verifica; con la privada se descifra y se firma en tu nombre.',
      },
    },
    {
      id: 'hash',
      title: 'Huellas digitales: funciones hash',
      summary: 'Un resumen corto, único y de un solo sentido.',
      widget: 'hash',
      nodes: [
        N('archivo', '📄', 'Archivo', 45, 70, 'Puede ser una palabra o una película de 4 GB.'),
        N('sha', '⚙️', 'SHA-256', 160, 70, 'Una función pública: cualquiera la puede calcular.'),
        N('huella', '🔖', 'Huella', 275, 70, 'Siempre 64 caracteres hexadecimales (256 bits).'),
        N('cambio', '✏️', 'Una letra distinta', 45, 160),
        N('huella2', '🔖', 'Otra huella', 275, 160),
      ],
      links: [L('archivo', 'sha'), L('sha', 'huella'), L('cambio', 'sha', undefined, true), L('sha', 'huella2', undefined, true)],
      steps: [
        { text: 'Una **función hash** toma cualquier cosa y devuelve una huella de tamaño fijo. SHA-256 da siempre **64 caracteres**, sea una palabra o una película.', hide: ['cambio', 'huella2'], flow: [F('archivo', 'sha', 'hola'), F('sha', 'huella', 'b221d9…', 'info')], state: { huella: 'b221d9dbb083…' } },
        { text: 'Es de **un solo sentido**: con la huella no se puede reconstruir el archivo. Es como reconocer a alguien por la huella del dedo: no te dice cómo es la persona.', hide: ['cambio', 'huella2'], focus: ['huella'] },
        { text: 'La misma entrada da **siempre** la misma huella. Por eso las descargas publican su SHA-256: si el tuyo coincide, el archivo llegó intacto.', hide: ['cambio', 'huella2'], focus: ['archivo', 'huella'] },
        { text: 'Cambia **una sola letra** («hola» → «Hola») y la huella cambia por completo: más o menos la mitad de los bits. Es el **efecto avalancha**.', flow: [F('cambio', 'sha', 'Hola'), F('sha', 'huella2', 'e633f4…', 'bad')], state: { huella2: 'e633f4fc79ba…' } },
        { text: 'Y debe ser prácticamente imposible encontrar dos entradas con la misma huella (una **colisión**). MD5 y SHA-1 ya cayeron; SHA-256 sigue firme.', focus: ['huella', 'huella2'] },
      ],
      quiz: [
        {
          q: 'Descargas un archivo y su SHA-256 no coincide con el publicado. ¿Qué significa?',
          options: ['Nada, es normal', 'El archivo cambió: se corrompió o alguien lo alteró', 'Que tu teléfono es lento', 'Que el sitio no tiene HTTPS'],
          answer: 1,
          why: 'Cualquier cambio, por mínimo que sea, produce otra huella.',
        },
      ],
      practice: {
        goal: 'Calcular huellas con `sha256sum` y ver el efecto avalancha.',
        script: `echo -n "hola" | sha256sum
echo -n "Hola" | sha256sum
echo "hola" | sha256sum
sha256sum /etc/os-release`,
        question: '¿Por qué la tercera línea da distinto que la primera si las dos dicen «hola»?',
        answer: 'Sin `-n`, `echo` agrega un salto de línea al final: la entrada es otra y la huella cambia entera.',
      },
    },
    {
      id: 'firmas',
      title: 'Firmas y certificados',
      summary: 'Cómo sabe tu navegador que el banco es el banco.',
      nodes: [
        N('sitio', '🏦', 'banco.cl', 45, 70, 'Tiene su clave privada y un certificado.'),
        N('ca', '🏛️', 'Autoridad (CA)', 160, 25, 'Una entidad que comprueba quién controla el dominio y firma certificados.'),
        N('cert', '📜', 'Certificado', 160, 115, '«Esta clave pública pertenece a banco.cl, válido hasta…», firmado por la CA.'),
        N('nav', '🌐', 'Tu navegador', 275, 70),
        N('raices', '📚', 'CA de confianza', 275, 165, 'El sistema trae de fábrica las claves públicas de unas cien CA raíz.'),
      ],
      links: [L('ca', 'cert', 'firma'), L('sitio', 'nav'), L('raices', 'nav', undefined, true), L('cert', 'sitio', undefined, true)],
      steps: [
        { text: '**Firmar** es calcular la huella del documento y cifrarla con la **clave privada**. Cualquiera puede comprobarla con la pública: si cuadra, nadie lo alteró y lo firmó el dueño.', focus: ['sitio'] },
        { text: 'Pero cuando entras a banco.cl, ¿cómo sabes que esa clave pública es del banco y no de un impostor? Hace falta alguien que lo garantice: una **Autoridad Certificadora**.', focus: ['ca'] },
        { text: 'La CA comprueba que el banco controla el dominio y firma un **certificado**: «esta clave pública es de banco.cl, válido hasta tal fecha».', flow: [F('ca', 'cert', 'firma', 'ok'), F('cert', 'sitio', 'certificado')] },
        { text: 'Al conectarte, el sitio te manda su certificado.', flow: [F('sitio', 'nav', 'certificado', 'info')] },
        { text: 'Tu navegador ya trae las claves de las CA de confianza. Con ellas comprueba la firma, el nombre y la fecha. Si algo no cuadra, aparece la **advertencia roja**: no la ignores.', flow: [F('raices', 'nav', 'verificar', 'ok')], state: { nav: 'candado ✓' } },
      ],
      quiz: [
        {
          q: '¿Qué garantiza el certificado de un sitio?',
          options: ['Que el sitio es honesto', 'Que esa clave pública pertenece a ese dominio', 'Que no tiene virus', 'Que es rápido'],
          answer: 1,
          why: 'Un sitio de estafa también puede tener certificado válido: el candado dice «hablas con ese dominio», no «es de fiar».',
        },
      ],
      practice: {
        goal: 'Ver el certificado real de un sitio: a quién pertenece, quién lo firmó y cuándo vence.',
        script: `${need('openssl', 'ca-certificates')}
openssl s_client -connect example.com:443 -servername example.com </dev/null 2>/dev/null | openssl x509 -noout -subject -issuer -dates`,
        question: '¿Qué indica la línea `issuer`?',
        answer: 'La autoridad que firmó el certificado. Tu sistema confía en ella porque su clave raíz viene instalada.',
      },
    },
    {
      id: 'tls',
      title: 'HTTPS por dentro',
      summary: 'Todo lo anterior junto, en cada página que abres.',
      nodes: [
        N('tel', '📱', 'Tu teléfono', 45, 95),
        N('srv', '🖥️', 'Servidor', 275, 95, 'Tiene un certificado y su clave privada.'),
        N('wifi', '📶', 'Wi-Fi público', 160, 165, 'Ve pasar todos los paquetes.'),
        N('sesion', '🔒', 'Claves de sesión', 160, 30, 'Salen del secreto de Diffie-Hellman. Duran solo esta conexión.'),
      ],
      links: [L('tel', 'srv'), L('tel', 'wifi', undefined, true), L('wifi', 'srv', undefined, true)],
      steps: [
        { text: '**Hola del cliente**: tu teléfono saluda, dice qué cifrados conoce y manda su mitad de Diffie-Hellman.', hide: ['sesion'], flow: [F('tel', 'srv', 'hola + DH', 'info')] },
        { text: '**Hola del servidor**: responde con su mitad de Diffie-Hellman, su **certificado** y una **firma** que prueba que tiene la clave privada.', hide: ['sesion'], flow: [F('srv', 'tel', 'DH + cert. + firma', 'info')] },
        { text: 'El teléfono verifica el certificado (lección 6). Si es válido, los dos calculan el mismo secreto (lección 3) y de él sacan **claves AES** (lección 2).', focus: ['sesion'], state: { tel: 'certificado ✓' } },
        { text: 'Desde aquí todo viaja cifrado: la dirección exacta, las contraseñas, las cookies, la página.', flow: [F('tel', 'srv', 'GET /cuenta', 'secret'), F('srv', 'tel', 'página', 'secret')] },
        { text: 'En el Wi-Fi público pueden ver **a qué dominio** te conectas y cuánto se transfiere, pero no el contenido. Y como las claves cambian en cada conexión, robar la privada mañana no descifra lo de hoy (**secreto hacia adelante**).', focus: ['wifi'], state: { wifi: 've: banco.cl, 40 KB' } },
      ],
      quiz: [
        {
          q: 'En HTTPS, ¿qué cifrado protege la mayor parte de los datos?',
          options: ['RSA', 'Simétrico (AES o ChaCha20) con claves de esa sesión', 'César', 'Ninguno'],
          answer: 1,
          why: 'El cifrado asimétrico solo se usa al principio; lo demás va con cifrado simétrico, que es mucho más rápido.',
        },
      ],
      practice: {
        goal: 'Ver el saludo TLS real de una conexión HTTPS.',
        script: `${need('curl', 'ca-certificates')}
curl -sv https://example.com -o /dev/null 2>&1 | grep -E "SSL connection|TLS|subject|issuer|ALPN"`,
        question: '¿Qué versión de TLS y qué cifrado se acordaron?',
        answer: 'Aparece en la línea «SSL connection using…»: hoy lo normal es TLSv1.3 con AES-GCM o ChaCha20.',
      },
    },
    {
      id: 'contrasenas',
      title: 'Contraseñas que aguantan',
      summary: 'Cómo se guardan, cómo se rompen y qué las hace fuertes.',
      widget: 'password',
      nodes: [
        N('tu', '🙂', 'Tú', 45, 95),
        N('sitio', '🌐', 'Sitio', 160, 95),
        N('bd', '🗄️', 'Base de datos', 275, 95, 'Guarda sal + huella, nunca la contraseña.'),
        N('atacante', '🏴‍☠️', 'Atacante', 275, 165),
        N('gestor', '🗝️', 'Gestor de claves', 45, 25, 'Inventa y recuerda una clave larga distinta por sitio.'),
      ],
      links: [L('tu', 'sitio'), L('sitio', 'bd'), L('bd', 'atacante', undefined, true), L('gestor', 'tu', undefined, true)],
      steps: [
        { text: 'Al registrarte, un sitio bien hecho **no guarda tu contraseña**: guarda su huella con un algoritmo lento (bcrypt, scrypt o Argon2).', hide: ['atacante', 'gestor'], flow: [F('tu', 'sitio', 'contraseña', 'secret'), F('sitio', 'bd', 'sal + huella', 'ok')] },
        { text: 'La **sal** es un valor al azar distinto para cada usuario. Así, dos personas con la misma clave tienen huellas distintas y no sirven las tablas precalculadas.', hide: ['atacante', 'gestor'], focus: ['bd'], state: { bd: 'sal: 7f2a…' } },
        { text: 'Si roban la base, el atacante prueba millones de contraseñas por segundo contra las huellas: primero las más usadas, después palabras y combinaciones.', hide: ['gestor'], flow: [F('bd', 'atacante', 'filtración', 'bad')], state: { atacante: 'probando…' } },
        { text: 'Lo que más pesa es el **largo**: cada carácter extra multiplica las combinaciones. Cuatro palabras al azar ganan a «P@ssw0rd».', focus: ['atacante'] },
        { text: 'Como las filtraciones pasan, usa **una clave distinta por sitio** (un gestor las recuerda por ti) y activa el **segundo factor**.', focus: ['gestor'] },
      ],
      quiz: [
        {
          q: '¿Qué hace más difícil romper una contraseña por fuerza bruta?',
          options: ['Cambiar una letra por un número', 'Que sea más larga', 'Escribirla en mayúsculas', 'Usar tu fecha de nacimiento'],
          answer: 1,
          why: 'Cada carácter extra multiplica las combinaciones; los cambios previsibles (a→@) los prueban primero.',
        },
      ],
      practice: {
        goal: 'Generar una clave al azar y ver cómo se guarda con sal.',
        script: `${need('openssl')}
head -c 18 /dev/urandom | base64
openssl passwd -6 -salt sal1 "MiClave"
openssl passwd -6 -salt sal2 "MiClave"`,
        question: '¿Por qué las dos últimas huellas salen distintas si la clave es la misma?',
        answer: 'Porque la sal es distinta: es justo lo que impide reconocer claves repetidas en una base filtrada.',
      },
    },
  ],
};
