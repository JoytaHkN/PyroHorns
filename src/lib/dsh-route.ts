/**
 * Qué modelo usa DeepSeek Harness: cualquiera del catálogo de «Agente en la nube» (con la clave que ya guardaste, o sin clave si el
 * servicio la admite) o un servidor local de modelos del teléfono. Identificadores: `cloud:<empresa>:<modelo>` y `local:<servidor>:<modelo>`.
 */
import { CLOUD_COMPANIES } from '@/data/cloud-catalog';
import { getCloudKey } from './cloud';
import { baseOf, type DshRoute } from './dsh';

export const DSH_DEFAULT_MODEL = 'cloud:deepseek:deepseek-flash';

export const dshModelOptions = (): { id: string; label: string }[] =>
  CLOUD_COMPANIES.flatMap((c) => c.models.map((m) => ({ id: `cloud:${c.id}:${m.apiModel}`, label: `${c.name} · ${m.name}` })));

export interface LocalServerInfo {
  id: string;
  /** Dirección tipo http://127.0.0.1:8080/v1 */
  baseURL: string;
  context?: number;
}

/** Resuelve el modelo elegido a una ruta de dsh. Lanza un error legible si falta algo (p. ej. la clave). */
export async function dshRouteFor(modelId: string | undefined, locals: LocalServerInfo[] = []): Promise<DshRoute> {
  const [kind, owner, ...rest] = (modelId || DSH_DEFAULT_MODEL).split(':');
  const model = rest.join(':');
  if (!owner || !model) throw new Error('Elige un modelo para DeepSeek Harness.');
  if (kind === 'local') {
    const server = locals.find((s) => s.id === owner);
    if (!server) throw new Error('Ese servidor local no está encendido. Enciéndelo en Explorar → «Servidores de modelos».');
    return { kind: 'openai', id: `local-${owner}`.slice(0, 31), baseURL: server.baseURL, model, ...(server.context ? { context: server.context } : {}) };
  }
  const company = CLOUD_COMPANIES.find((c) => c.id === owner);
  if (!company) throw new Error('No conozco esa empresa de modelos.');
  const key = (await getCloudKey(company.id as Parameters<typeof getCloudKey>[0]).catch(() => null)) ?? '';
  if (company.id === 'deepseek') {
    if (!key) throw new Error('Falta tu clave de DeepSeek: pégala en Ajustes → Agente en la nube.');
    return { kind: 'deepseek', key, model };
  }
  if (!key && !company.keyless && company.id !== 'opencode') throw new Error(`Falta tu clave de ${company.name}: pégala en Ajustes → Agente en la nube.`);
  const base = baseOf(company.chatUrl);
  if (!base) throw new Error(`${company.name} no usa el formato estándar; elige otro modelo.`);
  return { kind: 'openai', id: company.id.replace(/[^a-z0-9-]/g, '-').replace(/^[^a-z]/, 'x'), baseURL: base, model, key: key || (company.id === 'opencode' ? 'public' : 'sin-clave') };
}
