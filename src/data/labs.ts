/**
 * Laboratorios de la ruta de Ciberseguridad: ejercicios propios que se hacen en el Debian de la app, sin salir del teléfono. Debian
 * va sobre PRoot (sin root de verdad): nada de cortafuegos, redes virtuales ni captura de paquetes. Todo se practica sobre archivos
 * propios o sobre este mismo teléfono (127.0.0.1).
 */
export interface Lab {
  /** Identificador de la asignatura en la malla. */
  subject: string;
  title: string;
  goal: string;
  /** Órdenes de bash, en orden. Se pueden enviar a la terminal desde el bloque. */
  script: string;
  question: string;
  answer: string;
}

const start = (name: string) => `mkdir -p ~/lab/${name} && cd ~/lab/${name}`;

export const LABS: Lab[] = [
  {
    subject: 'conmut',
    title: 'Repartir una red en VLAN',
    goal: 'Dividir 192.168.10.0/24 en cuatro subredes, una por VLAN, y ver cuántos equipos caben en cada una.',
    script: `${start('vlan')}
cat > vlan.py <<'FIN'
import ipaddress
red = ipaddress.ip_network('192.168.10.0/24')
for nombre, sub in zip(['administracion', 'ventas', 'invitados', 'camaras'], red.subnets(new_prefix=26)):
    equipos = list(sub.hosts())
    print(f'{nombre:15} {sub}  puerta {equipos[0]}  equipos {len(equipos)}  difusion {sub.broadcast_address}')
FIN
python3 vlan.py`,
    question: 'Si «ventas» creciera a 80 equipos, ¿qué prefijo necesitaría?',
    answer: 'Un /25 (126 equipos útiles). Un /26 llega solo a 62.',
  },
  {
    subject: 'enrut',
    title: 'Elegir la ruta como un router',
    goal: 'Aplicar la regla del prefijo más largo a una tabla de rutas.',
    script: `${start('rutas')}
cat > rutas.py <<'FIN'
import ipaddress
tabla = {'0.0.0.0/0': 'internet', '10.0.0.0/8': 'enlace A', '10.20.0.0/16': 'enlace B', '10.20.30.0/24': 'enlace C'}
for destino in ['10.20.30.7', '10.20.99.1', '10.5.5.5', '8.8.8.8']:
    ip = ipaddress.ip_address(destino)
    validas = [ipaddress.ip_network(r) for r in tabla if ip in ipaddress.ip_network(r)]
    mejor = max(validas, key=lambda r: r.prefixlen)
    print(f'{destino:12} -> {tabla[str(mejor)]:9} ({mejor})')
FIN
python3 rutas.py`,
    question: '¿Por qué 10.20.30.7 no sale por «enlace A», si también coincide?',
    answer: 'Porque entre las rutas que coinciden gana la de prefijo más largo (/24 antes que /16 y /8).',
  },
  {
    subject: 'segredes',
    title: 'Ver qué muestra un servicio abierto',
    goal: 'Levantar un servidor en este teléfono y mirar lo que revela a quien se conecta.',
    script: `${start('servicio')}
echo 'hola' > index.html
python3 -m http.server 8099 --bind 127.0.0.1 >registro.txt 2>&1 &
SERVIDOR=$!
sleep 2
curl -sI http://127.0.0.1:8099/
kill $SERVIDOR
cat registro.txt`,
    question: '¿Qué cabecera ayuda a un atacante a buscar fallos conocidos, y cómo se evita?',
    answer: '«Server», que dice el programa y su versión. Se oculta o se reduce en la configuración del servidor y se mantiene actualizado.',
  },
  {
    subject: 'segbd',
    title: 'Inyección SQL y cómo se corta',
    goal: 'Entrar sin contraseña en una consulta mal hecha y arreglarla con parámetros.',
    script: `${start('sql')}
cat > login.py <<'FIN'
import sqlite3
db = sqlite3.connect(':memory:')
db.execute('create table u(nombre text, clave text)')
db.execute("insert into u values ('ana', 'secreta')")
ataque = "' or '1'='1"
mala = f"select nombre from u where nombre='ana' and clave='{ataque}'"
print('consulta que se ejecuta:', mala)
print('mal hecha :', db.execute(mala).fetchall())
print('con parametros:', db.execute('select nombre from u where nombre=? and clave=?', ('ana', ataque)).fetchall())
FIN
python3 login.py`,
    question: '¿Basta con quitar las comillas de lo que escribe el usuario?',
    answer: 'No. Hay muchas formas de saltarse un filtro; lo correcto son las consultas con parámetros y dar a la cuenta de la base solo los permisos que necesita.',
  },
  {
    subject: 'cripto',
    title: 'Huellas, cifrado y firma',
    goal: 'Distinguir comprobar (hash), ocultar (cifrar) y demostrar autoría (firmar).',
    script: `${start('cripto')}
echo 'transferir 100' > orden.txt
sha256sum orden.txt
openssl enc -aes-256-cbc -pbkdf2 -in orden.txt -out orden.cif -pass pass:practica
openssl enc -d -aes-256-cbc -pbkdf2 -in orden.cif -pass pass:practica
openssl genpkey -algorithm ed25519 -out privada.pem
openssl pkey -in privada.pem -pubout -out publica.pem
openssl pkeyutl -sign -inkey privada.pem -rawin -in orden.txt -out orden.firma
openssl pkeyutl -verify -pubin -inkey publica.pem -rawin -in orden.txt -sigfile orden.firma
echo 'transferir 900' > orden.txt
openssl pkeyutl -verify -pubin -inkey publica.pem -rawin -in orden.txt -sigfile orden.firma || echo 'La firma ya no vale: alguien cambio la orden'`,
    question: '¿Qué clave se comparte y cuál no?',
    answer: 'La pública se comparte para que otros verifiquen. La privada no sale nunca de tu equipo.',
  },
  {
    subject: 'cyberops',
    title: 'Buscar un ataque en un registro',
    goal: 'Encontrar fuerza bruta en un registro de accesos, como en un centro de seguridad.',
    script: `${start('registros')}
for i in $(seq 1 40); do echo "10:00:$i FALLO usuario=admin ip=203.0.113.9"; done > acceso.log
echo "10:01:00 OK usuario=admin ip=203.0.113.9" >> acceso.log
echo "10:02:00 FALLO usuario=ana ip=198.51.100.4" >> acceso.log
echo "10:02:09 OK usuario=ana ip=198.51.100.4" >> acceso.log
grep FALLO acceso.log | grep -o 'ip=.*' | sort | uniq -c | sort -rn
grep 'OK.*203.0.113.9' acceso.log`,
    question: '¿Qué es lo más grave del registro?',
    answer: 'Que tras 40 fallos hay un acceso correcto desde la misma IP: la cuenta «admin» probablemente cayó. Hay que bloquear, cambiar la clave y revisar qué hizo.',
  },
  {
    subject: 'forense',
    title: 'Cuidar una evidencia',
    goal: 'Sacar la huella antes de analizar y demostrar que la copia no cambió.',
    script: `${start('forense')}
printf 'cabecera\\0\\0usuario=intruso\\0clave=1234\\0fin' > evidencia.bin
sha256sum evidencia.bin > huella.txt
cp evidencia.bin copia.bin
grep -a -o '[a-z]*=[a-z0-9]*' copia.bin
sed 's/evidencia/copia/' huella.txt | sha256sum -c -`,
    question: '¿Por qué se analiza la copia y no el original?',
    answer: 'Para no alterar la evidencia: la huella del original debe seguir siendo la misma al presentarla (cadena de custodia).',
  },
  {
    subject: 'progseg',
    title: 'Un secreto que se quedó en git',
    goal: 'Ver que borrar una clave en un commit nuevo no la quita del historial.',
    script: `${start('secreto')}
rm -rf repo && git init -q repo && cd repo
git config user.name practica && git config user.email practica@example.invalid && git config core.createObject rename
echo 'CLAVE=esto-no-es-real-123' > .env && git add .env && git commit -qm 'agrega config'
git rm -q .env && git commit -qm 'borra la clave'
git log -p --all | grep 'CLAVE='`,
    question: '¿Qué hay que hacer si una clave real llegó a un repositorio?',
    answer: 'Revocarla y crear otra: reescribir el historial no basta, porque puede estar copiada.',
  },
  {
    subject: 'hardeningso',
    title: 'Permisos demasiado abiertos',
    goal: 'Encontrar archivos que cualquiera puede modificar y cerrarlos.',
    script: `${start('permisos')}
echo 'clave de la base' > secreto.conf && chmod 666 secreto.conf
echo 'echo respaldo' > respaldo.sh && chmod 777 respaldo.sh
find . -type f -perm -o+w -exec ls -l {} +
chmod 600 secreto.conf && chmod 750 respaldo.sh
find . -type f -perm -o+w | wc -l`,
    question: '¿Por qué es peligroso un script 777 que ejecuta el administrador?',
    answer: 'Cualquier usuario puede cambiarlo y su código se ejecutará con permisos de administrador.',
  },
];

export const labsFor = (subject: string) => LABS.filter((l) => l.subject === subject);

export const labText = (lab: Lab) => `${lab.goal}\n\n\`\`\`bash\n${lab.script}\n\`\`\`\n\n**Para pensar:** ${lab.question}`;
