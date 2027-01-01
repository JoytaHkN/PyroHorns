/**
 * DeepSeek Harness (`dsh`, MIT, deepseek-ai/deepseek-harness) en el Debian de la app, como agente del Taller.
 * Un proceso por turno: `dsh --profile headless --json` (una línea JSON por evento; formas comprobadas con la versión 0.3.0-rc.4 el 2026-12-22)
 * y la conversación se retoma con `--session-id`. El modelo sale de una «ruta»: DeepSeek oficial (con clave) o cualquier servidor
 * compatible con OpenAI (OpenCode Zen gratis, llama.cpp/Ollama en este teléfono…), declarada en un parche YAML que se escribe en cada turno.
 * Aviso: el entorno envía a la API de DeepSeek datos de uso (ver docs de dsh); con otras rutas solo habla con ese servidor.
 */
import type { Access } from './workshop';
import type { WorkshopEvent } from './workshop-agents';

export const DSH = {
  version: '0.3.0-rc.4',
  /** Huella (integridad npm) del paquete publicado; si no coincide, no se instala. */
  integrity: 'sha512-oFCpk2UMNSwwVECCq7HIbOD7zwg7z9CXkaDKXhUd00AdsE7fG6WFd4P32AN+qmO+uwvloK5QqHMReu1823p37Q==',
  /** Node que exige el paquete (el Debian de la app trae 24.24.0). */
  node: '24.22.3',
  megabytes: 330,
} as const;

export type DshRoute =
  | { kind: 'deepseek'; key: string; model?: string }
  | { kind: 'openai'; id: string; baseURL: string; model: string; key?: string; context?: number };

/** La base de la API (sin «/chat/completions»), o null si la dirección no sigue ese formato. */
export const baseOf = (chatUrl: string): string | null => (chatUrl.endsWith('/chat/completions') ? chatUrl.slice(0, -'/chat/completions'.length) : null);

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
const ROUTE_ID = /^[a-z][a-z0-9-]{0,30}$/;

/** Parche YAML (en una línea, es JSON) que fija el modelo del agente y, si hace falta, declara la ruta. */
export function dshPatch(route: DshRoute): string {
  if (route.kind === 'deepseek') {
    return JSON.stringify([{ id: 'agent-default-model', config: { provider: 'deepseek-official', model: route.model || 'deepseek-flash' } }]);
  }
  if (!ROUTE_ID.test(route.id)) throw new Error('Nombre de ruta no válido.');
  return JSON.stringify([
    {
      id: 'llm-pi-ai',
      config: {
        providers: {
          [route.id]: {
            api: 'openai-completions',
            baseURL: route.baseURL,
            apiKeyEnv: 'DSH_ROUTE_KEY',
            defaultContextWindow: route.context ?? 32768,
            models: [{ id: route.model }],
          },
        },
      },
    },
    { id: 'agent-default-model', config: { provider: route.id, model: route.model } },
  ]);
}

/** Sandbox: en el Debian de la app no hay backend de aislamiento, así que «workspace-write» no puede ejecutar nada. */
export const dshPermission = (access: Access): { mode: 'read-only' | 'danger-full-access'; exact: boolean } =>
  access === 'full' ? { mode: 'danger-full-access', exact: true } : { mode: 'read-only', exact: access === 'plan' };

export interface DshTurn {
  prompt: string;
  route: DshRoute;
  access: Access;
  cwd?: string;
  sessionId?: string;
}

const HOME = '$HOME/dsh-home';

/** Instalación (una vez): npm global con la versión fijada y su huella verificada. */
export const dshInstallScript = (): string =>
  [
    'set -e',
    'command -v node >/dev/null || { echo "Falta Node.js: abre la terminal una vez para que se instale."; exit 1; }',
    `[ "$(cat /usr/local/bin/.dsh-version 2>/dev/null)" = "${DSH.version}" ] && command -v dsh >/dev/null && exit 0`,
    `got=$(npm view @deepseek-ai/dsh@${DSH.version} dist.integrity)`,
    `[ "$got" = "${DSH.integrity}" ] || { echo "La huella del paquete no coincide: no se instala."; exit 1; }`,
    `npm install -g --ignore-scripts --no-audit --no-fund @deepseek-ai/dsh@${DSH.version}`,
    // Prueba de humo: si no arranca en este Debian, se dice el motivo real y no queda marcado como instalado.
    'dsh --version >/dev/null || { echo "dsh se instaló pero no arranca en este Linux (ver el error de arriba)."; exit 1; }',
    `echo "${DSH.version}" > /usr/local/bin/.dsh-version`,
  ].join('\n');

