/**
 * Sistema de permisos por agente (Fase 4).
 * Cada agente del Taller tiene su propia configuración de capacidades.
 * Los permisos se comprueban en los puntos reales de ejecución (gate, runTool, useTool).
 */
import type { WorkshopAgent } from '@/store/agent';
import type { Access } from './workshop';

export type NivelHerramienta = 'lectura' | 'modificacion' | 'ejecucion' | 'sensible' | 'externa';

export interface ClasificacionHerramienta {
  nombre: string;
  nivel: NivelHerramienta;
  descripcion: string;
}

/** Clasificación de las herramientas del Taller (cloud-agent) según su impacto real. */
export const HERRAMIENTAS_TALLER: ClasificacionHerramienta[] = [
  { nombre: 'list_files', nivel: 'lectura', descripcion: 'Lista archivos del proyecto' },
  { nombre: 'search', nivel: 'lectura', descripcion: 'Busca texto en el proyecto' },
  { nombre: 'read_file', nivel: 'lectura', descripcion: 'Lee un archivo' },
  { nombre: 'graph_query', nivel: 'lectura', descripcion: 'Consulta el mapa del proyecto' },
  { nombre: 'edit_file', nivel: 'modificacion', descripcion: 'Edita parte de un archivo' },
  { nombre: 'write_file', nivel: 'modificacion', descripcion: 'Crea o reemplaza un archivo' },
  { nombre: 'run_command', nivel: 'ejecucion', descripcion: 'Ejecuta un comando en la terminal' },
];

/** Clasificación de las herramientas del chat general (engine.ts). */
export const HERRAMIENTAS_CHAT: ClasificacionHerramienta[] = [
  { nombre: 'listar', nivel: 'lectura', descripcion: 'Lista archivos' },
  { nombre: 'leer', nivel: 'lectura', descripcion: 'Lee un archivo' },
  { nombre: 'notas', nivel: 'lectura', descripcion: 'Busca en las notas' },
  { nombre: 'agenda', nivel: 'lectura', descripcion: 'Consulta la agenda' },
  { nombre: 'escribir', nivel: 'modificacion', descripcion: 'Escribe un archivo' },
  { nombre: 'ejecutar', nivel: 'ejecucion', descripcion: 'Ejecuta un comando' },
  { nombre: 'internet', nivel: 'externa', descripcion: 'Busca en internet' },
];

export const NIVELES_INFO: Record<NivelHerramienta, { label: string; descripcion: string }> = {
  lectura: { label: 'Lectura', descripcion: 'Consulta información sin modificarla' },
  modificacion: { label: 'Modificación', descripcion: 'Crea, edita o elimina archivos' },
  ejecucion: { label: 'Ejecución', descripcion: 'Ejecuta comandos y procesos' },
  sensible: { label: 'Sensible', descripcion: 'Acciones con consecuencias importantes' },
  externa: { label: 'Externa', descripcion: 'Interactúa con servicios externos' },
};

export interface PermisosAgente {
  lectura: boolean;
  modificacion: boolean;
  ejecucion: boolean;
  sensible: boolean;
  externa: boolean;
  /** Nivel máximo de acceso que este agente puede usar (sobreescribe el global si es más restrictivo). */
  accesoMaximo: Access;
  /** Herramientas individuales bloqueadas por nombre (complementa los niveles). */
  bloqueadas: string[];
}

/** Permisos predeterminados: todos los agentes empiezan con todo habilitado para no romper funcionalidad existente. */
export const PERMISOS_DEFAULT: PermisosAgente = {
  lectura: true,
  modificacion: true,
  ejecucion: true,
  sensible: true,
  externa: true,
  accesoMaximo: 'full',
  bloqueadas: [],
};

/** Permisos conservadores para agentes nuevos o desconocidos. */
export const PERMISOS_RESTRICTIVOS: PermisosAgente = {
  lectura: true,
  modificacion: false,
  ejecucion: false,
  sensible: false,
  externa: false,
  accesoMaximo: 'ask',
  bloqueadas: ['run_command', 'ejecutar'],
};

const nivelDeHerramienta = (nombre: string): NivelHerramienta | null => {
  const todas = [...HERRAMIENTAS_TALLER, ...HERRAMIENTAS_CHAT];
  return todas.find((h) => h.nombre === nombre)?.nivel ?? null;
};

export type ResultadoPermiso = 'permitido' | 'denegado' | 'preguntar';

export interface VerificacionPermiso {
  resultado: ResultadoPermiso;
  motivo: string;
  agente: WorkshopAgent;
  herramienta: string;
}

/**
 * Punto central de verificación. Devuelve si el agente puede ejecutar la herramienta.
 * Se llama desde gate() (cloud-agent) y desde followTools/runTool (engine).
 */
export function verificarPermiso(
  agente: WorkshopAgent,
  herramienta: string,
  permisos: PermisosAgente,
  accessGlobal: Access,
): VerificacionPermiso {
  const base = { agente, herramienta };

  if (permisos.bloqueadas.includes(herramienta)) {
    return { ...base, resultado: 'denegado', motivo: `Herramienta «${herramienta}» bloqueada para ${agente}` };
  }

  const nivel = nivelDeHerramienta(herramienta);
  if (nivel && !permisos[nivel]) {
    return { ...base, resultado: 'denegado', motivo: `${agente} no tiene permiso de ${nivel}` };
  }

  const accessEfectivo = ACCESS_ORDER.indexOf(permisos.accesoMaximo) < ACCESS_ORDER.indexOf(accessGlobal)
    ? permisos.accesoMaximo
    : accessGlobal;

  if (accessEfectivo === 'plan') {
    return { ...base, resultado: 'denegado', motivo: 'Modo solo plan' };
  }

  if (nivel === 'modificacion' || nivel === 'ejecucion' || nivel === 'sensible' || nivel === 'externa') {
    if (accessEfectivo === 'ask') {
      return { ...base, resultado: 'preguntar', motivo: `Requiere confirmación (acceso: preguntar)` };
    }
    if (accessEfectivo === 'edits' && (nivel === 'ejecucion' || nivel === 'externa')) {
      return { ...base, resultado: 'preguntar', motivo: `Requiere confirmación (acceso: aceptar ediciones)` };
    }
  }

  return { ...base, resultado: 'permitido', motivo: 'Permitido' };
}

const ACCESS_ORDER: Access[] = ['plan', 'ask', 'edits', 'full'];

/** Calcula el acceso efectivo considerando el límite del agente. */
export function accesoEfectivo(_agente: WorkshopAgent, permisos: PermisosAgente, accessGlobal: Access): Access {
  const maxIdx = ACCESS_ORDER.indexOf(permisos.accesoMaximo);
  const globalIdx = ACCESS_ORDER.indexOf(accessGlobal);
  return ACCESS_ORDER[Math.min(maxIdx, globalIdx)]!;
}
