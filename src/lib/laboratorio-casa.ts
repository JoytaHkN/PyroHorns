/**
 * P066: «Laboratorio en casa» — guía premium de 6 etapas para montar en un PC propio (Proxmox VE) una red aislada
 * con Kali, un objetivo vulnerable y Wazuh, y ejercicios de defensor con detección real.
 *
 * Licencias: Proxmox VE (AGPL-3.0) y Wazuh (GPL-2.0) solo se enlazan y se instalan desde sus fuentes oficiales en el PC del usuario;
 * Metasploitable 2 (Rapid7, sin licencia clara) solo se enlaza; DVWA (GPL-3.0) se clona desde su repo oficial en el PC del usuario;
 * OWASP Juice Shop (MIT). Nada de esto viaja en el APK. Textos, scripts y reglas locales son propios.
 * Datos: solo IPs privadas de documentación de este laboratorio (10.10.0.x), usuario msfadmin (el que trae de fábrica Metasploitable 2
 * y publica Rapid7 en su ficha) y contraseñas falsas a propósito. Lógica pura (sin React Native ni Expo).
 */

export const LAB_GUIA_ID = 'laboratorio-casa';

export type ObjetivoId = 'metasploitable' | 'dvwa' | 'juice';
export type PerfilRamId = 'video' | 'ahorro' | 'doble';

export interface ObjetivoInfo {
  id: ObjetivoId;
  nombre: string;
  corto: string;
  emoji: string;
  licencia: string;
  ramGb: number;
  discoGb: number;
  webUrl: (ipObjetivo: string) => string;
  webNota: string;
  descripcion: string;
}

export const OBJETIVOS: Record<ObjetivoId, ObjetivoInfo> = {
  metasploitable: {
    id: 'metasploitable',
    nombre: 'Metasploitable 2',
    corto: 'Metasploitable 2',
    emoji: '🎯',
    licencia: 'Descarga oficial de Rapid7 (sin licencia libre clara): solo te enlazamos la página oficial; se descarga en tu PC.',
    ramGb: 1,
    discoGb: 10,
    webUrl: (ip) => `http://${ip}/dvwa/`,
    webNota: 'Ya trae DVWA y otras webs de práctica dentro de su propio Apache (http://10.10.0.20/dvwa/).',
    descripcion: 'Una máquina vieja hecha a propósito para aprender: trae FTP (vsftpd), SSH, Telnet, Apache y varias webs vulnerables. Es la del video.',
  },
  dvwa: {
    id: 'dvwa',
    nombre: 'DVWA',
    corto: 'DVWA',
    emoji: '🌐',
    licencia: 'GPL-3.0 (digininja/DVWA): se clona o se baja en tu PC del laboratorio; nada se empaqueta en PyroHorns.',
    ramGb: 2,
    discoGb: 20,
    webUrl: (ip) => `http://${ip}/`,
    webNota: 'Web PHP + MySQL de vulnerabilidades clásicas con niveles de seguridad (Low, Medium…). También la trae ya instalada Metasploitable 2 en /dvwa/.',
    descripcion: 'La clásica web de entrenamiento (Damn Vulnerable Web Application), para practicar inyección SQL, fuerza bruta web y XSS.',
  },
  juice: {
    id: 'juice',
    nombre: 'OWASP Juice Shop',
    corto: 'Juice Shop',
    emoji: '🧃',
    licencia: 'MIT (juice-shop/juice-shop): imagen oficial bkimminich/juice-shop, referencia v20.5.0.',
    ramGb: 2,
    discoGb: 20,
    webUrl: (ip) => `http://${ip}:3000/`,
    webNota: 'App moderna (Node.js + Angular) en el puerto 3000, pensada para fallos actuales (API, JWT, lógica de negocio).',
    descripcion: 'La web vulnerable moderna del OWASP: un supermercado online completo donde practicar fallos de aplicaciones de hoy.',
  },
};

export interface RedLab {
  puente: string;
  kaliIp: string;
  objetivoIp: string;
  wazuhIp: string;
}

export const RED_LAB: RedLab = {
  puente: 'vmbr1',
  kaliIp: '10.10.0.10',
  objetivoIp: '10.10.0.20',
  wazuhIp: '10.10.0.30',
};

export interface NodoDiagrama {
  id: 'kali' | 'objetivo' | 'wazuh';
  titulo: string;
  ip: string;
  queHace: string;
  conQuien: string;
  limite: string;
  color: string;
}

export function nodosDiagrama(objetivo: ObjetivoId): NodoDiagrama[] {
  const o = OBJETIVOS[objetivo];
  return [
    {
      id: 'kali',
      titulo: '🐉 Kali Linux',
      ip: RED_LAB.kaliIp,
      queHace: 'Tu puesto de analista: desde aquí lanzas las pruebas (nmap, curl…) contra tu propio objetivo.',
      conQuien: `Solo habla con ${o.corto} (${RED_LAB.objetivoIp}) y con ${RED_LAB.wazuhIp} dentro de ${RED_LAB.puente}.`,
      limite: 'Una sola tarjeta de red, en vmbr1 y SIN puerta de enlace (gateway vacío): no puede salir a internet.',
      color: '#5aa9ff',
    },
    {
      id: 'objetivo',
      titulo: `${o.emoji} ${o.nombre}`,
      ip: RED_LAB.objetivoIp,
      queHace: 'La víctima a propósito. Tiene servicios vulnerables conocidos para que practiques y Wazuh aprenda a detectarlos.',
      conQuien: `Recibe tus pruebas desde Kali y manda sus registros (syslog UDP 514, y sus access.log) a Wazuh (${RED_LAB.wazuhIp}).`,
      limite: 'Solo en vmbr1, sin gateway. Su Internet se corta en cuanto terminas de instalarla.',
      color: '#ef5b5b',
    },
    {
      id: 'wazuh',
      titulo: '🛡 Wazuh',
      ip: RED_LAB.wazuhIp,
      queHace: 'Tu monitor defensor (SIEM/XDR): recibe los registros del laboratorio, los compara con sus reglas y levanta alertas.',
      conQuien: `Escucha syslog en ${RED_LAB.wazuhIp}:514 UDP (solo 10.10.0.0/24). Para ver el tablero desde el teléfono puede tener una 2.ª tarjeta en tu red de casa (vmbr0), con el reenvío IP desactivado.`,
      limite: 'Recibe en vmbr1; la 2.ª tarjeta es solo para abrir el tablero web. Nunca pongas gateway en su interfaz de vmbr1.',
      color: '#a98bff',
    },
  ];
}

