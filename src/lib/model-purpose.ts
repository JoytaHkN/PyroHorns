import { usosCuradosDelModelo } from './smo/reparto';

export type FuenteModelo = 'opencode' | 'claude-code' | 'codex' | 'antigravity' | 'cloud' | 'phone' | 'dsh';

/** Campos declarados por los catálogos de modelos y agentes. */
export interface ModeloDescribible {
  id: string;
  name: string;
  description?: string;
  technical?: string;
  role?: string;
  providerId?: string;
  providerName?: string;
  modelId?: string;
  thinking?: boolean;
  tools?: boolean;
  vision?: boolean;
  context?: number;
  defaultCtx?: number;
  kind?: string;
  cloud?: { provider: string; apiModel: string };
  localAgent?: { runtime: string; provider?: string; model: string };
}

const normalizar = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const limitar = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 170);

function clavesDeModelo(m: ModeloDescribible): string[] {
  const claves = [m.modelId, m.cloud?.apiModel, m.localAgent?.model, m.technical, m.id].filter((x): x is string => !!x);
  return [...new Set(claves.flatMap((x) => [x, x.split('/').at(-1) ?? x]))];
}

function usosCurados(m: ModeloDescribible): string[] {
  return [...new Set(clavesDeModelo(m).flatMap(usosCuradosDelModelo))];
}

function enfoquePorRol(role: string | undefined): string | null {
  if (!role?.trim()) return null;
  const r = normalizar(role);
  if (/program|codigo|code|coder/.test(r)) return 'Construcción y programación';
  if (/plan|arquitect/.test(r)) return 'Planificación y diseño';
  if (/depur|debug/.test(r)) return 'Depuración de errores';
  if (/vision|imagen|foto/.test(r)) return 'Análisis de imágenes';
  if (/investig|research/.test(r)) return 'Investigación y síntesis';
  if (/rapido|flash|fast|haiku|small|mini/.test(r)) return 'Tareas rápidas';
  if (/general|principal|convers|chat/.test(r)) return 'Conversación y apoyo general';
  return null;
}

/** Descripción corta para el selector: perfiles P071, descripción del proveedor y señales de capacidad disponibles. */
export function describirModelo(m: ModeloDescribible, fuente: FuenteModelo): string {
  const explicit = limitar(m.description ?? '');
  if (explicit) return explicit;

  if (fuente === 'opencode' || fuente === 'cloud' || fuente === 'dsh') {
    const usos = usosCurados(m);
    if (usos.length) return limitar(`Recomendado para: ${usos.join(' · ')}.`);
  }

  const id = normalizar(`${m.id} ${m.modelId ?? ''} ${m.technical ?? ''} ${m.name}`);
  if (fuente === 'claude-code' || id.includes('claude-code')) {
    if (/\bopus\b/.test(id)) return 'Planificar y razonar tareas complejas.';
    if (/\bsonnet\b/.test(id)) return 'Construir, programar y depurar proyectos.';
    if (/\bhaiku\b/.test(id)) return 'Resolver tareas rápidas y resumir.';
    return 'Modelo predeterminado de tu plan Claude Code.';
  }
  if (fuente === 'codex' || /\bcodex\b|\bcoder\b/.test(id)) return 'Construir, programar y depurar código.';
  if (fuente === 'antigravity') return 'Planificar y construir con las herramientas del agente.';

  const rol = enfoquePorRol(m.role);
  if (rol) return `Enfoque: ${rol.toLowerCase()}.`;

  const partes: string[] = [];
  if ((fuente === 'opencode' || fuente === 'phone') && m.thinking) partes.push('razonamiento');
  if ((fuente === 'opencode' || fuente === 'phone') && m.tools) partes.push('herramientas');
  if (((fuente === 'opencode' || fuente === 'phone') && m.vision) || m.kind === 'vision' || /\bvision\b|\bvl\b|multimodal|image/.test(id)) {
    partes.push('analizar imágenes');
  }
  const context = m.context ?? m.defaultCtx;
  if ((fuente === 'opencode' || fuente === 'phone') && context && context >= 256_000) partes.push(`contexto largo (${Math.round(context / 1000)}K)`);
  if (/codex|coder|program|code/.test(id)) partes.push('construcción y código');
  if (/reason|thinking|reasoning|opus/.test(id)) partes.push('razonamiento');
  if (/flash|fast|haiku/.test(id)) partes.push('tareas rápidas');

  const unique = [...new Set(partes)];
  if (unique.length) return limitar(`Capacidades: ${unique.join(' · ')}.`);
  if (fuente === 'cloud' || fuente === 'dsh') return 'Uso general; el catálogo no publica su especialidad por tarea.';
  if (fuente === 'opencode') return 'Uso general; OpenCode no publica un perfil de tareas para este modelo.';
  return 'Uso general; no hay una especialidad por tarea publicada.';
}
