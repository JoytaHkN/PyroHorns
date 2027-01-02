// «Método de proyecto» (P109, etapa 1): cuándo empieza, las fases y sus botones, los textos (completo y compacto), el avance de
// tasks.md, el comando de Spec Kit y el estado por proyecto con el que se envuelve cada mensaje del Taller.
import {
  AUTO,
  COMPACTO_MAX,
  CONSTITUCION,
  FASES,
  MAX_SEGUIDOS,
  METODO_PREDETERMINADO,
  actua,
  aprobar,
  avanceDeTareas,
  avisoFin,
  debeEmpezar,
  envolver,
  esCompacto,
  esDeApp,
  esPequeno,
  instruccionFase,
  integracionSpecKit,
  limpiarConfig,
  mensajeAuto,
  nombreCarpeta,
  pideCrear,
  pista,
  rutas,
  saltar,
  siguienteCarpeta,
  specKitComando,
  textoAvance,
  trasTurno,
  volver,
  type Fase,
  type Paradas,
} from '@/lib/metodo-proyecto';
import { metodoAccion, metodoActivo, metodoEnvio, metodoTrasTurno, useMetodo } from '@/store/metodo-proyecto';
import { RESUME_MESSAGE } from '@/lib/claude-usage';
import { handoffMessage } from '@/lib/smo/agent-relief';
import { check, done } from './helpers';

// --- ¿Pide crear algo nuevo? ---
for (const t of [
  'Crea una app de notas con recordatorios',
  'hazme un juego de memoria para mi hija',
  'Quiero una página web para mi negocio',
  'necesito una herramienta que ordene mis fotos',
  'Desarróllame una API para el inventario',
  'agrega una pantalla nueva de ajustes',
  'CREA UN BOT DE TELEGRAM',
  'crea nueva pantalla de perfil',
]) check(pideCrear(t), `pide crear: «${t}»`);
for (const t of [
  'Explica cómo está estructurado este proyecto',
  'Encuentra y corrige un error',
  'Escribe pruebas para el código que cambié',
  'Revisa mis cambios sin confirmar',
  'arregla el botón de la app',
  '¿cómo creo una app?',
  'haz las pruebas del programa',
  'sube los cambios',
  '',
]) check(!pideCrear(t), `no pide crear: «${t}»`);

// Lo pequeño va directo con «Siempre».
check(esPequeno('¿Qué hace este archivo?') && esPequeno('qué hace esto') && esPequeno('Explica el login') && esPequeno('corrige el error del login por favor') && esPequeno('sigue'), 'preguntas, consultas y arreglos cortos son pequeños');
check(!esPequeno('Mejora el diseño de la pantalla de inicio para que se vea moderna'), 'un cambio grande no es pequeño');

// Mensajes de la app.
check(esDeApp('/understand') && esDeApp('Relevo: Claude Code llegó…') && esDeApp(`${AUTO} Sigue con la fase Plan.`) && !esDeApp('Crea una app'), 'órdenes, relevos y mensajes del método son de la app');

// Cuándo empieza, según «Cuándo se usa».
check(debeEmpezar('al-crear', 'Crea una app de notas') && !debeEmpezar('al-crear', 'Mejora el diseño de la pantalla de inicio para que se vea moderna'), 'al pedir crear: solo lo que pide crear');
check(!debeEmpezar('siempre', 'Mejora el diseño de la pantalla de inicio para que se vea moderna') && !debeEmpezar('siempre', '¿qué hace esto?'), 'siempre: un cambio mediano va directo (P038 6a)');
check(debeEmpezar('siempre', 'Agrega una pantalla de registro con correo y contraseña') && debeEmpezar('siempre', 'Implementa un módulo de pagos con tarjeta'), 'siempre: una función nueva empieza el método');
check(!debeEmpezar('siempre', 'Agrega el botón de compartir al menú de la nota'), 'siempre: agregar algo a lo que existe va directo');
check(!debeEmpezar('donde-active', 'Cambia los colores del menú lateral a tonos oscuros'), 'solo donde lo active: igual que siempre, los cambios van directo');
check(debeEmpezar('siempre', 'corrige el login y crea una pantalla nueva de registro'), 'siempre: si además pide crear, empieza');
check(!debeEmpezar('apagado', 'Crea una app de notas'), 'apagado: nunca');
check(!debeEmpezar('siempre', '/understand') && !debeEmpezar('al-crear', `${AUTO} Aprobado. Sigue con la fase Plan.`), 'lo de la app nunca empieza un método');
check(actua('al-crear', false) && actua('siempre', undefined) && !actua('apagado', true) && actua('donde-active', true) && !actua('donde-active', false) && !actua('donde-active', undefined), 'dónde actúa según el ajuste y el interruptor del proyecto');