// ---------------------------------------------------------------------------
// Cálculo de RAM
// ---------------------------------------------------------------------------

export const RAM_OPCIONES = [8, 12, 16, 24, 32, 64] as const;

export interface PerfilRam {
  id: PerfilRamId;
  nombre: string;
  detalle: string;
  proxmox: number;
  kali: number;
  objetivoExtra: number; // suma de objetivos adicionales (perfil doble)
  wazuh: number;
}

export const PERFILES_RAM: PerfilRam[] = [
  {
    id: 'video',
    nombre: 'Completo (como el video)',
    detalle: 'Wazuh entero con su tablero web (8 GB). Recomendado con 16 GB o más.',
    proxmox: 2,
    kali: 4,
    objetivoExtra: 0,
    wazuh: 8,
  },
  {
    id: 'ahorro',
    nombre: 'PC justo (8–12 GB)',
    detalle: 'Recorta Proxmox (1 GB) y Kali (2 GB) y deja 4 GB a Wazuh. Va justo: pensado para alertas, con paciencia al abrir el tablero.',
    proxmox: 1,
    kali: 2,
    objetivoExtra: 0,
    wazuh: 4,
  },
  {
    id: 'doble',
    nombre: 'Dos objetivos a la vez',
    detalle: 'Metasploitable 2 y además una web moderna (DVWA o Juice Shop) encendida a la vez, con Wazuh entero.',
    proxmox: 2,
    kali: 4,
    objetivoExtra: 2,
    wazuh: 8,
  },
];

export interface CalculoRam {
  partes: { nombre: string; gb: number; color: string }[];
  ramGb: number;
  usadoGb: number;
  libreGb: number;
  estado: 'holgado' | 'justo' | 'no-cabe';
  mensaje: string;
}

export function calcularRam(ramGb: number, perfilId: PerfilRamId, objetivoId: ObjetivoId = 'metasploitable'): CalculoRam {
  const p = PERFILES_RAM.find((x) => x.id === perfilId) ?? PERFILES_RAM[0]!;
  const objGb = OBJETIVOS[objetivoId].ramGb;
  const partes = [
    { nombre: 'Proxmox', gb: p.proxmox, color: '#8a8580' },
    { nombre: 'Kali', gb: p.kali, color: '#5aa9ff' },
    { nombre: OBJETIVOS[objetivoId].corto, gb: objGb, color: '#ef5b5b' },
  ];
  if (p.objetivoExtra > 0) partes.push({ nombre: '2.º objetivo', gb: p.objetivoExtra, color: '#f5b942' });
  partes.push({ nombre: 'Wazuh', gb: p.wazuh, color: '#a98bff' });
  const usadoGb = partes.reduce((a, x) => a + x.gb, 0);
  const libreGb = ramGb - usadoGb;
  const partesConLibre = libreGb > 0 ? [...partes, { nombre: 'Libre para el PC', gb: libreGb, color: '#c4beb8' }] : partes;

  let estado: CalculoRam['estado'] = 'holgado';
  let mensaje = '';
  if (libreGb < 0) {
    estado = 'no-cabe';
    const faltan = -libreGb;
    if (perfilId === 'video' || perfilId === 'doble') {
      mensaje = `Faltan ${faltan} GB para encender todo a la vez. Prueba el perfil «PC justo» o sube RAM cuando puedas.`;
    } else {
      mensaje = `Faltan ${faltan} GB incluso en modo ahorro. Enciende Kali y el objetivo para practicar, y deja Wazuh apagado (puedes revisar sus alertas más tarde con 16 GB).`;
    }
  } else if (libreGb < 2 || p.wazuh <= 4) {
    estado = 'justo';
    mensaje =
      p.wazuh <= 4
        ? `Cabe (${libreGb} GB libres), pero Wazuh con 4 GB va justo: dale 30–60 segundos más al abrir el tablero y apaga Kali mientras lees alertas si el PC se atasca.`
        : `Cabe justo (${libreGb === 1 ? 'queda 1 GB libre' : `quedan ${libreGb} GB libres`}). Cierra programas pesados en el PC. Con ${ramGb + 16} GB irías sobrado.`;
  } else if (p.objetivoExtra === 0 && libreGb >= 6) {
    mensaje = `✓ Cabe con holgura (${libreGb} GB libres). Con ese margen podrías encender además un segundo objetivo.`;
  } else {
    mensaje = `✓ Cabe bien (${libreGb} GB libres).`;
  }
  return { partes: partesConLibre, ramGb, usadoGb, libreGb, estado, mensaje };
}

// ---------------------------------------------------------------------------
// Permisos y token de Proxmox (usuario limitado, clave cifrada en el teléfono — S5)
// ---------------------------------------------------------------------------

export { PVE_ROL, PVE_USUARIO, PVE_TOKEN_NOMBRE, PVE_TOKEN_COMPLETO, PVE_PRIVILEGIOS } from './proxmox';
import { PVE_ROL, PVE_USUARIO, PVE_TOKEN_NOMBRE, PVE_PRIVILEGIOS } from './proxmox';

export const PVE_COMANDOS_USUARIO = [
  `pveum user add ${PVE_USUARIO} --comment "Panel laboratorio PyroHorns"`,
  `pveum role add ${PVE_ROL} --privs "${PVE_PRIVILEGIOS}"`,
  `pveum acl modify /vms -user ${PVE_USUARIO} -role ${PVE_ROL}`,
  `pveum user token add ${PVE_USUARIO} ${PVE_TOKEN_NOMBRE} --privsep 0`,
].join('\n');

export const PVE_PAGINA_TOKEN =
  'Se abre una ventana con «Token Value» (un código largo tipo 9f8e…). Cópialo en ese momento: Proxmox solo lo muestra una vez. ' +
  'Ese valor y el identificador completo (pyro-lab@pve!telefono) son lo que pegas en «Tus máquinas».';

