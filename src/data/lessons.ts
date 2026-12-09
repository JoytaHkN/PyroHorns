/**
 * Lecciones de la ruta de Ciberseguridad, escritas para PyroHorns (nada de Iplacex ni de Cisco copiado). Empiezan por las del
 * bimestre 5. Cada una trae preguntas que se pueden pasar al repaso.
 */
import type { Card } from '@/lib/estudio';

export interface Lesson {
  subject: string;
  title: string;
  body: string;
  cards: Card[];
}

export const LESSONS: Lesson[] = [
  {
    subject: 'conmut',
    title: '1 · Cómo decide un switch',
    body: `Un switch une equipos de una red local y decide por qué puerto sacar cada **trama** mirando direcciones **MAC**.

1. **Aprende**: anota la MAC de **origen** de cada trama y el puerto por donde llegó (tabla MAC).
2. **Reenvía**: si conoce la MAC de destino, la manda solo por ese puerto.
3. **Inunda**: si no la conoce, o es difusión (FF:FF:FF:FF:FF:FF), la manda por todos los puertos menos el de entrada.
4. **Olvida**: borra lo que no se usa (de fábrica, a los 300 segundos).

| Idea | Qué la separa |
|---|---|
| Dominio de colisión | Cada puerto del switch es uno distinto |
| Dominio de difusión | Un router o una VLAN |

Comando útil: \`show mac address-table\``,
    cards: [
      { q: '¿Con qué dirección aprende un switch?', a: 'Con la MAC de origen de la trama.' },
      { q: '¿Qué hace con una MAC de destino desconocida?', a: 'La inunda por todos los puertos menos el de entrada.' },
      { q: '¿Qué separa dominios de difusión?', a: 'Los routers y las VLAN.' },
    ],
  },
  {
    subject: 'conmut',
    title: '2 · VLAN y enlaces troncales 802.1Q',
    body: `Una **VLAN** parte un switch en redes separadas: cada una es su propio dominio de difusión.

- **Puerto de acceso**: pertenece a una sola VLAN (donde va un PC).
- **Enlace troncal**: lleva varias VLAN entre switches. **802.1Q** añade 4 bytes a la trama con el número de VLAN (12 bits: 1 a 4094).
- **VLAN nativa**: la única que viaja **sin etiqueta** por el troncal. Debe coincidir en los dos extremos.

\`\`\`
vlan 10
 name VENTAS
interface fa0/1
 switchport mode access
 switchport access vlan 10
interface gi0/1
 switchport mode trunk
 switchport trunk allowed vlan 10,20
 switchport trunk native vlan 99
\`\`\`

Comprobar: \`show vlan brief\` y \`show interfaces trunk\`.

**Seguridad:** no uses la VLAN 1 como nativa y desactiva la negociación automática de troncal (\`switchport nonegotiate\`) para evitar el salto de VLAN.`,
    cards: [
      { q: '¿Cuántos bytes añade 802.1Q a la trama?', a: '4 bytes.' },
      { q: '¿Qué VLAN viaja sin etiqueta por un troncal?', a: 'La VLAN nativa.' },
      { q: '¿Qué tipo de puerto se usa para un PC?', a: 'Puerto de acceso.' },
    ],
  },
  {
    subject: 'conmut',
    title: '3 · STP y RSTP: evitar bucles',
    body: `Con enlaces redundantes, las tramas de difusión darían vueltas sin fin. **STP (802.1D)** deja una topología sin bucles **bloqueando** puertos.

1. Se elige el **puente raíz**: el de **menor ID** (prioridad, 32768 de fábrica más la VLAN, y luego la MAC).
2. Cada switch no raíz elige su **puerto raíz**: el de menor **costo** hasta la raíz.
3. En cada segmento hay un **puerto designado**.
4. Los demás quedan **bloqueados**.

| Velocidad | Costo |
|---|---|
| 10 Mb/s | 100 |
| 100 Mb/s | 19 |
| 1 Gb/s | 4 |
| 10 Gb/s | 2 |

STP pasa por bloqueo → escucha → aprendizaje → reenvío y puede tardar de 30 a 50 segundos. **RSTP (802.1w)** converge en pocos segundos: usa los estados descarte, aprendizaje y reenvío, y añade puertos **alternativos** de respaldo.

En puertos hacia PC: \`spanning-tree portfast\` y \`spanning-tree bpduguard enable\` (apaga el puerto si alguien conecta un switch).

Para fijar la raíz: \`spanning-tree vlan 10 priority 4096\`.`,
    cards: [
      { q: '¿Qué switch gana la elección de raíz?', a: 'El de menor ID de puente: prioridad y luego MAC.' },
      { q: '¿Costo STP de un enlace de 1 Gb/s?', a: '4.' },
      { q: '¿Para qué sirve BPDU Guard?', a: 'Apaga un puerto de acceso si recibe BPDU, es decir, si conectan un switch.' },
    ],
  },
  {
    subject: 'conmut',
    title: '4 · EtherChannel (LACP y PAgP)',
    body: `**EtherChannel** junta varios enlaces físicos en uno lógico: más capacidad y respaldo, y STP lo ve como **un solo enlace** (no bloquea ninguno).

| Protocolo | Modos | Se forma si |
|---|---|---|
| LACP (estándar IEEE) | active, passive | al menos un lado es **active** |
| PAgP (Cisco) | desirable, auto | al menos un lado es **desirable** |
| Estático | on | los **dos** lados en on |

Los puertos del grupo deben coincidir en velocidad, dúplex, modo (acceso o troncal) y VLAN.

\`\`\`
interface range gi0/1 - 2
 channel-group 1 mode active
interface port-channel 1
 switchport mode trunk
\`\`\`

Comprobar: \`show etherchannel summary\` (\`SU\` en el grupo y \`P\` en cada puerto es lo correcto).`,
    cards: [
      { q: '¿Se forma un canal LACP con los dos lados en passive?', a: 'No: al menos uno debe estar en active.' },
      { q: '¿Cómo ve STP un EtherChannel?', a: 'Como un solo enlace lógico.' },
      { q: '¿Qué protocolo de agregación es estándar?', a: 'LACP.' },
    ],
  },
  {
    subject: 'conmut',
    title: '5 · Enrutar entre VLAN',
    body: `Dos VLAN no se hablan sin enrutamiento (capa 3). Hay dos formas habituales:

**A. Router en un palo**: un solo enlace troncal al router, con una subinterfaz por VLAN.

\`\`\`
interface gi0/0
 no shutdown
interface gi0/0.10
 encapsulation dot1Q 10
 ip address 192.168.10.1 255.255.255.0
interface gi0/0.20
 encapsulation dot1Q 20
 ip address 192.168.20.1 255.255.255.0
\`\`\`

**B. Switch de capa 3**: una interfaz virtual (SVI) por VLAN. Es más rápido.

\`\`\`
ip routing
interface vlan 10
 ip address 192.168.10.1 255.255.255.0
 no shutdown
\`\`\`

Cada PC usa como **puerta de enlace** la IP de su VLAN. Si una SVI está caída, revisa que la VLAN exista y tenga al menos un puerto activo.`,
    cards: [
      { q: '¿Qué orden asocia una subinterfaz con la VLAN 10?', a: 'encapsulation dot1Q 10.' },
      { q: '¿Qué hay que activar en un switch de capa 3 para enrutar?', a: 'ip routing.' },
      { q: '¿Qué puerta de enlace usa un PC de la VLAN 20?', a: 'La IP de la interfaz del router o SVI de la VLAN 20.' },
    ],
  },
  {
    subject: 'conmut',
    title: '6 · Proteger el switch',
    body: `**Port security** limita qué MAC pueden usar un puerto de acceso.

\`\`\`
interface fa0/5
 switchport mode access
 switchport port-security
 switchport port-security maximum 2
 switchport port-security mac-address sticky
 switchport port-security violation shutdown
\`\`\`

| Violación | Descarta | Avisa | Apaga el puerto |
|---|---|---|---|
| protect | sí | no | no |
| restrict | sí | sí | no |
| shutdown (de fábrica) | sí | sí | sí |

**DHCP snooping** frena servidores DHCP falsos: solo los puertos marcados como de confianza pueden entregar direcciones.

\`\`\`
ip dhcp snooping
ip dhcp snooping vlan 10
interface gi0/1
 ip dhcp snooping trust
\`\`\`

Además: **inspección dinámica de ARP** contra la suplantación, apagar los puertos sin uso y administrar con **SSH**, nunca con Telnet.`,
    cards: [
      { q: '¿Modo de violación de fábrica en port security?', a: 'shutdown.' },
      { q: '¿Qué ataque frena DHCP snooping?', a: 'Un servidor DHCP falso.' },
      { q: '¿Qué puertos se marcan como confiables?', a: 'Los que llevan al servidor DHCP legítimo.' },
    ],
  },
  {
    subject: 'ti',
    title: '1 · El papel de las TI en una organización',
    body: `Las tecnologías de la información sirven para **capturar, guardar, procesar y comunicar** información y así decidir y trabajar mejor.

| Nivel | Para qué se usan | Ejemplo |
|---|---|---|
| Operativo | El trabajo diario | Registrar ventas |
| Táctico | Controlar un área | Informe mensual de inventario |
| Estratégico | Decidir el rumbo | Abrir un nuevo mercado |

Un **dato** es un hecho suelto; la **información** es dato con contexto; el **conocimiento** permite actuar con ella.

En seguridad importa porque no se puede proteger lo que no se sabe para qué sirve: primero se identifica qué sistemas sostienen el negocio.`,
    cards: [
      { q: '¿Qué diferencia un dato de información?', a: 'La información es dato con contexto.' },
      { q: '¿Qué nivel decide el rumbo de la organización?', a: 'El estratégico.' },
    ],
  },
  {
    subject: 'ti',
    title: '2 · Hardware, software y sistemas de información',
    body: `Un **sistema de información** es más que equipos: son **personas, procesos, datos, software y hardware** trabajando juntos.

- **Hardware**: procesador, memoria, almacenamiento, red.
- **Software de sistema**: el sistema operativo y los controladores.
- **Software de aplicación**: lo que usa la gente.

| Sigla | Qué es |
|---|---|
| TPS | Procesa transacciones (cada venta) |
| MIS | Informes para gestionar |
| DSS | Apoya decisiones con análisis |
| ERP | Integra finanzas, bodega, personas… |
| CRM | Gestiona la relación con clientes |`,
    cards: [
      { q: '¿Cuáles son los componentes de un sistema de información?', a: 'Personas, procesos, datos, software y hardware.' },
      { q: '¿Qué integra un ERP?', a: 'Las áreas de la empresa, como finanzas, bodega y personas.' },
      { q: '¿Qué gestiona un CRM?', a: 'La relación con los clientes.' },
    ],
  },
  {
    subject: 'ti',
    title: '3 · Servicios en la nube',
    body: `Según el NIST (SP 800-145), la nube tiene cinco rasgos: **autoservicio bajo demanda, acceso por red, recursos compartidos, elasticidad y servicio medido**.

| Modelo | Tú administras | Ejemplo |
|---|---|---|
| IaaS | Sistema operativo y aplicaciones | Una máquina virtual |
| PaaS | Tu aplicación y tus datos | Una plataforma para publicar código |
| SaaS | Tus datos y quién entra | Correo web |

Despliegue: **pública, privada, comunitaria e híbrida**.

**Responsabilidad compartida:** el proveedor protege la infraestructura; tú, tus datos, tus cuentas y tu configuración. La mayoría de las fugas vienen de lo que configuró el cliente.`,
    cards: [
      { q: '¿Qué modelo da una máquina virtual?', a: 'IaaS.' },
      { q: 'En SaaS, ¿de qué sigue siendo responsable el cliente?', a: 'De sus datos y de quién accede.' },
      { q: '¿Cuáles son los modelos de despliegue?', a: 'Pública, privada, comunitaria e híbrida.' },
    ],
  },
  {
    subject: 'ti',
    title: '4 · Procesos y buenas prácticas',
    body: `Las buenas prácticas evitan improvisar.

| Marco | De qué trata |
|---|---|
| ITIL | Gestión de servicios de TI |
| COBIT | Gobierno y control de las TI |
| ISO/IEC 20000 | Norma certificable de gestión de servicios |
| ISO/IEC 27001 | Sistema de gestión de la seguridad de la información |

Tres ideas de ITIL que se preguntan mucho:

- **Incidente**: algo dejó de funcionar; lo urgente es **restablecer** el servicio.
- **Problema**: la **causa** de uno o varios incidentes.
- **Cambio**: modificar algo de forma controlada, evaluando riesgos y con vuelta atrás.`,
    cards: [
      { q: '¿Diferencia entre incidente y problema?', a: 'El incidente es la interrupción; el problema es su causa.' },
      { q: '¿Qué norma gestiona la seguridad de la información?', a: 'ISO/IEC 27001.' },
      { q: '¿De qué se ocupa COBIT?', a: 'Del gobierno y control de las TI.' },
    ],
  },
];

export const lessonsFor = (subject: string) => LESSONS.filter((l) => l.subject === subject);