// Ajustes guardados: se limpian.
check(JSON.stringify(limpiarConfig(null)) === JSON.stringify(METODO_PREDETERMINADO) && METODO_PREDETERMINADO.cuando === 'al-crear' && METODO_PREDETERMINADO.paradas === 'esperar', 'predeterminado: al pedir crear y esperar aprobación');
check(limpiarConfig({ cuando: 'siempre', paradas: 'seguido' }).cuando === 'siempre' && limpiarConfig({ cuando: 'zzz', paradas: 3 }).paradas === 'esperar', 'valores viejos o dañados vuelven al predeterminado');
check(JSON.stringify(limpiarConfig({ porFase: { plan: 'codex', hacer: 'zzz', xx: 'claude' } }).porFase) === JSON.stringify({ plan: 'codex' }), 'un agente por fase: se guardan solo fases y agentes válidos');
check(JSON.stringify(limpiarConfig(null).porFase) === '{}', 'un agente por fase: por defecto ninguno');

// --- Carpetas ---
check(nombreCarpeta('Crea una app de notas con recordatorios') === 'app-notas-recordatorios', 'nombre de carpeta sin palabras vacías');
check(nombreCarpeta('¡Hazme un juego de memoria rápido y bonito para niños!') === 'juego-memoria-rapido-bonito', 'sin acentos ni signos, como mucho 4 palabras');
check(nombreCarpeta('crea una') === 'proyecto' && nombreCarpeta('x'.repeat(200)).length <= 40, 'nombre de reserva y con tope');
check(siguienteCarpeta([], 'Crea una app de notas') === 'specs/001-app-notas', 'la primera es la 001');
check(siguienteCarpeta(['001-uno', '007-siete', 'notas', '003-tres'], 'Crea un bot') === 'specs/008-bot', 'sigue al número más alto');
check(/^specs\/[\w.-]+$/.test(siguienteCarpeta([], 'Crea una app "rara" con `comillas` y ; punto y coma $(rm -rf)')), 'la carpeta nunca lleva caracteres peligrosos');
const r = rutas('specs/001-app');
check(r.spec === 'specs/001-app/spec.md' && r.plan === 'specs/001-app/plan.md' && r.tareas === 'specs/001-app/tasks.md' && r.constitucion === '.specify/memory/constitution.md', 'rutas como en Spec Kit');

// --- Avance de tasks.md ---
const md = [
  '# Tareas',
  '## Preparación',
  '- [x] T001 Crear la estructura (src/)',
  '- [X] T002 Configurar pruebas',
  '## Núcleo',
  '- [ ] T003 [P] Pantalla de notas (src/notas.tsx)',
  '* [ ] T004 Guardar notas',
  '1. [x] T005 Algo numerado',
  '```md',
  '- [ ] esto es un ejemplo dentro de código',
  '```',
  '- [] mal escrita: no cuenta',
  'Texto suelto',
].join('\n');
const av = avanceDeTareas(md);
check(av.hechas === 3 && av.total === 5, `cuenta las casillas (${av.hechas}/${av.total})`);
check(av.siguiente === 'T003 [P] Pantalla de notas (src/notas.tsx)', 'la siguiente es la primera sin marcar');
check(avanceDeTareas('').total === 0 && avanceDeTareas('- [x] a\r\n- [x] b').siguiente === null && avanceDeTareas('- [x] a\r\n- [x] b').hechas === 2, 'vacío y con saltos de Windows');
check(textoAvance(av) === '3/5 tareas' && textoAvance(null) === '' && textoAvance({ hechas: 0, total: 0, siguiente: null }) === '', 'texto del avance');