// ---------------------------------------------------------------------------
// Guía de 6 etapas (datos estructurados para pintar con pasos.tsx)
// ---------------------------------------------------------------------------

export interface ComandoGuia {
  etiqueta?: string;
  texto: string;
  nota?: string;
}

export interface SubPasoLab {
  id: string;
  titulo: string;
  texto?: string;
  comandos?: ComandoGuia[];
  enlaces?: { etiqueta: string; url: string }[];
  aviso?: string;
}

export interface EtapaLab {
  n: number;
  titulo: string;
  corto: string;
  detalle: string;
}

export const ETAPAS_LAB: EtapaLab[] = [
  { n: 1, titulo: 'Proxmox en el PC viejo', corto: 'Proxmox', detalle: 'El sistema que sostiene el laboratorio' },
  { n: 2, titulo: 'El puente cerrado (vmbr1)', corto: 'Puente', detalle: 'Una red interna sin cable a internet' },
  { n: 3, titulo: 'Kali Linux, tu puesto', corto: 'Kali', detalle: '10.10.0.10 · herramientas de prueba' },
  { n: 4, titulo: 'Tus objetivos de práctica', corto: 'Objetivo', detalle: 'Metasploitable 2, DVWA y Juice Shop' },
  { n: 5, titulo: 'Wazuh, tu monitor', corto: 'Wazuh', detalle: '10.10.0.30 · registros, alertas e instantáneas' },
  { n: 6, titulo: 'Entrenar como defensor', corto: 'Entrenar', detalle: 'Probar, mirar el tablero, escribir reglas' },
];

export const ENLACES_OFICIALES = {
  proxmox: 'https://www.proxmox.com/en/downloads',
  proxmoxAdmin: 'https://pve.proxmox.com/pve-docs/chapter-pveum.html',
  tailscaleLinux: 'https://tailscale.com/download/linux',
  kali: 'https://www.kali.org/get-kali/',
  metasploitable: 'https://www.rapid7.com/products/metasploit/metasploitable/',
  dvwaRepo: 'https://github.com/digininja/DVWA',
  juiceShop: 'https://github.com/juice-shop/juice-shop',
  wazuhInstall: 'https://packages.wazuh.com/4.14/wazuh-install.sh',
  wazuhSyslogDoc: 'https://documentation.wazuh.com/4.14/user-manual/reference/ossec-conf/remote.html',
  wazuhRulesDoc: 'https://documentation.wazuh.com/4.14/user-manual/ruleset/ruleset-testing.html',
  wazuhActiveResponse: 'https://documentation.wazuh.com/current/user-manual/active-response/how-it-works.html',
};

/** Instalador de Wazuh 4.14 verificado (HTTP 200, rama 4.14). Puerto web por defecto: 443 (comprobado en wazuh-install.sh). */
export const WAZUH_INSTALL_VERSION = '4.14';
export const WAZUH_INSTALL_URL = `https://packages.wazuh.com/${WAZUH_INSTALL_VERSION}/wazuh-install.sh`;

/** Comando que pasa un script Python por base64 y lo ejecuta con sudo (con reserva `python` para el Python 2.6 de Metasploitable 2). */
function bloquePythonSudo(py: string, fallbackPython2 = false): string {
  const b64 = btoaUnicode(py);
  const lector = `echo '${b64}' | base64 -d`;
  if (!fallbackPython2) return `${lector} | sudo python3 -`;
  // Escribe primero en fichero temporal para que el `||` del segundo intérprete reciba el script entero igualmente.
  return [
    `${lector} > /tmp/pyro-lab.py`,
    `sudo python3 /tmp/pyro-lab.py || sudo python /tmp/pyro-lab.py`,
    `rm -f /tmp/pyro-lab.py`,
  ].join('\n');
}

/** Configuración para que la VM de Wazuh reciba syslog UDP 514 solo desde la red del laboratorio (doc oficial 4.14: allowed-ips es obligatorio). */
export function comandoSyslogEnWazuh(red: RedLab = RED_LAB): string {
  const redCidr = `${red.objetivoIp.replace(/\.\d+$/, '')}.0/24`;
  const bloque = [
    '  <remote>',
    '    <connection>syslog</connection>',
    '    <port>514</port>',
    '    <protocol>udp</protocol>',
    `    <allowed-ips>${redCidr}</allowed-ips>`,
    '  </remote>',
  ].join('\n');
  const py = [
    `p = ${JSON.stringify('/var/ossec/etc/ossec.conf')}`,
    's = open(p).read()',
    'if "<connection>syslog</connection>" not in s:',
    `    bloque = ${JSON.stringify(bloque)}`,
    '    i = s.rfind("</ossec_config>")',
    '    if i != -1:',
    '        s = s[:i] + bloque + "\\n" + s[i:]',
    '        open(p, "w").write(s)',
    'print("Syslog configurado en ossec.conf")',
  ].join('\n');
  return [
    'sudo cp /var/ossec/etc/ossec.conf /var/ossec/etc/ossec.conf.bak-pyro 2>/dev/null || true',
    bloquePythonSudo(py),
    'sudo systemctl restart wazuh-manager || sudo /var/ossec/bin/wazuh-control restart',
    'echo "Escuchando en 514/udp:" && sudo ss -ulnp | grep 514',
  ].join('\n');
}