/** Un turno: escribe el parche y ejecuta `dsh headless --json` (la clave viaja solo en el entorno de este proceso). */
export function dshTurnScript(t: DshTurn): string {
  const perm = dshPermission(t.access);
  const key = t.route.kind === 'deepseek' ? `DEEPSEEK_API_KEY=${quote(t.route.key)}` : `DSH_ROUTE_KEY=${quote(t.route.key || 'sin-clave')}`;
  const args = ['--profile', 'headless', '--patch', '"$DSH_HOME/pyrohorns.patch.yml"', '--permission-mode', perm.mode, '--approval-policy', 'never', '--json'];
  if (t.sessionId && /^[\w-]+$/.test(t.sessionId)) args.push('--session-id', t.sessionId);
  args.push(quote(t.prompt));
  const cwd = t.cwd?.trim() ? quote(t.cwd) : '/workspace';
  return [
    `export DSH_HOME="${HOME}" ${key} CI=1`,
    'mkdir -p "$DSH_HOME"',
    `printf '%s\\n' ${quote(dshPatch(t.route))} > "$DSH_HOME/pyrohorns.patch.yml"`,
    `cd ${cwd} 2>/dev/null || cd /`,
    `exec dsh ${args.join(' ')}`,
  ].join('\n');
}

export type DshLine =
  | { kind: 'session'; sessionId: string }
  | { kind: 'thinking' | 'text'; text: string }
  | { kind: 'tool_call'; id: string; tool: string; input: unknown }
  | { kind: 'tool_result'; id: string; ok: boolean; result: string }
  | { kind: 'final'; ok: boolean; error?: string }
  | { kind: 'other' };

const s = (v: unknown): string | undefined => (typeof v === 'string' && v.length ? v : undefined);

/** Una línea de la salida `--json`; lo que no es JSON (avisos del proceso) no cuenta. */
export function parseDshLine(line: string): DshLine | null {
  const t = line.trim();
  if (!t.startsWith('{')) return null;
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(t) as Record<string, unknown>;
  } catch {
    return null;
  }
  switch (o.type) {
    case 'session':
      return s(o.sessionId) ? { kind: 'session', sessionId: o.sessionId as string } : { kind: 'other' };
    case 'thinking':
    case 'text':
      return s(o.text) ? { kind: o.type, text: o.text as string } : { kind: 'other' };
    case 'tool_call':
      return { kind: 'tool_call', id: s(o.callId) ?? 'call', tool: s(o.tool) ?? 'herramienta', input: o.input };
    case 'tool_result':
      return { kind: 'tool_result', id: s(o.callId) ?? 'call', ok: o.status !== 'error', result: typeof o.result === 'string' ? o.result : JSON.stringify(o.result ?? '') };
    case 'final': {
      const reason = (o.reason ?? {}) as { kind?: string; error?: { message?: string } };
      return reason.kind === 'error' ? { kind: 'final', ok: false, ...(reason.error?.message ? { error: reason.error.message } : {}) } : { kind: 'final', ok: true };
    }
    default:
      return { kind: 'other' };
  }
}

const detailOf = (input: unknown): string => {
  if (typeof input === 'string') return input.slice(0, 600);
  const i = (input ?? {}) as Record<string, unknown>;
  const first = ['command', 'file_path', 'path', 'pattern', 'url', 'query', 'description'].map((k) => i[k]).find((v) => typeof v === 'string') as string | undefined;
  return (first ?? JSON.stringify(i)).slice(0, 600);
};

/** Lo que se pinta en el Taller. El texto del `final` repite el último paso, así que solo se usa para cerrar o avisar del error. */
export function dshWorkshopEvents(line: DshLine, n: number): WorkshopEvent[] {
  switch (line.kind) {
    case 'thinking':
      return [{ kind: 'thinking', text: line.text }];
    case 'text':
      return [{ kind: 'text', text: line.text, id: `dsh-text-${n}` }];
    case 'tool_call':
      return [{ kind: 'tool', id: `dsh-${line.id}`, name: line.tool, detail: detailOf(line.input), status: 'running' }];
    case 'tool_result':
      return [{ kind: 'tool', id: `dsh-${line.id}`, name: '', detail: '', status: line.ok ? 'done' : 'error', output: line.result.slice(0, 4000) }];
    case 'final':
      return [...(line.ok ? [] : [{ kind: 'note' as const, text: line.error ?? 'DeepSeek Harness no pudo responder.' }]), { kind: 'idle' }];
    default:
      return [];
  }
}