// --- Textos de cada fase ---
const larga = siguienteCarpeta(['998-x'], 'Crea una aplicación gigantesca supercalifragilística interplanetaria con muchísimas cosas');
const todas: Fase[] = [...FASES, 'hecho'];
for (const paradas of ['esperar', 'seguido'] as Paradas[]) {
  for (const fase of todas) {
    const compacta = instruccionFase({ fase, carpeta: larga, paradas, compacto: true, siguiente: 'T012 '.padEnd(200, 'x') });
    check(compacta.length <= COMPACTO_MAX, `compacta ≤ ${COMPACTO_MAX} (${fase}, ${paradas}: ${compacta.length})`);
    const completa = instruccionFase({ fase, carpeta: larga, paradas, compacto: false, siguiente: 'T012 algo' });
    check(completa.length > compacta.length && completa.length < 3000 && completa.includes(larga) && completa.includes(CONSTITUCION), `completa con la carpeta y la constitución (${fase}, ${paradas}: ${completa.length})`);
  }
}
const env = envolver({ fase: 'plan', carpeta: 'specs/001-app', paradas: 'esperar', texto: 'usa SQLite', compacto: false });
check(env.endsWith('[Mensaje del usuario:]\nusa SQLite') && env.includes('Plan') && env.includes('specs/001-app/plan.md') && env.indexOf('Plan') < env.indexOf('usa SQLite'), 'el mensaje va al final, tras la instrucción de la fase');
check(envolver({ fase: 'idea', carpeta: 'specs/001-a', paradas: 'esperar', texto: 'x', compacto: false }).includes('preguntas') && envolver({ fase: 'idea', carpeta: 'specs/001-a', paradas: 'seguido', texto: 'x', compacto: false }).includes('Suposiciones'), 'Idea: con «Esperar» pregunta; con «Seguido» anota suposiciones');
check(envolver({ fase: 'hacer', carpeta: 'specs/001-a', paradas: 'esperar', texto: 'x', compacto: false, siguiente: 'T004 Guardar notas' }).includes('T004 Guardar notas'), 'Hacer dice por qué tarea seguir');
check(esCompacto('local') && !esCompacto('claude') && !esCompacto('cloud') && !esCompacto('codex'), 'compacto solo para el Agente local');

// --- Botones ---
check(aprobar('idea')?.fase === 'aclarar' && aprobar('aclarar')?.fase === 'plan' && aprobar('plan')?.fase === 'tareas' && aprobar('tareas')?.fase === 'hacer', 'aprobar pasa a la fase siguiente');
check(aprobar('plan')?.enviar === mensajeAuto.aprobado('tareas') && aprobar('hacer')?.fase === 'hacer' && aprobar('hacer')?.enviar === mensajeAuto.tareas && aprobar('hecho') === null, 'en Hacer, aprobar sigue con las tareas; terminado no hace nada');
check(volver('idea') === null && volver('aclarar') === 'idea' && volver('hacer') === 'tareas' && volver('hecho') === 'hacer', 'volver a la fase anterior');
check(saltar().fase === 'hacer' && saltar().enviar === mensajeAuto.saltar, 'saltar al código');
check(Object.values({ a: mensajeAuto.aprobado('plan'), b: mensajeAuto.sigue('plan'), c: mensajeAuto.tareas, d: mensajeAuto.saltar }).every((t) => esDeApp(t)), 'los mensajes automáticos se reconocen como de la app');