/** En Metasploitable 2 (Python 2.6 y rsyslog antiguo): enviar sus registros y su access.log de Apache a Wazuh. */
export function comandoSyslogEnObjetivo(wazuhIp: string = RED_LAB.wazuhIp): string {
  const destino = `*.* @${wazuhIp}:514`;
  const imfile = [
    '$ModLoad imfile',
    '$InputFileName /var/log/apache2/access.log',
    '$InputFileTag apache-access:',
    '$InputFileStateFile stat-apache-access',
    '$InputFileSeverity info',
    '$InputRunFileMonitor',
  ].join('\n');
  const py = [
    `p = ${JSON.stringify('/etc/rsyslog.conf')}`,
    's = open(p).read()',
    'lineas = []',
    `if ${JSON.stringify(destino)} not in s:`,
    `    lineas.append(${JSON.stringify(destino)})`,
    'if "stat-apache-access" not in s:',
    `    lineas.append(${JSON.stringify(imfile)})`,
    'if lineas:',
    '    out = s.rstrip("\\n") + "\\n\\n" + "\\n".join(lineas) + "\\n"',
    '    open(p, "w").write(out)',
    'print("rsyslog apuntando a Wazuh")',
  ].join('\n');
  return [
    'sudo cp /etc/rsyslog.conf /etc/rsyslog.conf.bak-pyro 2>/dev/null || true',
    bloquePythonSudo(py, true),
    'sudo service rsyslog restart || sudo /etc/init.d/rsyslog restart || sudo kill -HUP 1',
    'logger -t pyro-prueba "Hola Wazuh desde mi laboratorio"',
  ].join('\n');
}

