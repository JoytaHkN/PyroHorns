/**
 * Ruta de estudio de Ingeniería en Ciberseguridad (malla de Iplacex, 20 bimestres, entregada por el usuario el 2026-12-09). Los temas
 * de cada asignatura son una guía general escrita por nosotros a partir del nombre de la asignatura: no reemplazan el programa oficial
 * ni el material de la universidad. Los enlaces son a fuentes públicas.
 */
export interface Subject {
  id: string;
  name: string;
  /** Diplomado (módulo formativo 1–11) al que cuenta. */
  module?: number;
  /** Examen supervisado online. */
  exam?: boolean;
  /** Inglés u otro ramo que no es de ciberseguridad. */
  general?: boolean;
  topics: string[];
  /** Claves de RESOURCES. */
  links?: string[];
}

export interface Bimester {
  n: number;
  subjects: Subject[];
}

export const MODULES: Record<number, string> = {
  1: 'Soporte de Hardware y Software',
  2: 'Arquitectura de Redes',
  3: 'Sistemas Operativos',
  4: 'Programación y Seguridad de Bases de Datos',
  5: 'Seguridad de la Información',
  6: 'Seguridad de Redes',
  7: 'IoT e IA',
  8: 'Infraestructura Cloud',
  9: 'Programación Segura',
  10: 'Gestión de Proyectos de Ciberseguridad',
  11: 'Ciberseguridad',
};

export const RESOURCES: Record<string, { label: string; url: string }> = {
  owasp: { label: 'OWASP (seguridad de aplicaciones)', url: 'https://owasp.org/www-project-top-ten/' },
  nist: { label: 'NIST CSRC (guías y estándares)', url: 'https://csrc.nist.gov/publications' },
  attack: { label: 'MITRE ATT&CK (técnicas de atacantes)', url: 'https://attack.mitre.org/' },
  cis: { label: 'CIS Benchmarks (endurecimiento)', url: 'https://www.cisecurity.org/cis-benchmarks' },
  netacad: { label: 'Cisco Networking Academy (tu curso)', url: 'https://www.netacad.com/' },
  wireshark: { label: 'Wireshark: documentación', url: 'https://www.wireshark.org/docs/' },
  bcn: { label: 'Biblioteca del Congreso: leyes de Chile', url: 'https://www.bcn.cl/leychile/' },
  csirt: { label: 'CSIRT de Gobierno de Chile', url: 'https://csirt.gob.cl/' },
  nmap: { label: 'Nmap: guía de referencia', url: 'https://nmap.org/book/man.html' },
  prowler: { label: 'Prowler: auditoría de nubes (Apache-2.0)', url: 'https://github.com/prowler-cloud/prowler' },
  cloudsploit: { label: 'CloudSploit: configuración segura de la nube (GPL-3.0)', url: 'https://github.com/aquasecurity/cloudsploit' },
  wazuh: { label: 'Wazuh: SIEM y detección (laboratorio de SOC)', url: 'https://github.com/wazuh/wazuh' },
  lynis: { label: 'Lynis: endurecimiento de Linux (GPL-3.0)', url: 'https://github.com/CISOfy/lynis' },
  airgorah: { label: 'Airgorah: auditoría Wi-Fi (MIT; necesita un adaptador en modo monitor y solo en redes propias)', url: 'https://github.com/martin-olivier/airgorah' },
  faraday: { label: 'Faraday: gestión de vulnerabilidades (GPL-3.0)', url: 'https://github.com/infobyte/faraday' },
  vuls: { label: 'Vuls: escaneo de vulnerabilidades sin agente (GPL-3.0)', url: 'https://github.com/future-architect/vuls' },
  ghidra: { label: 'Ghidra: ingeniería inversa de la NSA (Apache-2.0; necesita Java, se usa en un PC)', url: 'https://github.com/NationalSecurityAgency/ghidra' },
  b3b1: { label: '3Blue1Brown: matemática animada (canal de YouTube; solo enlace)', url: 'https://www.youtube.com/@3blue1brown' },
  manim: { label: 'Manim: animaciones matemáticas en Python (MIT)', url: 'https://github.com/ManimCommunity/manim' },
  osv: { label: 'OSV: base abierta de vulnerabilidades', url: 'https://osv.dev/' },
  rfc: { label: 'IETF RFC (estándares de internet)', url: 'https://www.rfc-editor.org/' },
};