// --- Tras cada turno ---
const sin = { avance: null, hechasAntes: 0, seguidos: 0 };
const e = (fase: Fase, extra: Partial<Parameters<typeof trasTurno>[0]> = {}) => trasTurno({ fase, paradas: 'esperar', ...sin, ...extra });
const s = (fase: Fase, extra: Partial<Parameters<typeof trasTurno>[0]> = {}) => trasTurno({ fase, paradas: 'seguido', ...sin, ...extra });
check(e('idea').fase === 'aclarar' && e('idea').enviar === null, 'esperar: tras Idea queda en Aclarar esperando tus respuestas');
check(e('aclarar').fase === 'aclarar' && e('aclarar').enviar === null, 'esperar: parada tras Aclarar');
check(e('plan').fase === 'plan' && e('plan').enviar === null, 'esperar: parada tras Plan');
const conTareas = { avance: { hechas: 0, total: 4, siguiente: 'T001' } };
check(e('tareas', conTareas).fase === 'tareas' && e('tareas', conTareas).enviar === null && e('tareas', conTareas).aviso === null, 'esperar: parada tras Tareas, antes de Hacer (P038 6b)');
check(e('tareas').fase === 'tareas' && e('tareas').enviar === null && e('tareas').aviso === null, 'sin tasks.md no pasa a Hacer');
check(s('idea').enviar === mensajeAuto.sigue('aclarar') && s('aclarar').fase === 'plan' && s('plan').fase === 'tareas' && s('tareas', conTareas).fase === 'hacer', 'seguido: todas las fases sin parar');
check(s('tareas').aviso === 'detenido', 'seguido: avisa si se detiene');
const hacer = (hechas: number, antes: number, seguidos = 0, paradas: Paradas = 'esperar') => trasTurno({ fase: 'hacer', paradas, avance: { hechas, total: 4, siguiente: hechas < 4 ? 'T' : null }, hechasAntes: antes, seguidos });
check(hacer(2, 0).enviar === mensajeAuto.tareas && hacer(2, 0).seguidos === 1, 'Hacer sigue solo mientras avanza');
check(hacer(2, 2).enviar === null && hacer(2, 2).fase === 'hacer', 'si no avanzó, se detiene');
check(hacer(3, 2, MAX_SEGUIDOS).enviar === null, `como mucho ${MAX_SEGUIDOS} veces seguidas sin un mensaje tuyo`);
check(hacer(4, 2).fase === 'hecho' && hacer(4, 2).aviso === null && hacer(4, 2, 0, 'seguido').aviso === 'hecho', 'todas marcadas: terminado (y aviso con «Seguido»)');
check(e('hecho').fase === 'hecho' && e('hecho').enviar === null, 'terminado se queda quieto');
check(avisoFin('hecho', 'notas', 'hecho', { hechas: 4, total: 4, siguiente: null }).text.includes('4') && avisoFin('detenido', 'notas', 'tareas', null).text.includes('Tareas'), 'avisos al celular');
check(pista('aclarar', 'esperar', null).includes('Aprobar y seguir') && pista('hacer', 'esperar', av).includes('3/5'), 'la franja dice qué hacer');

// --- Spec Kit real ---
const cmd = specKitComando("/workspace/mi 'app'", 'claude');
check(cmd.includes('pipx install specify-cli==1.5.1') && cmd.includes("cd '/workspace/mi '\\''app'\\''' && specify init --here --integration claude"), 'comando de Spec Kit con la ruta citada');
check(!cmd.includes('--force') && !cmd.endsWith('\r') && !cmd.endsWith('\n'), 'sin forzar ni ejecutar (queda escrito)');
check(integracionSpecKit('codex') === 'codex' && integracionSpecKit('opencode') === 'opencode' && integracionSpecKit('agy') === 'agy' && integracionSpecKit('dsh') === 'dsh' && integracionSpecKit('cloud') === 'none' && integracionSpecKit('local') === 'none', 'integración según el agente');

