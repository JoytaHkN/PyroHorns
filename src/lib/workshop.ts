/**
 * «Taller»: programar con Claude Code en un apartado propio. Aquí, puro: las opciones (las de la CLI) y el comando que abre un
 * proyecto retomando su última conversación.
 */
import { GUIA_TALLER } from './bloques-chat';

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
/** Como en and-code: el nivel de razonamiento en palabras. */
export const EFFORT_LABEL: Record<Effort, string> = { low: 'Bajo', medium: 'Medio', high: 'Alto', xhigh: 'Muy alto', max: 'Máximo' };

/**
 * «Prompt del sistema» del Taller (como en and-code): una instrucción que se suma a la del agente, sin reemplazarla. Textos
 * propios, cortos y para un agente que trabaja en el proyecto (los del chat general están en `mode-prompts.ts`).
 */
export type PromptPreset = 'code' | 'debug' | 'research' | 'creative' | 'custom';
export const PROMPT_PRESETS: { id: PromptPreset; label: string; text: string }[] = [
  {
    id: 'code',
    label: 'Programación',
    text: 'Programa con cuidado: lee el código relacionado antes de cambiarlo, sigue el estilo del proyecto y haz cambios pequeños y completos. Antes de darlo por terminado, compruébalo con las pruebas, el compilador o ejecutándolo, y di al final qué cambiaste y por qué.',
  },
  {
    id: 'debug',
    label: 'Depuración',
    text: 'Estás depurando: antes de cambiar nada, reproduce el fallo o reúne la evidencia (error, registro, prueba) y explica la causa de fondo. Aplica el arreglo mínimo que la corrige, sin tapar síntomas, y comprueba que el fallo ya no ocurre; si cabe, deja una prueba que lo cubra.',
  },
  {
    id: 'research',
    label: 'Investigación',
    text: 'Tu tarea es investigar y explicar, no modificar: lee el código y la documentación que haga falta, cita archivos y líneas concretas, separa lo comprobado de lo supuesto y termina con un resumen breve y los pasos posibles. No cambies archivos salvo que te lo pidan.',
  },
  {
    id: 'creative',
    label: 'Creatividad',
    text: 'Explora antes de elegir: propón varias alternativas distintas (enfoque, diseño, interfaz, nombres), compáralas en pocas líneas y recomienda una. Puedes ser original, pero lo que construyas tiene que funcionar.',
  },
  { id: 'custom', label: 'Personalizado', text: '' },
];
/** Tope del texto propio: en los agentes sin opción propia va en cada mensaje. */
export const PROMPT_MAX = 2000;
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
  /** «Prompt del sistema». Sin valor: ninguno (el predeterminado del agente). */
  prompt?: PromptPreset;
  /** El texto de «Personalizado». */
  promptCustom?: string;
}

/** La instrucción elegida, o '' si es «Ninguno» (o «Personalizado» vacío). */
export function workshopInstruction(o: Pick<WorkshopOptions, 'prompt' | 'promptCustom'>): string {
  if (!o.prompt) return '';
  if (o.prompt === 'custom') return (o.promptCustom ?? '').trim().slice(0, PROMPT_MAX);
  return PROMPT_PRESETS.find((p) => p.id === o.prompt)?.text ?? '';
}

/**
 * Lo que recibe cada agente del Taller: el prompt elegido (si hay) y la guía de PyroHorns para preguntar con opciones y enseñar una
 * maqueta antes de un cambio visible (pedido del 2026-12-30). El de la terminal (`claudeCommand`) no la lleva: allí no hay tarjetas.
 */
export function tallerInstruction(o: Pick<WorkshopOptions, 'prompt' | 'promptCustom'>): string {
  return [workshopInstruction(o), GUIA_TALLER].filter(Boolean).join('\n\n');
}

/**
 * Para los agentes sin opción de prompt del sistema (OpenCode, Antigravity, DeepSeek Harness, y Codex si cambió a mitad de un hilo):
 * la instrucción va delante del mensaje, en cada turno. Así sobrevive a sesiones nuevas o recuperadas y el cambio vale al instante.
 */
export const withInstruction = (text: string, instruction: string): string =>
  instruction ? `[Instrucciones de PyroHorns y del usuario; síguelas sin comentarlas:]\n${instruction}\n\n[Mensaje:]\n${text}` : text;

/** Huella corta de la instrucción (para saber si cambió). */
export function instructionKey(instruction: string): string {
  let h = 5381;
  for (let i = 0; i < instruction.length; i++) h = ((h * 33) ^ instruction.charCodeAt(i)) >>> 0;
  return instruction ? h.toString(36) : '';
}

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** La línea que se escribe en la terminal de Debian para trabajar en `path`. */
export function claudeCommand(path: string, o: WorkshopOptions): string {
  const flags = [
    o.access === 'plan' ? '--permission-mode plan' : o.access === 'edits' ? '--permission-mode acceptEdits' : o.access === 'full' ? '--permission-mode bypassPermissions' : '',
    o.model ? modelFlag(o.model) : '',
    o.effort ? `--effort ${o.effort}` : '',
    workshopInstruction(o) ? `--append-system-prompt ${quote(workshopInstruction(o))}` : '',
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