export function subpasosDeEtapa(n: number, objetivo: ObjetivoId, red: RedLab = RED_LAB): SubPasoLab[] {
  switch (n) {
    case 1:
      return [
        {
          id: '1-A',
          titulo: 'Descargar Proxmox VE y grabarlo',
          texto:
            'Necesitas un PC de sobremesa o portátil que ya no uses para el trabajo diario (Proxmox se instala como sistema principal y borra el disco de ese PC). Baja la ISO oficial «Proxmox VE» en la web de Proxmox y grábala en un pendrive con balenaEtcher, Rufus (modo DD) o Ventoy.',
          enlaces: [{ etiqueta: 'Descargas oficiales de Proxmox VE', url: ENLACES_OFICIALES.proxmox }],
        },
        {
          id: '1-B',
          titulo: 'Instalarlo y entrar desde el navegador',
          texto: `Arranca el PC desde el pendrive → «Install Proxmox VE (Graphical)». Elige el disco, tu país/teclado, contraseña de root y correo, y en la pantalla de red deja la dirección IP fija que le quieras dar (por ejemplo 192.168.1.50). Al terminar, desde otro aparato de tu casa abre https://IP-DEL-PC:8006 (el navegador avisará de certificado propio: pulsa Avanzado → Continuar). Entra como root con el reino «Linux PAM».`,
        },
        {
          id: '1-C',
          titulo: 'Actualizar el sistema y Tailscale (opcional, para manejarlo fuera de casa)',
          texto:
            'En la web de Proxmox: clic en el nombre del servidor → «Shell» (así no necesitas teclado ni pantalla en el PC). Pega esta orden para actualizar. Si además quieres abrir el panel desde fuera de casa sin abrir puertos en tu router, instala Tailscale en Proxmox con su script oficial y luego en el teléfono (ya lo tienes en Mi PC).',
          comandos: [{ etiqueta: 'Actualizar', texto: 'apt update && apt -y full-upgrade && apt -y install ifupdown2' }],
          enlaces: [{ etiqueta: 'Script oficial de Tailscale', url: ENLACES_OFICIALES.tailscaleLinux }],
        },
        {
          id: '1-D',
          titulo: 'Crear el usuario y la llave limitada para el teléfono',
          texto:
            'Para no meter la llave de root en el teléfono, crea un usuario que solo ve máquinas, las enciende/apaga y maneja instantáneas (sin permiso para borrar máquinas, cambiar discos ni entrar al sistema). En la Shell de Proxmox pega este bloque tal cual (si te dice que el rol ya existe, puedes seguir al resto de líneas):',
          comandos: [{ etiqueta: 'Crear llave limitada', texto: PVE_COMANDOS_USUARIO }],
          aviso: `Al terminar la última línea verás «Token Value»: ${PVE_PAGINA_TOKEN}`,
        },
      ];
    case 2:
      return [
        {
          id: '2-A',
          titulo: 'Crear el puente vmbr1 sin cable ni IP',
          texto: `En la web de Proxmox (sección Datacenter arriba a la izquierda): pulsa el nombre de tu nodo → «System» → «Network» → botón «Create» → «Linux Bridge». Pon Name = ${red.puente}, deja «IPv4/CIDR» VACÍO y «Bridge ports» VACÍO (sin ningún puerto físico). Pulsa Create y luego arriba «Apply Configuration» (o reinicia el PC si el botón no aparece).`,
        },
        {
          id: '2-B',
          titulo: 'Comprobar que de verdad está cerrado',
          texto: `Ve a la Shell de Proxmox y comprueba que vmbr1 existe y NO tiene línea «inet». Ese es el truco del laboratorio: como Proxmox no tiene ninguna IP dentro de vmbr1, ese puente es solo un cable virtual interno y no hay forma de que tus máquinas salgan a internet ni a tu red de casa.`,
          comandos: [{ etiqueta: 'Comprobar puente', texto: `ip addr show ${red.puente}` }],
          aviso: `Si ves «inet 10.10…» en vmbr1, NO es lo buscado: borra esa IP del puente en Network dejando vmbr1 sin dirección IP.`,
        },
        {
          id: '2-C',
          titulo: 'La regla de oro del aislamiento',
          texto:
            `Cuando crees cada máquina virtual (Hardware → Network Device), pon su Bridge en «${red.puente}» y deja su puerta de enlace (gateway) vacía. Solo durante la instalación de una máquina le puedes añadir temporalmente un segundo dispositivo de red en «vmbr0» (el puente que sí tiene internet) y luego lo quitas y haces una instantánea.`,
        },
      ];
    case 3:
      return [
        {
          id: '3-A',
          titulo: 'Descargar Kali desde su web oficial',
          texto: 'En el PC (o en tu teléfono y luego copias el archivo al disco del Proxmox por «local → Content → Upload» o con scp), entra en la descarga oficial de Kali y elige la ISO de 64 bits. La subes a Proxmox en tu almacenamiento local («Datacenter» o tu nodo → «local» → «ISO Images» → Upload).',
          enlaces: [{ etiqueta: 'Descarga oficial de Kali Linux', url: ENLACES_OFICIALES.kali }],
        },
        {
          id: '3-B',
          titulo: 'Crear la máquina Kali (4 GB, 2 núcleos, 40 GB)',
          texto:
            'Botón «Create VM» arriba a la derecha: Name = kali-lab; en OS elige tu ISO de Kali; en System deja BIOS OVMF (o SeaBIOS) por defecto y máquina q35/i440fx estándar; en Disks 40 GB; en CPU 2 cores; en Memory 4096 MB; en Network pon Bridge = vmbr1 para instalarla y usarla aislada.',
        },
        {
          id: '3-C',
          titulo: 'Instalar herramientas con internet temporal y luego cerrar',
          texto:
            `Para actualizar Kali o bajar algún paquete (como nmap o curl, que ya trae), apaga Kali, ve a Hardware → Add → Network Device y pon temporalmente Bridge = vmbr0; arranca, instala lo que necesites y vuelve a Hardware para quitar esa segunda tarjeta de vmbr0 (deja solo vmbr1). En la terminal de Kali dale la IP fija ${red.kaliIp}:`,
          comandos: [
            {
              etiqueta: 'IP en Kali (vmbr1)',
              texto: `sudo ip link set eth0 up 2>/dev/null || sudo ip link set ens18 up; IF=$(ip -o link show | awk -F': ' '$2!="lo"{print $2; exit}'); sudo ip addr flush dev "$IF"; sudo ip addr add ${red.kaliIp}/24 dev "$IF"`,
              nota: 'Esta IP dura mientras no reinicies; para dejarla fija para siempre puedes escribirla en Settings → Network de Kali sin puerta de enlace.',
            },
            { etiqueta: 'Comprobar aislamiento', texto: `ip addr | grep ${red.kaliIp}; ping -c 2 ${red.objetivoIp}` },
          ],
        },
      ];
    case 4: {
      const base: SubPasoLab[] = [
        {
          id: '4-A',
          titulo: 'Opción 1 · Metasploitable 2 (la del video)',
          texto:
            'Rapid7 la distribuye en su página de Metasploitable (pide rellenar un formulario con un correo). Te descargas el archivo ZIP «Metasploitable2-Linux-…zip»: dentro viene un archivo .vmdk (disco de máquina virtual). No es libre redistribuible, así que búscala solo en el enlace oficial.',
          enlaces: [{ etiqueta: 'Página oficial de Metasploitable (Rapid7)', url: ENLACES_OFICIALES.metasploitable }],
        },
        {
          id: '4-B',
          titulo: 'Crear la VM de Metasploitable 2 en Proxmox (1 GB RAM)',
          texto:
            `1) Sube el .vmdk a Proxmox («local» → Upload, o por scp a /var/lib/vz/template/iso/ y usa qm importdisk). 2) Crea una VM sin ISO (en OS marca «Do not use any media»), Name = metasploitable, BIOS = SeaBIOS, Machine = i440fx, 1 core, 1024 MB RAM y Network en vmbr1. 3) En la Shell de Proxmox impórtale el disco (sustituye 102 por el ID de tu VM y la ruta de tu .vmdk) y adjúntalo en sata0. Cuando arranque, usuario y contraseña iniciales publicados por Rapid7: msfadmin / msfadmin.`,
          comandos: [
            {
              etiqueta: 'Importar disco (ejemplo VM 102)',
              texto: 'qm importdisk 102 /ruta/al/Metasploitable.vmdk local-lvm --format raw && qm set 102 --sata0 local-lvm:vm-102-disk-0',
              nota: 'En los nombres de almacenamiento: si tu disco se llama «local» (carpeta) usa «local» en vez de «local-lvm», o mejor hazlo desde la pestaña Hardware de la VM → «Add» → «Hard Disk» tras importarlo (ahí lo ves en la lista).',
            },
            {
              etiqueta: 'Dentro de Metasploitable (tras entrar)',
              texto: `sudo ifconfig eth0 ${red.objetivoIp} netmask 255.255.255.0 up\nifconfig eth0`,
            },
          ],
          aviso:
            'Metasploitable 2 es un Ubuntu de 32 bits muy antiguo: NO lo conectes a internet ni a tu red de casa. Si algún servicio no arranca, entra y ejecuta «sudo bash /etc/init.d/rc.local» o reinicia la VM.',
        },
        {
          id: '4-C',
          titulo: 'Opción 2 · DVWA en su propia máquina (o usar la que ya trae Metasploitable)',
          texto:
            `Lo más fácil: Metasploitable 2 ya lleva DVWA instalada (${OBJETIVOS.metasploitable.webUrl(red.objetivoIp)} — en Kali abre Firefox o ejecuta curl). Si quieres DVWA moderno aparte: crea una VM Debian 12 mínima en vmbr1 (2 GB RAM, 20 GB disco), instala Docker con internet temporal (2.ª tarjeta en vmbr0 que luego quitas) y levanta DVWA con su compose oficial, en la IP ${red.objetivoIp} (o 10.10.0.21 si convive con Metasploitable).`,
          enlaces: [{ etiqueta: 'Repositorio oficial de DVWA (GPL-3.0)', url: ENLACES_OFICIALES.dvwaRepo }],
        },
        {
          id: '4-D',
          titulo: 'Opción 3 · OWASP Juice Shop (la web vulnerable moderna, MIT)',
          texto: `Para Juice Shop usa una VM moderna (Debian 12 / Ubuntu) con Docker y al menos ${OBJETIVOS.juice.ramGb} GB de RAM, en vmbr1. Con internet temporal descarga la imagen oficial fijada y deja un script listo para arrancarla sin internet:`,
          comandos: [
            {
              etiqueta: 'En la VM de Juice Shop (con Docker instalado)',
              texto:
                'docker pull bkimminich/juice-shop:v20.5.0 && docker run -d --name juice-shop --restart unless-stopped -p 3000:3000 bkimminich/juice-shop:v20.5.0\nip addr | grep inet',
              nota: `Arranca sin internet la próxima vez con: docker start juice-shop. En Kali la abres en http://IP-DE-ESA-VM:3000 (o ${red.objetivoIp}:3000 si es tu único objetivo). Para mandar sus logs a Wazuh, añade al «docker run» la opción: --log-driver syslog --log-opt syslog-address=udp://${red.wazuhIp}:514 --log-opt tag=juice-shop (Docker exige que la VM tenga ruta a esa IP, que sí tiene en vmbr1).`,
            },
          ],
          enlaces: [{ etiqueta: 'OWASP Juice Shop oficial (MIT)', url: ENLACES_OFICIALES.juiceShop }],
          aviso: `Objetivo elegido ahora mismo en la guía: ${OBJETIVOS[objetivo].nombre} (${OBJETIVOS[objetivo].descripcion}).`,
        },
      ];
      // Adaptar IP objetivo de los comandos base si cambia el objetivo seleccionado: las instrucciones mencionan la IP configurada.
      return base;
    }
    case 5:
      return [
        {
          id: '5-A',
          titulo: 'Crear la máquina Wazuh (8 GB, 4 núcleos, 50 GB)',
          texto:
            `Crea una VM «wazuh» con Debian 12 o Ubuntu Server 24.04: 4 vCPU, 8192 MB RAM (o 4096 si tu PC es de 8 GB con el perfil ahorro), 50 GB de disco. Red: net0 en Bridge ${red.puente} con IP fija ${red.wazuhIp}/24 SIN gateway (es por donde entra el syslog). Para abrir el tablero en el teléfono añade net1 (Hardware → Add → Network Device) en Bridge vmbr0: net1 toma por DHCP una IP de tu casa y es la ÚNICA que lleva gateway y salida a internet (Wazuh no reenvía tráfico entre tarjetas por defecto; el resto de VMs en vmbr1 no tienen gateway y siguen sin salir). Mira la IP de net1 con «hostname -I» y ponla abajo en «Dirección web de Wazuh».`,
        },
        {
          id: '5-B',
          titulo: 'Instalar Wazuh (con internet temporal, una sola vez)',
          texto:
            `Con la segunda tarjeta temporal en vmbr0 para tener internet, entra a la consola de Wazuh y ejecuta el instalador oficial de la serie ${WAZUH_INSTALL_VERSION} en modo todo-en-uno («-a»). Tarda unos 10–20 minutos. Al terminar te muestra en pantalla la contraseña del usuario «admin» del tablero: anótala en tu gestor o nota privada (no la guardes en notas públicas). El tablero queda en https://IP-DE-WAZUH (puerto 443 por defecto).`,
          comandos: [
            {
              etiqueta: 'Instalar Wazuh 4.14 (all-in-one)',
              texto: `curl -sO ${WAZUH_INSTALL_URL} && sudo bash ./wazuh-install.sh -a`,
              nota: 'También puedes elegir otro puerto web con «-p 8443» (por ejemplo para no chocar con otro servicio).',
            },
          ],
          enlaces: [
            { etiqueta: 'Descargar instalador oficial (4.14)', url: WAZUH_INSTALL_URL },
          ],
        },
        {
          id: '5-C',
          titulo: 'Abrir syslog para que el objetivo le mande sus registros',
          texto:
            'Ahora SIN internet (quita en Proxmox la tarjeta de red vmbr0 de Wazuh solo si no la dejaste para el tablero; recuerda: vmbr1 sigue siendo su red principal). Wazuh escucha agentes en 1514, pero para recibir syslog de Metasploitable 2 (que es demasiado antiguo para agente moderno) hay que abrir el 514/udp. Este bloque lo configura solo desde las IPs del laboratorio y reinicia Wazuh:',
          comandos: [
            { etiqueta: 'Activar syslog en Wazuh', texto: comandoSyslogEnWazuh(red) },
          ],
        },
        {
          id: '5-D',
          titulo: 'Hacer que Metasploitable 2 le mande sus registros',
          texto: `Entra en la consola de Metasploitable (${red.objetivoIp}) y pega esto (cámbialo solo si cambiaste la IP de Wazuh). El bloque extra también manda el access.log de Apache para los ejercicios web:`,
          comandos: [{ etiqueta: 'Enviar registros a Wazuh', texto: comandoSyslogEnObjetivo(red.wazuhIp) }],
        },
        {
          id: '5-E',
          titulo: 'Desconectar internet del todo y hacer 📸 instantánea de cada VM',
          texto:
            `En Proxmox revisa cada VM (Kali, objetivo y Wazuh en vmbr1): ninguna debe tener ya una tarjeta en vmbr0 salvo la 2.ª de Wazuh si la usas SOLO para abrir su tablero. Comprueba en la consola de Kali y del objetivo que «ping -c 2 ${red.wazuhIp}» responde y «ping -c 2 8.8.8.8» NO responde. Luego haz una instantánea en cada VM («Snapshots» → «Take Snapshot», nombre «limpio») y vuelve a hacerlo antes de cada sesión de pruebas. Desde abajo («Tus máquinas») también puedes hacerlas con 📸.`,
        },
      ];
    case 6:
      return [
        {
          id: '6-A',
          titulo: 'Dónde mirar lo que detecta Wazuh',
          texto:
            'Abre el tablero (desde el teléfono, el botón 🌐 de la fila de Wazuh en «Tus máquinas», o en el navegador: https://IP-de-Wazuh). Usuario «admin» y la contraseña que dio el instalador. Para ver cada prueba entra en el menú de la izquierda a «Threat hunting» (o busca «Events» en la lupa) y escribe en la barra de búsqueda filtros como rule.id: 11403 o rule.id: 100100.',
        },
        {
          id: '6-B',
          titulo: 'El ciclo del defensor',
          texto:
            '1) Provoca algo controlado contra tu propio objetivo. 2) Mira qué alerta salta (o cuál no saltó). 3) Escribe una regla propia (abajo en «Entrenar como defensor» tienes 3 ejercicios completos con reglas listas para instalar). 4) Vuelve a probar y comprueba que ahora sí lo caza. 5) Si rompiste algo, botón ↩ en «Tus máquinas» y vuelves a la instantánea limpia en segundos.',
        },
      ];
    default:
      return [];
  }
}

