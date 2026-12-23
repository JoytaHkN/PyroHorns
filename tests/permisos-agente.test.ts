/** Pruebas del sistema de permisos por agente (Fase 4). */
import { check, done } from './helpers';

// --- Tipos replicados (sin zustand) ---
type Access = 'plan' | 'ask' | 'edits' | 'full';
type NivelHerramienta = 'lectura' | 'modificacion' | 'ejecucion' | 'sensible' | 'externa';
type WorkshopAgent = 'claude' | 'codex' | 'opencode' | 'agy' | 'dsh' | 'cloud' | 'local';

interface PermisosAgente {
  lectura: boolean;
  modificacion: boolean;
  ejecucion: boolean;
  sensible: boolean;
  externa: boolean;
  accesoMaximo: Access;
  bloqueadas: string[];
}

const PERMISOS_DEFAULT: PermisosAgente = {
  lectura: true, modificacion: true, ejecucion: true,
  sensible: true, externa: true, accesoMaximo: 'full', bloqueadas: [],
};

const PERMISOS_RESTRICTIVOS: PermisosAgente = {
  lectura: true, modificacion: false, ejecucion: false,
  sensible: false, externa: false, accesoMaximo: 'ask', bloqueadas: ['run_command', 'ejecutar'],
};

// Clasificación de herramientas
const HERRAMIENTAS: Record<string, NivelHerramienta> = {
  list_files: 'lectura', search: 'lectura', read_file: 'lectura', graph_query: 'lectura',
  edit_file: 'modificacion', write_file: 'modificacion',
  run_command: 'ejecucion',
  listar: 'lectura', leer: 'lectura', notas: 'lectura', agenda: 'lectura',
  escribir: 'modificacion', ejecutar: 'ejecucion', internet: 'externa',
};

type ResultadoPermiso = 'permitido' | 'denegado' | 'preguntar';

const ACCESS_ORDER: Access[] = ['plan', 'ask', 'edits', 'full'];

function verificarPermiso(_agente: WorkshopAgent, herramienta: string, permisos: PermisosAgente, accessGlobal: Access): { resultado: ResultadoPermiso; motivo: string } {
  if (permisos.bloqueadas.includes(herramienta)) return { resultado: 'denegado', motivo: 'bloqueada' };
  const nivel = HERRAMIENTAS[herramienta];
  if (nivel && !permisos[nivel]) return { resultado: 'denegado', motivo: `sin ${nivel}` };
  const maxIdx = ACCESS_ORDER.indexOf(permisos.accesoMaximo);
  const globalIdx = ACCESS_ORDER.indexOf(accessGlobal);
  const efectivo = ACCESS_ORDER[Math.min(maxIdx, globalIdx)]!;
  if (efectivo === 'plan') return { resultado: 'denegado', motivo: 'solo plan' };
  if (nivel === 'modificacion' || nivel === 'ejecucion' || nivel === 'sensible' || nivel === 'externa') {
    if (efectivo === 'ask') return { resultado: 'preguntar', motivo: 'preguntar' };
    if (efectivo === 'edits' && (nivel === 'ejecucion' || nivel === 'externa')) return { resultado: 'preguntar', motivo: 'edits+ejecucion' };
  }
  return { resultado: 'permitido', motivo: 'ok' };
}

function accesoEfectivo(_agente: WorkshopAgent, permisos: PermisosAgente, global: Access): Access {
  return ACCESS_ORDER[Math.min(ACCESS_ORDER.indexOf(permisos.accesoMaximo), ACCESS_ORDER.indexOf(global))]!;
}

// --- Pruebas de verificarPermiso ---

check(verificarPermiso('claude', 'read_file', PERMISOS_DEFAULT, 'full').resultado === 'permitido', 'lectura con permisos totales → permitido');
check(verificarPermiso('claude', 'edit_file', PERMISOS_DEFAULT, 'full').resultado === 'permitido', 'modificación con acceso total → permitido');
check(verificarPermiso('claude', 'run_command', PERMISOS_DEFAULT, 'full').resultado === 'permitido', 'ejecución con acceso total → permitido');

// Herramienta bloqueada
const conBloqueo: PermisosAgente = { ...PERMISOS_DEFAULT, bloqueadas: ['run_command'] };
check(verificarPermiso('codex', 'run_command', conBloqueo, 'full').resultado === 'denegado', 'herramienta bloqueada → denegado');
check(verificarPermiso('codex', 'edit_file', conBloqueo, 'full').resultado === 'permitido', 'otra herramienta no bloqueada → permitido');

// Nivel desactivado
const sinMod: PermisosAgente = { ...PERMISOS_DEFAULT, modificacion: false };
check(verificarPermiso('opencode', 'edit_file', sinMod, 'full').resultado === 'denegado', 'modificación desactivada → denegado');
check(verificarPermiso('opencode', 'read_file', sinMod, 'full').resultado === 'permitido', 'lectura sigue activa');

// Acceso máximo limita
check(verificarPermiso('dsh', 'edit_file', PERMISOS_DEFAULT, 'ask').resultado === 'preguntar', 'acceso ask con modificación → preguntar');
check(verificarPermiso('dsh', 'run_command', PERMISOS_DEFAULT, 'ask').resultado === 'preguntar', 'acceso ask con ejecución → preguntar');
check(verificarPermiso('dsh', 'read_file', PERMISOS_DEFAULT, 'ask').resultado === 'permitido', 'acceso ask con lectura → permitido');

// Acceso plan
check(verificarPermiso('agy', 'read_file', PERMISOS_DEFAULT, 'plan').resultado === 'denegado', 'modo plan → todo denegado');