const S = (id: string, name: string, topics: string[], o: Partial<Subject> = {}): Subject => ({ id, name, topics, ...o });

export const MALLA: Bimester[] = [
  { n: 1, subjects: [
    S('soporte', 'Soporte en Software y Hardware', ['Componentes: CPU, RAM, almacenamiento, placa madre, fuente', 'BIOS/UEFI y arranque', 'Instalar y configurar un sistema operativo', 'Diagnóstico de fallas y mantenimiento', 'Respaldos básicos'], { module: 1 }),
    S('nivmat', 'Nivelación Matemática', ['Operaciones con números y fracciones', 'Porcentajes y proporciones', 'Ecuaciones de primer grado', 'Potencias y raíces'], { general: true }),
  ] },
  { n: 2, subjects: [
    S('redes1', 'Redes Inicial', ['Modelo OSI y modelo TCP/IP', 'Direccionamiento IPv4 y máscaras', 'Subredes', 'Ethernet, cables y switches', 'Herramientas: ping, traceroute, ipconfig/ip'], { module: 1, links: ['rfc', 'netacad'] }),
    S('comred', 'Comunicación y Redacción', ['Estructura de textos y párrafos', 'Informes técnicos', 'Citas y fuentes', 'Presentaciones orales'], { general: true }),
  ] },
  { n: 3, subjects: [
    S('essentials', 'Ciberseguridad Essentials', ['Tríada CIA: confidencialidad, integridad, disponibilidad', 'Tipos de amenazas, malware e ingeniería social', 'Defensa en capas', 'Criptografía y autenticación (contraseñas, MFA)', 'Hábitos seguros y concientización'], { module: 5, links: ['nist', 'netacad'] }),
    S('algebra', 'Álgebra', ['Expresiones algebraicas', 'Sistemas de ecuaciones', 'Funciones lineales y cuadráticas', 'Lógica y binario (base 2 y 16) aplicados a redes'], { general: true }),
    S('ingb1', 'Inglés Básico I', ['Presente simple y verbo to be', 'Vocabulario técnico básico', 'Lectura de manuales cortos'], { general: true }),
  ] },
  { n: 4, subjects: [
    S('enrut', 'Enrutamiento y Conectividad', ['Tabla de enrutamiento y rutas estáticas', 'Protocolos dinámicos: RIP, OSPF, EIGRP', 'NAT y PAT', 'ACL básicas', 'Diagnóstico de conectividad'], { module: 2, links: ['netacad', 'rfc'] }),
    S('adsoredes', 'Administración de Sistemas Operativos de Redes', ['Usuarios, grupos y permisos', 'Servicios de red: DNS, DHCP, archivos', 'Directorio activo / LDAP', 'Linux y Windows Server', 'Automatización con scripts'], { module: 3 }),
  ] },
  { n: 5, subjects: [
    S('conmut', 'Conmutación de Redes', ['VLAN y enlaces troncales 802.1Q', 'STP y RSTP: evitar bucles', 'EtherChannel (LACP/PAgP)', 'Enrutamiento entre VLAN', 'Seguridad en el switch: port security, DHCP snooping'], { module: 2, exam: true, links: ['netacad', 'wireshark'] }),
    S('ti', 'Tecnología de la Información', ['Rol de las TI en la organización', 'Hardware, software y sistemas de información', 'Servicios en la nube', 'Procesos y buenas prácticas'], { general: true }),
    S('ingb2', 'Inglés Básico II', ['Pasado simple', 'Vocabulario de redes y sistemas', 'Comprensión de correos técnicos'], { general: true }),
  ] },
  { n: 6, subjects: [
    S('segredes', 'Seguridad de Redes', ['Firewalls y listas de control de acceso', 'IDS/IPS', 'VPN: IPsec y SSL', 'AAA: autenticación, autorización y registro', 'Segmentación y zonas (DMZ)', 'Endurecimiento de dispositivos'], { module: 2, exam: true, links: ['nist', 'netacad'] }),
    S('wifi', 'Redes Inalámbricas', ['Estándares 802.11 (n, ac, ax)', 'Bandas y canales: 2,4 y 5 GHz', 'Cifrado WPA2 y WPA3', 'Controladores y puntos de acceso', 'Estudio de cobertura'], { module: 2 }),
  ] },
  { n: 7, subjects: [
    S('taller', 'Taller de Programación', ['Variables, condicionales y ciclos', 'Funciones y estructuras de datos', 'Acceso a datos', 'Buenas prácticas y control de versiones (git)'], { module: 4 }),
    S('hardeningso', 'Seguridad y Hardening de Sistemas Operativos', ['Principio de mínimo privilegio', 'Parches y actualizaciones', 'Servicios y puertos mínimos', 'Cortafuegos del equipo y registros', 'Guías CIS'], { module: 3, links: ['cis', 'nist', 'lynis'] }),
    S('ingb3', 'Inglés Básico III', ['Futuro y condicionales simples', 'Documentación técnica', 'Comprensión auditiva'], { general: true }),
  ] },
  { n: 8, subjects: [
    S('segbd', 'Seguridad en Base de Datos', ['Inyección SQL y consultas parametrizadas', 'Privilegios y roles', 'Cifrado de datos en reposo y en tránsito', 'Respaldos y recuperación', 'Auditoría'], { module: 4, exam: true, links: ['owasp'] }),
    S('virt', 'Virtualización de Sistemas Operativos', ['Hipervisores tipo 1 y tipo 2', 'Máquinas virtuales, snapshots y clonación', 'Redes virtuales', 'Contenedores frente a máquinas virtuales'], { module: 3, exam: true }),
  ] },
  { n: 9, subjects: [
    S('tallerciber', 'Taller de Ciberseguridad', ['Evaluación de riesgos', 'Controles técnicos y administrativos', 'Respuesta a incidentes', 'Simulación de un caso completo'], { module: 5, exam: true, links: ['nist', 'attack'] }),
    S('etica', 'Ética y Responsabilidad', ['Ética profesional del especialista en seguridad', 'Confidencialidad y secreto profesional', 'Divulgación responsable de vulnerabilidades', 'Marco legal básico'], { general: true, links: ['bcn'] }),
    S('ingb4', 'Inglés Básico IV', ['Presente perfecto', 'Informes breves en inglés', 'Vocabulario de seguridad'], { general: true }),
  ] },
  { n: 10, subjects: [
    S('empr', 'Emprendimiento', ['Idea de negocio y propuesta de valor', 'Modelo de negocio', 'Costos y precios'], { general: true }),
    S('titulo1', 'Proyecto de Titulación', ['Elegir el problema y los objetivos', 'Marco teórico', 'Plan de trabajo'], { general: true }),
  ] },
  { n: 11, subjects: [
    S('cloud', 'Arquitectura Cloud', ['IaaS, PaaS y SaaS', 'Regiones, zonas y redes virtuales (VPC)', 'Almacenamiento y cómputo', 'Costos y escalabilidad'], { module: 8 }),
    S('wan', 'Redes WAN', ['Tecnologías WAN: MPLS, líneas dedicadas, Metro Ethernet', 'VPN sitio a sitio', 'BGP básico', 'Calidad de servicio (QoS)'], { module: 6, links: ['netacad'] }),
  ] },
  { n: 12, subjects: [
    S('admcloud', 'Administración de Servidores Cloud', ['Crear y dimensionar servidores', 'Imágenes, respaldos y automatización', 'Monitoreo', 'Costos'], { module: 8 }),
    S('segwifi', 'Seguridad de Redes Inalámbricas', ['Ataques a WEP, WPA y WPA2; mejoras de WPA3', '802.1X y servidores RADIUS', 'Puntos de acceso falsos', 'Detección y respuesta'], { module: 6, links: ['airgorah'] }),
    S('ingi1', 'Inglés Intermedio I', ['Tiempos verbales intermedios', 'Lectura técnica', 'Redacción de correos'], { general: true }),
  ] },
  { n: 13, subjects: [
    S('segcloud', 'Seguridad en Cloud', ['Responsabilidad compartida', 'Identidades y accesos (IAM)', 'Cifrado y gestión de claves', 'Registros y monitoreo', 'Configuraciones inseguras frecuentes'], { module: 8, exam: true, links: ['nist', 'cis', 'prowler', 'cloudsploit'] }),
    S('ccnas', 'CCNAS', ['Amenazas y mitigación en redes', 'Seguridad de dispositivos, AAA y ACL', 'Firewalls, IPS y VPN', 'Seguridad de capa 2'], { module: 6, links: ['netacad'] }),
  ] },
  { n: 14, subjects: [
    S('infra', 'Soluciones de Infraestructura', ['Alta disponibilidad y balanceo de carga', 'Respaldo y recuperación ante desastres', 'Monitoreo y registros', 'Automatización de infraestructura'], { module: 8 }),
    S('iot', 'IoT', ['Arquitectura IoT y protocolos (MQTT, CoAP)', 'Sensores y actuadores', 'Riesgos y seguridad de dispositivos', 'Actualizaciones y gestión'], { module: 7, links: ['b3b1', 'manim'] }),
    S('ingi2', 'Inglés Intermedio II', ['Condicionales y voz pasiva', 'Informes y presentaciones', 'Comprensión auditiva'], { general: true }),
  ] },
  { n: 15, subjects: [
    S('progseg', 'Programación Segura', ['OWASP Top 10', 'Validación de entradas y salidas', 'Manejo seguro de secretos y sesiones', 'Revisión de código y pruebas de seguridad', 'Dependencias vulnerables'], { module: 9, exam: true, links: ['owasp'] }),
    S('ia', 'Inteligencia Artificial', ['Aprendizaje automático y modelos de lenguaje', 'IA aplicada a la seguridad', 'Riesgos: sesgos, fugas, inyección de instrucciones', 'Uso responsable'], { module: 7 }),
  ] },
  { n: 16, subjects: [
    S('cripto', 'Criptografía y Análisis de Vulnerabilidades', ['Cifrado simétrico y asimétrico', 'Funciones hash y firmas digitales', 'PKI, certificados y TLS', 'Escaneo de vulnerabilidades y puntaje CVSS', 'Gestión de parches'], { module: 11, links: ['nist', 'nmap', 'osv', 'vuls'] }),
    S('webseg', 'Seguridad en Aplicaciones Web', ['XSS, CSRF e inyección', 'Autenticación y manejo de sesiones', 'Cabeceras de seguridad y CORS', 'Pruebas con herramientas de proxy'], { module: 9, links: ['owasp'] }),
    S('ingi3', 'Inglés Intermedio III', ['Vocabulario avanzado de TI', 'Lectura de documentación', 'Presentaciones'], { general: true }),
  ] },
  { n: 17, subjects: [
    S('forense', 'Análisis Forense y Pentesting', ['Cadena de custodia y evidencia digital', 'Adquisición de imágenes y análisis', 'Fases de una prueba de penetración', 'Informe de hallazgos'], { module: 11, exam: true, links: ['nist', 'attack', 'ghidra'] }),
    S('normas', 'Normas y Legislación', ['ISO/IEC 27001 y 27002', 'Delitos informáticos (Ley 21.459)', 'Ley Marco de Ciberseguridad (Ley 21.663)', 'Protección de datos personales (Ley 21.719)', 'Cumplimiento y auditoría'], { module: 10, links: ['bcn', 'csirt'] }),
  ] },
  { n: 18, subjects: [
    S('cyberops', 'CyberOps', ['Operaciones de un centro de seguridad (SOC)', 'Monitoreo y análisis de alertas', 'Respuesta a incidentes', 'Inteligencia de amenazas'], { module: 11, links: ['attack', 'netacad', 'wazuh'] }),
    S('formul', 'Formulación y Evaluación de Proyectos', ['Estudio de factibilidad', 'Presupuesto y flujo de caja', 'Indicadores: VAN y TIR'], { module: 10 }),
    S('ingi4', 'Inglés Intermedio IV', ['Inglés profesional', 'Negociación y reuniones', 'Redacción de informes'], { general: true }),
  ] },
  { n: 19, subjects: [
    S('hacking', 'Ethical Hacking', ['Autorización y reglas del trabajo (siempre por escrito)', 'Reconocimiento y escaneo', 'Explotación y post-explotación', 'Informe y recomendaciones'], { module: 11, exam: true, links: ['attack', 'nmap', 'owasp'] }),
    S('gestciber', 'Gestión de Proyectos de Ciberseguridad', ['Ciclo de vida de un proyecto', 'Gestión de riesgos (ISO 27005)', 'Plan de continuidad', 'Comunicación con la dirección'], { module: 10, links: ['nist', 'faraday'] }),
  ] },
  { n: 20, subjects: [
    S('innov', 'Innovación y Emprendimiento', ['Innovación en servicios de seguridad', 'Plan de negocio', 'Financiamiento'], { general: true }),
    S('titulo2', 'Proyecto de Titulación', ['Desarrollo', 'Resultados y conclusiones', 'Defensa'], { general: true }),
    S('practica', 'Práctica Profesional', ['Informe de práctica', 'Competencias demostradas', 'Evaluación del tutor'], { general: true }),
  ] },
];