// ---------------------------------------------------------------------------
// Ejercicios de defensor (IDs de reglas Wazuh verificados en ruleset v4.14.12)
// ---------------------------------------------------------------------------

export interface EjercicioLab {
  id: number;
  titulo: string;
  pregunta: string;
  comoSeHace: string[];
  comandoPrueba: (objetivoIp: string) => string;
  alertas: { nivel: string; texto: string }[];
  puntoCiego: string;
  reglaXml: string;
  reglaNota: string;
  botonExito: string;
}

export const RUTA_LOCAL_RULES = '/var/ossec/etc/rules/local_rules.xml';

export const EJERCICIOS_LAB: EjercicioLab[] = [
  {
    id: 1,
    titulo: 'Ejercicio 1 · El punto ciego de un escaneo',
    pregunta: '¿Ve Wazuh un simple escaneo de puertos con nmap?',
    comoSeHace: [
      'En la terminal de Kali ejecuta el escaneo normal contra tu objetivo (abajo). Abre unas pocas conexiones para saludar a cada servicio, sin probar contraseñas.',
      'Entra al tablero de Wazuh (menú «Threat hunting» → Events) y busca en el filtro: 11401 o la IP de Kali.',
      'Verás como mucho eventos sueltos de nivel 3 («FTP session opened») y ninguna alerta de «te están escaneando». Ese silencio es tu punto ciego.',
      'Instala la regla 100100 (abajo), pulsa el botón para copiar el generador de sesiones FTP de prueba (8 saludos seguidos a tu propio FTP) y comprueba que ahora salta nivel 10. Ojo: 1 solo nmap abre 1 sesión FTP, no 6; para cazar el paquete nmap puro hace falta un sensor de red como Suricata (siguiente nivel cuando domines esto).',
    ],
    comandoPrueba: (ip) => `nmap -sV ${ip}`,
    alertas: [
      { nivel: 'Nivel 3 (suelto, pasa desapercibido)', texto: '«vsftpd: FTP session opened.» (regla 11401) — sin aviso de escaneo' },
    ],
    puntoCiego: 'Un escaneo suave solo abre y cierra conexiones: no falla ninguna contraseña, así que las reglas de intrusión clásicas no reaccionan.',
    reglaXml: [
      '<rule id="100100" level="10" frequency="6" timeframe="60">',
      '  <if_matched_sid>11401</if_matched_sid>',
      '  <same_source_ip />',
      '  <description>Laboratorio: posible reconocimiento, muchas sesiones FTP seguidas desde $(srcip)</description>',
      '  <group>recon,laboratorio,</group>',
      '</rule>',
    ].join('\n'),
    reglaNota: 'Tras instalarla, prueba desde Kali con este comando (abre 8 sesiones FTP seguidas en tu propio laboratorio):',
    botonExito: '✓ Probé de nuevo y ahora lo detecta',
  },
  {
    id: 2,
    titulo: 'Ejercicio 2 · Fuerza bruta contra tu FTP',
    pregunta: '¿Cuándo deja de ser «un error de clave» y pasa a ser un ataque?',
    comoSeHace: [
      'Desde Kali lanza 10 intentos con contraseñas falsas a propósito contra tu propio FTP (10.10.0.20). Usamos claves falsas seguras para que nunca acierte por azar y paren antes de tiempo.',
      'Abre el tablero y filtra por rule.id: 11403 y luego por rule.id: 11451.',
      'Verás primero avisos individuales de nivel 5 y, al llegar a 8 fallos en menos de 2 minutos desde la misma IP, una alerta de nivel 10 «FTP brute force». Compara cuántas filas hay de cada una.',
      'Opcional de defensor: instala la regla 100101 para que 5 fallos en un minuto ya salten como nivel 12. Para bloquear automáticamente esa IP con Active Response consulta la guía oficial de Wazuh (enlace abajo) cuando la tengas dominada.',
    ],
    comandoPrueba: (ip) =>
      `for i in $(seq 1 10); do curl -s --max-time 3 --user "msfadmin:clave_falsa_$i" "ftp://${ip}/" >/dev/null 2>&1; done; echo "Hechos 10 intentos contra ${ip}"`,
    alertas: [
      { nivel: 'Nivel 5 · primero', texto: '«vsftpd: Login failed accessing the FTP server.» (regla 11403)' },
      { nivel: 'Nivel 10 · al 8.º fallo en 120 s', texto: '«vsftpd: FTP brute force (multiple failed logins).» (regla 11451)' },
    ],
    puntoCiego: 'Wazuh cuenta cada fallo suelto; solo te avisa de fuerza bruta cuando se junta una ráfaga. Tú decides el umbral según tu red.',
    reglaXml: [
      '<rule id="100101" level="12" frequency="5" timeframe="60">',
      '  <if_matched_sid>11403</if_matched_sid>',
      '  <same_source_ip />',
      '  <description>Laboratorio: racha corta de claves FTP fallidas desde $(srcip)</description>',
      '  <group>authentication_failures,laboratorio,</group>',
      '</rule>',
    ].join('\n'),
    reglaNota: 'Para practicar la ráfaga rápida (10 intentos seguidos), usa de nuevo el botón «Copiar comando de prueba» de arriba.',
    botonExito: '✓ Vi la alerta 11451 en el tablero',
  },
  {
    id: 3,
    titulo: 'Ejercicio 3 · Ataque web (DVWA o Juice Shop)',
    pregunta: '¿Qué escribe la web cuando intentan inyectar SQL y cómo lo caza Wazuh?',
    comoSeHace: [
      'Si usas Metasploitable 2 (que lleva DVWA en /dvwa/) o una VM con DVWA en Apache, ejecuta desde Kali la prueba web de abajo: 12 peticiones locales con «union select» en la URL.',
      'En Wazuh busca rule.id: 31103 (cada intento de SQLi, nivel 7) y rule.id: 31152 (varios desde la misma IP en 120 s, nivel 10). Si no salen, revisa que instalaste el bloque imfile del paso 5-D en el objetivo y que Apache escribe en /var/log/apache2/access.log.',
      'Punto extra con Juice Shop: Juice Shop no usa Apache, así que sus logs salen de la consola de Node (Docker). Si le pusiste «--log-driver syslog» como indicamos en el paso 4-D, sus peticiones HTTP ya están llegando a Wazuh con la etiqueta «juice-shop»: busca en Events «juice-shop» para ver qué registra una app moderna y escribe tu propia regla 100102 buscando un patrón de sus líneas con «Lanza prueba en el Logtest» del tablero.',
      'Regla 100102 de muestra: sube a nivel 12 los intentos de inyección que además se repiten en racha, para separar curiosidad de ataque insistente.',
    ],
    comandoPrueba: (ip) =>
      `for i in $(seq 1 12); do curl -s --max-time 3 "http://${ip}/dvwa/vulnerabilities/sqli/?id=1%27+union+select+1,2--&Submit=Submit" -o /dev/null; done; echo "Hechas 12 peticiones de prueba a ${ip}/dvwa"`,
    alertas: [
      { nivel: 'Nivel 7 · cada intento', texto: '«SQL injection attempt.» (regla 31103)' },
      { nivel: 'Nivel 10 · 8 intentos en 120 s', texto: '«Multiple SQL injection attempts from same source ip.» (regla 31152)' },
    ],
    puntoCiego: 'Sin el access.log llegando a Wazuh, un ataque web es invisible para el SIEM aunque el servidor esté lleno de pistas. Primero llega el registro, luego la alerta.',
    reglaXml: [
      '<rule id="100102" level="12" frequency="4" timeframe="30">',
      '  <if_matched_sid>31103</if_matched_sid>',
      '  <same_source_ip />',
      '  <description>Laboratorio: racha rápida de inyección SQL desde $(srcip)</description>',
      '  <group>attack,sql_injection,laboratorio,</group>',
      '</rule>',
    ].join('\n'),
    reglaNota: 'Prueba con el comando de DVWA de arriba (las 12 peticiones en unos segundos superan las 4 en 30 s).',
    botonExito: '✓ Vi detectada mi prueba web',
  },
];