// Acceso edits con ejecución
check(verificarPermiso('cloud', 'edit_file', PERMISOS_DEFAULT, 'edits').resultado === 'permitido', 'edits permite modificación');
check(verificarPermiso('cloud', 'run_command', PERMISOS_DEFAULT, 'edits').resultado === 'preguntar', 'edits pide confirmar ejecución');
check(verificarPermiso('cloud', 'internet', PERMISOS_DEFAULT, 'edits').resultado === 'preguntar', 'edits pide confirmar externa');

// Permisos restrictivos
check(verificarPermiso('local', 'read_file', PERMISOS_RESTRICTIVOS, 'full').resultado === 'permitido', 'restrictivo permite lectura');
check(verificarPermiso('local', 'edit_file', PERMISOS_RESTRICTIVOS, 'full').resultado === 'denegado', 'restrictivo deniega modificación');
check(verificarPermiso('local', 'run_command', PERMISOS_RESTRICTIVOS, 'full').resultado === 'denegado', 'restrictivo deniega ejecución (bloqueada + nivel off)');

// Acceso efectivo
check(accesoEfectivo('claude', PERMISOS_DEFAULT, 'full') === 'full', 'acceso efectivo full + full = full');
check(accesoEfectivo('claude', { ...PERMISOS_DEFAULT, accesoMaximo: 'ask' }, 'full') === 'ask', 'acceso efectivo ask + full = ask');
check(accesoEfectivo('claude', PERMISOS_DEFAULT, 'edits') === 'edits', 'acceso efectivo full + edits = edits');
check(accesoEfectivo('claude', { ...PERMISOS_DEFAULT, accesoMaximo: 'plan' }, 'ask') === 'plan', 'acceso efectivo plan + ask = plan');

// --- Pruebas del store (simulado) ---
const store: Partial<Record<WorkshopAgent, PermisosAgente>> = {};
const permisosDe = (a: WorkshopAgent) => store[a] ?? PERMISOS_DEFAULT;
const setPermisos = (a: WorkshopAgent, p: Partial<PermisosAgente>) => { store[a] = { ...permisosDe(a), ...p }; };
const resetPermisos = (a: WorkshopAgent) => { delete store[a]; };

check(permisosDe('claude').accesoMaximo === 'full', 'agente sin personalizar devuelve default');
setPermisos('claude', { accesoMaximo: 'ask' });
check(permisosDe('claude').accesoMaximo === 'ask', 'setPermisos cambia el acceso máximo');
check(permisosDe('claude').lectura === true, 'setPermisos no toca otros campos');
resetPermisos('claude');
check(permisosDe('claude').accesoMaximo === 'full', 'resetPermisos restaura el default');

setPermisos('codex', { ejecucion: false });
check(permisosDe('codex').ejecucion === false, 'desactivar nivel se persiste');
check(permisosDe('opencode').ejecucion === true, 'otro agente no afectado');

// Registro de permisos (simulado)
interface Reg { agente: WorkshopAgent; herramienta: string; resultado: string }
const registro: Reg[] = [];
const registrar = (e: Reg) => { registro.unshift(e); if (registro.length > 100) registro.length = 100; };

registrar({ agente: 'claude', herramienta: 'run_command', resultado: 'permitido' });
registrar({ agente: 'dsh', herramienta: 'edit_file', resultado: 'denegado' });
check(registro.length === 2, 'registra entradas');
check(registro[0]!.agente === 'dsh', 'más reciente primero');

// Herramienta desconocida
check(verificarPermiso('claude', 'herramienta_futura', PERMISOS_DEFAULT, 'full').resultado === 'permitido', 'herramienta desconocida con permisos default → permitido');

// Doble bloqueo (nivel off + bloqueada)
const doble: PermisosAgente = { ...PERMISOS_DEFAULT, ejecucion: false, bloqueadas: ['run_command'] };
check(verificarPermiso('agy', 'run_command', doble, 'full').resultado === 'denegado', 'doble bloqueo → denegado');

// --- Pruebas del agente local (P13.1) ---
// El agente 'local' debe pasar por verificarPermiso igual que 'cloud'
check(verificarPermiso('local', 'run_command', PERMISOS_DEFAULT, 'full').resultado === 'permitido', 'local: ejecución con permisos totales → permitido');
check(verificarPermiso('local', 'run_command', { ...PERMISOS_DEFAULT, ejecucion: false }, 'full').resultado === 'denegado', 'local: ejecución desactivada → denegado');
check(verificarPermiso('local', 'edit_file', { ...PERMISOS_DEFAULT, bloqueadas: ['edit_file'] }, 'full').resultado === 'denegado', 'local: herramienta bloqueada → denegado');
check(verificarPermiso('local', 'write_file', PERMISOS_DEFAULT, 'ask').resultado === 'preguntar', 'local: modificación con ask → preguntar');
check(verificarPermiso('local', 'read_file', PERMISOS_RESTRICTIVOS, 'full').resultado === 'permitido', 'local: restrictivo permite lectura');
check(verificarPermiso('local', 'run_command', PERMISOS_RESTRICTIVOS, 'full').resultado === 'denegado', 'local: restrictivo deniega ejecución');

// --- Niveles sin herramientas (P14.1) ---
// 'sensible' y 'externa' no tienen herramientas del Taller asociadas
const herramientasTaller = ['list_files', 'search', 'read_file', 'graph_query', 'edit_file', 'write_file', 'run_command'];
const nivelesTaller = new Set(herramientasTaller.map((h) => HERRAMIENTAS[h]));
check(!nivelesTaller.has('sensible'), 'ninguna herramienta del Taller es sensible');
check(!nivelesTaller.has('externa'), 'ninguna herramienta del Taller es externa');

done();