// --- Estado por proyecto y envío del Taller ---
(globalThis as { __agentShim?: unknown }).__agentShim = { linux: () => ({ workspace: '/tmp/no-existe-p109' }) };
const P = '/workspace/notas';
const st = () => useMetodo.getState();
check(metodoEnvio(P, '¿qué hace esto?', 'claude') === '¿qué hace esto?' && !st().proyectos[P]?.metodo, 'una pregunta va tal cual y no empieza nada');
const w1 = metodoEnvio(P, 'Crea una app de notas', 'claude');
check(st().proyectos[P]?.metodo?.fase === 'idea' && st().proyectos[P]?.metodo?.carpeta === 'specs/001-app-notas', 'pedir crear empieza el método en Idea');
check(w1.includes('fase 1 de 5: Idea') && w1.endsWith('Crea una app de notas'), 'el agente recibe la fase y el mensaje');
check(metodoEnvio(P, '/understand', 'claude', 'app') === '/understand', 'las órdenes de la app van tal cual');
// El turno de Idea terminó bien: con «Esperar», queda en Aclarar sin mandar nada.
// Sin spec.md el método no avanza en falso: se queda en Idea (y la franja lo dice).
metodoEnvio(P, 'Crea una app de notas', 'claude');
check(metodoTrasTurno(P, false) === null && st().proyectos[P]?.metodo?.fase === 'idea', 'sin spec.md, Idea no avanza');
check(pista('idea', 'esperar', null).includes('spec.md'), 'la franja dice que falta spec.md');
(globalThis as { __fsExists?: Set<string> }).__fsExists = new Set(['file:///tmp/no-existe-p109/notas/specs/001-app-notas/spec.md']);
metodoEnvio(P, 'Crea una app de notas', 'claude');
check(metodoTrasTurno(P, false) === null && st().proyectos[P]?.metodo?.fase === 'aclarar', 'tras Idea, Aclarar espera tus respuestas');
check(metodoEnvio(P, 'sí, con etiquetas', 'local').includes('Aclarar') && metodoEnvio(P, 'sí, con etiquetas', 'local').length < COMPACTO_MAX + 40, 'tus respuestas van con Aclarar (compacto para el local)');
// Un turno con error no avanza.
metodoEnvio(P, 'sí', 'claude');
check(metodoTrasTurno(P, true) === null && st().proyectos[P]?.metodo?.fase === 'aclarar', 'con error o «Detenido» no avanza');
check(metodoTrasTurno(P, false) === null, 'sin turno pendiente no hace nada');
// Botones.
const t1 = metodoAccion(P, 'aprobar');
check(t1 === mensajeAuto.aprobado('plan') && st().proyectos[P]?.metodo?.fase === 'plan', '«Aprobar y seguir» pasa al Plan y da el mensaje');
check(metodoEnvio(P, t1!, 'claude', 'seguir').includes('Plan'), 'el mensaje del botón va con la instrucción del Plan');
check(metodoTrasTurno(P, false) === null && st().proyectos[P]?.metodo?.fase === 'plan', 'parada tras el Plan');
check(metodoAccion(P, 'volver') === null && st().proyectos[P]?.metodo?.fase === 'aclarar', '«Volver» cambia de fase sin mandar nada');
check(metodoAccion(P, 'saltar') === mensajeAuto.saltar && st().proyectos[P]?.metodo?.fase === 'hacer', '«Saltar al código» va a Hacer');
// Relevo: la vuelta del cupo y el traspaso llevan la fase, pero no empiezan un método donde no lo hay.
const relevo = handoffMessage({ request: 'Crea una app de notas', limited: ['Claude Code'], work: { steps: [], files: [], lastText: null } });
check(metodoEnvio(P, relevo, 'codex', 'seguir').includes('Fase Hacer') && metodoEnvio(P, RESUME_MESSAGE, 'claude', 'seguir').includes('Fase Hacer'), 'relevo y vuelta del cupo siguen con la fase');
const Q = '/workspace/otro';
check(metodoEnvio(Q, relevo, 'codex', 'seguir') === relevo && metodoEnvio(Q, RESUME_MESSAGE, 'claude', 'seguir') === RESUME_MESSAGE && !st().proyectos[Q]?.metodo, 'sin método, «seguir» no empieza uno');
// «Empezar con mi próximo mensaje».
st().armar(Q, true);
check(metodoEnvio(Q, 'mejoras varias', 'claude').includes('Idea') && st().proyectos[Q]?.metodo?.fase === 'idea' && !st().proyectos[Q]?.armado, 'armado: el próximo mensaje empieza aunque no lo parezca');
// Ajustes.
st().setConfig({ cuando: 'apagado' });
check(metodoEnvio(P, 'sigue', 'claude') === 'sigue' && metodoActivo(st(), P) === null && metodoAccion(P, 'aprobar') === null, 'apagado: nada se envuelve ni se muestra');
st().setConfig({ cuando: 'donde-active' });
check(metodoActivo(st(), P) === null, 'solo donde lo active: sin el interruptor no guía');
st().setActivo(P, true);
check(metodoActivo(st(), P)?.fase === 'hacer', 'con el interruptor, sigue donde iba');
st().terminar(P);
check(!st().proyectos[P]?.metodo && st().proyectos[P]?.activo === true, '«Dejar el método» quita la fase y conserva el interruptor');
st().setConfig({ cuando: 'zzz' as never });
check(st().config.cuando === 'al-crear', 'un ajuste inválido vuelve al predeterminado');

done();