export const YEARS = [
  { label: 'Año 1', from: 1, to: 5 },
  { label: 'Año 2 · Salida intermedia: Técnico en Redes y Seguridad de la Información (bimestres 1 al 10 y práctica)', from: 6, to: 10 },
  { label: 'Año 3', from: 11, to: 15 },
  { label: 'Año 4', from: 16, to: 20 },
];

/** Tarjetas de repaso ya escritas (conceptos estables que no cambian con el programa). */
export const DECKS: Record<string, { q: string; a: string }[]> = {
  conmut: [
    { q: '¿Qué es una VLAN?', a: 'Una red lógica de capa 2 que separa dispositivos en dominios de broadcast distintos aunque compartan el mismo switch.' },
    { q: '¿Qué estándar define el etiquetado de VLAN en un enlace troncal?', a: 'IEEE 802.1Q: agrega una etiqueta de 4 bytes con el identificador de VLAN (12 bits).' },
    { q: '¿Cuántas VLAN usables permite el identificador de 12 bits?', a: '4094 (de la 1 a la 4094); la 0 y la 4095 están reservadas.' },
    { q: 'Puerto de acceso frente a puerto troncal', a: 'El de acceso pertenece a una sola VLAN y envía tramas sin etiqueta; el troncal lleva varias VLAN con etiqueta 802.1Q.' },
    { q: '¿Qué es la VLAN nativa?', a: 'La VLAN cuyas tramas viajan sin etiqueta por un troncal 802.1Q (por defecto la 1). Conviene cambiarla y que coincida en ambos extremos.' },
    { q: '¿Para qué sirve STP?', a: 'Evita bucles de capa 2: bloquea algunos puertos para dejar un solo camino activo entre switches (IEEE 802.1D).' },
    { q: '¿Cómo se elige el puente raíz (root bridge)?', a: 'Gana el switch con el menor Bridge ID: prioridad más baja y, si empatan, la menor dirección MAC.' },
    { q: '¿Qué mejora trae RSTP (802.1w)?', a: 'Converge mucho más rápido (segundos) que el STP clásico (30 a 50 segundos).' },
    { q: '¿Qué es EtherChannel?', a: 'Agrupa varios enlaces físicos en uno lógico para más ancho de banda y redundancia. Se negocia con LACP (estándar) o PAgP (Cisco).' },
    { q: '¿Cómo se comunican dos VLAN distintas?', a: 'Con un dispositivo de capa 3: un router con subinterfaces (router-on-a-stick) o un switch de capa 3 con interfaces SVI.' },
    { q: '¿Qué hace port security?', a: 'Limita las direcciones MAC permitidas en un puerto. Si se viola: protect (descarta), restrict (descarta y avisa) o shutdown (apaga el puerto).' },
    { q: '¿Qué hace DHCP snooping?', a: 'Distingue puertos de confianza de los que no lo son y bloquea respuestas DHCP de servidores falsos.' },
    { q: '¿Qué hace un switch con una trama cuya MAC destino no conoce?', a: 'La reenvía por todos los puertos de la VLAN menos por el que llegó (flooding), y aprende la MAC de origen en su tabla.' },
    { q: 'Dominio de colisión y dominio de broadcast en un switch', a: 'Cada puerto es su propio dominio de colisión; todos los puertos de una misma VLAN comparten un dominio de broadcast.' },
  ],
  redes1: [
    { q: 'Las 7 capas del modelo OSI, de abajo hacia arriba', a: 'Física, enlace de datos, red, transporte, sesión, presentación y aplicación.' },
    { q: 'TCP frente a UDP', a: 'TCP es orientado a la conexión y confiable (confirma y reordena); UDP no establece conexión y es más rápido pero no garantiza entrega.' },
    { q: '¿Cuántos bits tiene una dirección IPv4?', a: '32 bits, escritos en 4 grupos decimales (de 0 a 255).' },
    { q: 'Máscara /24: ¿cuántos equipos admite?', a: '255.255.255.0 → 254 direcciones utilizables (se descartan la de red y la de broadcast).' },
    { q: 'Rangos de direcciones IPv4 privadas (RFC 1918)', a: '10.0.0.0/8, 172.16.0.0/12 y 192.168.0.0/16.' },
    { q: '¿Qué hace ARP?', a: 'Traduce una dirección IP en la dirección MAC del equipo en la misma red local.' },
    { q: '¿Qué hacen DNS y DHCP?', a: 'DNS traduce nombres a direcciones IP; DHCP entrega automáticamente IP, máscara, puerta de enlace y DNS.' },
    { q: 'Puertos comunes: HTTP, HTTPS, SSH y DNS', a: '80, 443, 22 y 53.' },
  ],
  essentials: [
    { q: '¿Qué es la tríada CIA?', a: 'Confidencialidad (solo accede quien debe), integridad (los datos no se alteran) y disponibilidad (el servicio está cuando se necesita).' },
    { q: '¿Qué es la ingeniería social?', a: 'Engañar a personas para que entreguen información o hagan algo inseguro (phishing, pretexting, suplantación).' },
    { q: 'Defensa en capas', a: 'Varios controles superpuestos (red, equipo, aplicación, datos, personas) para que si uno falla, otro proteja.' },
    { q: '¿Por qué usar autenticación multifactor (MFA)?', a: 'Combina algo que sabes, algo que tienes y algo que eres; robar la contraseña sola ya no basta.' },
    { q: 'Diferencia entre virus, gusano y troyano', a: 'El virus necesita un archivo anfitrión; el gusano se propaga solo por la red; el troyano se hace pasar por algo legítimo.' },
    { q: 'Hash frente a cifrado', a: 'El hash es de una sola vía (no se revierte) y sirve para verificar integridad; el cifrado se puede descifrar con la clave.' },
  ],
};