/** Comando extra para el Ejercicio 1: generar 8 sesiones FTP en tu propio objetivo para disparar la regla 100100. */
export function comandoSesionesFtp(objetivoIp: string = RED_LAB.objetivoIp): string {
  return `for i in $(seq 1 8); do curl -s --max-time 2 "ftp://${objetivoIp}/" >/dev/null 2>&1; done; echo "Abiertas 8 sesiones FTP contra ${objetivoIp}"`;
}

/** Comando de prueba del ejercicio adaptado al objetivo elegido (Juice Shop escucha en :3000 y loguea en Node, no en access.log de Apache). */
export function comandoPruebaEjercicio(ejercicioId: number, objetivo: ObjetivoId, objetivoIp: string = RED_LAB.objetivoIp): string {
  if (ejercicioId === 1) return `nmap -sV ${objetivoIp}`;
  if (ejercicioId === 2) return `for i in $(seq 1 10); do curl -s --max-time 3 --user "msfadmin:clave_falsa_$i" "ftp://${objetivoIp}/" >/dev/null 2>&1; done; echo "Hechos 10 intentos contra ${objetivoIp}"`;
  if (objetivo === 'juice') {
    return `for i in $(seq 1 12); do curl -s --max-time 3 "http://${objetivoIp}:3000/rest/products/search?q=union+select+1,2--" -o /dev/null; done; echo "Hechas 12 peticiones de prueba a Juice Shop (${objetivoIp}:3000)"`;
  }
  return `for i in $(seq 1 12); do curl -s --max-time 3 "http://${objetivoIp}/dvwa/vulnerabilities/sqli/?id=1%27+union+select+1,2--&Submit=Submit" -o /dev/null; done; echo "Hechas 12 peticiones de prueba a ${objetivoIp}/dvwa (aunque DVWA redirija a login, Apache ya anoto la URL)"`;
}

