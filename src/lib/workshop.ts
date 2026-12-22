/**
 * «Taller»: programar con Claude Code en un apartado propio. Aquí, puro: las opciones (las de la CLI) y el comando que abre un
 * proyecto retomando su última conversación.
 */
export type Access = 'plan' | 'ask' | 'edits' | 'full';
export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';
/** Alias o identificador de modelo, como lo lista Claude Code. */
export type ClaudeModel = string;

/** El modelo en la orden: citado si trae algo que la shell interpretaría (p. ej. «[1m]»). */
export const modelFlag = (model: string): string => `--model ${/^[\w.-]+$/.test(model) ? model : `'${model.replace(/'/g, `'\\''`)}'`}`;

export const ACCESS: { id: Access; label: string }[] = [
  { id: 'plan', label: 'Solo plan' },
  { id: 'ask', label: 'Preguntar' },
  { id: 'edits', label: 'Aceptar ediciones' },
  { id: 'full', label: 'Acceso total' },
];
export const EFFORTS: Effort[] = ['low', 'medium', 'high', 'xhigh', 'max'];
export const MODELS: ClaudeModel[] = ['sonnet', 'opus', 'haiku', 'fable'];

export interface WorkshopOptions {
  access: Access;
  /** Sin valor: Claude Code, el único con chat propio; los demás se abren en la terminal. cloud = API directa del proveedor, sin terminal. */
  agent?: 'claude' | 'codex' | 'opencode' | 'agy' | 'dsh' | 'cloud' | 'local';
  /** Sin valor: el que tenga puesto Claude Code. Para cloud: el apiModel del proveedor elegido. */
  model?: ClaudeModel;
  effort?: Effort;
  /** Solo cuando agent = 'cloud': id del proveedor (deepseek, gemini, openrouter…). */
  cloudProvider?: string;
  /** Solo cuando agent = 'local': dónde corre el modelo. Sin valor: en el teléfono. Con 'phone', `model` es un modelo GGUF descargado. */
  localWhere?: 'phone' | 'pc';
}

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** La línea que se escribe en la terminal de Debian para trabajar en `path`. */
export function claudeCommand(path: string, o: WorkshopOptions): string {
  const flags = [
    o.access === 'plan' ? '--permission-mode plan' : o.access === 'edits' ? '--permission-mode acceptEdits' : o.access === 'full' ? '--permission-mode bypassPermissions' : '',
    o.model ? modelFlag(o.model) : '',
    o.effort ? `--effort ${o.effort}` : '',
  ].filter(Boolean).join(' ');
  // Como en and-code: dentro de proot se cree administrador; sin IS_SANDBOX, «Acceso total» se niega a arrancar.
  const claude = `${o.access === 'full' ? 'IS_SANDBOX=1 ' : ''}claude${flags ? ` ${flags}` : ''}`;
  return (
    `cd ${quote(path)} && { command -v git >/dev/null || apt install -y git; } && git config --global --replace-all safe.directory '*' && git config --global core.createObject rename && ` +
    `{ ${claude} --continue || ${claude}; }`
  );
}

/** Nombre corto y estable para la sesión de un proyecto. */
export const sessionName = (path: string) => path.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(-48);