export function comandoInstalarRegla(xml: string, id: number): string {
  const regla = xml.trim();
  const py = [
    'import re',
    `p = ${JSON.stringify(RUTA_LOCAL_RULES)}`,
    's = open(p).read()',
    `s = re.sub(r"\\n?\\s*<rule id=\\"${id}\\"[\\s\\S]*?</rule>", "", s)`,
    `regla = ${JSON.stringify(regla)}`,
    'i = s.rstrip().rfind("</group>")',
    'if i != -1:',
    '    out = s[:i].rstrip() + "\\n\\n" + regla + "\\n" + s[i:]',
    'else:',
    `    out = s.rstrip() + "\\n\\n<group name=\\"local,laboratorio,\\">\\n" + regla + "\\n</group>\\n"`,
    'open(p, "w").write(out)',
    'print("Regla instalada en local_rules.xml")',
  ].join('\n');
  return [
    `sudo cp ${RUTA_LOCAL_RULES} ${RUTA_LOCAL_RULES}.bak-pyro 2>/dev/null || true`,
    bloquePythonSudo(py),
    // Primero se valida sintaxis (-t): solo si wazuh-analysisd da código 0 se reinicia el manager.
    'if sudo /var/ossec/bin/wazuh-analysisd -t 2>&1 | tee /tmp/pyro-wazuh-test.log | tail -n 6 && ! grep -qi "error\\|CRITICAL" /tmp/pyro-wazuh-test.log; then',
    '  rm -f /tmp/pyro-wazuh-test.log',
    '  sudo systemctl restart wazuh-manager || sudo /var/ossec/bin/wazuh-control restart',
    '  echo "Wazuh reiniciado con tu regla."',
    'else',
    '  echo "Wazuh detecto un problema en las reglas: NO se reinicio (sigue funcionando como antes). Revisa el texto de arriba."',
    'fi',
  ].join('\n');
}

/** Utilidad para convertir texto UTF-8 a base64 sin Buffer (funciona en Hermes y en Node). */
export function btoaUnicode(texto: string): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const bytes: number[] = [];
  for (let i = 0; i < texto.length; i++) {
    let c = texto.charCodeAt(i);
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    else bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const b = i + 1 < bytes.length ? bytes[i + 1]! : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2]! : 0;
    const n = (a << 16) | (b << 8) | c;
    out += chars[(n >> 18) & 63]! + chars[(n >> 12) & 63]! + (i + 1 < bytes.length ? chars[(n >> 6) & 63]! : '=') + (i + 2 < bytes.length ? chars[n & 63]! : '=');
  }
  return out;
}
