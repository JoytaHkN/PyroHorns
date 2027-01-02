/**
 * «Nube (API)» trabajando en un proyecto: se le dan herramientas (formato «tools» de la API de OpenAI) para ver, buscar,
 * cambiar y ejecutar dentro de la carpeta del repositorio, con los mismos 4 niveles de acceso que los demás agentes.
 * Aquí no hay nada de la app: la red y la shell llegan de fuera, para poder probarlo.
 */
import { budgetForProvider, presupuestoConTope, trimWireHistory } from './agent-history';
import { base64 } from './local-agents';
import { graphQueryScript } from './metodologia';
import type { Access } from './workshop';
import type { WorkshopAgent } from '@/store/agent';
import { verificarPermiso } from './permisos-agente';
import { usePermisosAgente } from '@/store/permisos-agente';
import { useActividad } from '@/store/actividad';

/** Corre un guion de shell en Debian y devuelve su código y lo que escribió (el puente corta salidas de más de ~10 000). */
export type Shell = (script: string, seconds: number) => Promise<{ code: number; output: string }>;

export type AgentFetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal },
) => Promise<{ ok: boolean; status: number; body: ReadableStream<Uint8Array> | null; text(): Promise<string> }>;

export interface ToolCallWire {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
  /** Algunas empresas (Gemini) mandan campos propios que hay que devolver tal cual. */
  [extra: string]: unknown;
}

export interface WireMsg {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: ToolCallWire[];
  tool_call_id?: string;
  reasoning_content?: string;
}

export type ToolStatus = 'running' | 'ask' | 'done' | 'error' | 'denied';

export interface AgentSink {
  text(chunk: string, key: string): void;
  reasoning(chunk: string, key: string): void;
  tool(card: { id: string; name: string; detail: string; status: ToolStatus; output?: string }): void;
  /** Pide permiso para la tarjeta `id`; `false` si no. */
  permission(id: string): Promise<boolean>;
  note(text: string): void;
}

const MAX_STEPS = 40;
/** Lo que se lee o se muestra de una vez: cabe en la salida del puente con Debian. */
const PAGE = 9000;
const MAX_EDIT_BYTES = 400_000;
const COMMAND_SECONDS = 180;

const fn = (name: string, description: string, properties: Record<string, unknown>, required: string[] = []) => ({
  type: 'function' as const,
  function: { name, description, parameters: { type: 'object', properties, required } },
});
const str = (description: string) => ({ type: 'string', description });

const READ_TOOLS = [
  fn('list_files', 'Lista los archivos del proyecto (respeta .gitignore).', { path: str('Subcarpeta; vacío para todo el proyecto.') }),
  fn('search', 'Busca un texto o expresión regular (grep -E) en el proyecto.', { query: str('Lo que se busca.'), path: str('Subcarpeta opcional.') }, ['query']),
  fn('read_file', 'Lee un archivo de texto, desde una línea dada.', { path: str('Ruta relativa al proyecto.'), line: { type: 'integer', description: 'Línea inicial (1 por defecto).' } }, ['path']),
];
const WRITE_TOOLS = [
  fn('edit_file', 'Cambia un trozo exacto de un archivo. old_text debe aparecer una sola vez.', { path: str('Ruta relativa.'), old_text: str('Texto actual, exacto.'), new_text: str('Texto nuevo.') }, ['path', 'old_text', 'new_text']),
  fn('write_file', 'Crea o reemplaza un archivo completo.', { path: str('Ruta relativa.'), content: str('Contenido entero.') }, ['path', 'content']),
  fn('run_command', 'Ejecuta una orden de shell en la carpeta del proyecto (git, npm, pruebas…).', { command: str('La orden.') }, ['command']),
];

/** Solo con la metodología aplicada al proyecto: consulta el mapa (Graphify) en vez de leer archivo por archivo. */
const GRAPH_TOOL = fn('graph_query', 'Pregunta al mapa del proyecto (Graphify) en lenguaje natural: qué hace algo, qué lo usa, cómo se conectan. Úsala antes de buscar o leer archivos.', { question: str('La pregunta.') }, ['question']);

export const toolsFor = (access: Access, graph = false) => [...(graph ? [GRAPH_TOOL] : []), ...(access === 'plan' ? READ_TOOLS : [...READ_TOOLS, ...WRITE_TOOLS])];

/** Qué hacer con una herramienta según el nivel de acceso elegido (S1). */
export function gate(access: Access, name: string): 'auto' | 'ask' | 'no' {
  if (name === 'graph_query' || READ_TOOLS.some((t) => t.function.name === name)) return 'auto';
  if (!WRITE_TOOLS.some((t) => t.function.name === name) || access === 'plan') return 'no';
  if (access === 'full') return 'auto';
  if (access === 'edits') return name === 'run_command' ? 'ask' : 'auto';
  return 'ask';
}

/** «Prompt del sistema» del Taller: se suma al final, sin quitar las reglas del agente. */
export const instructionTail = (instruction?: string): string => (instruction?.trim() ? `\n\nIndicaciones del usuario para trabajar (prompt del sistema):\n${instruction.trim()}` : '');

export const systemPrompt = (directory: string, access: Access, graph = false, instruction?: string): string =>
  `Eres un agente de programación que trabaja en el repositorio de la carpeta ${directory}. Tienes herramientas para verlo${access === 'plan' ? ' (modo «solo plan»: no puedes cambiar nada, propón un plan)' : ', cambiarlo y ejecutar órdenes'}. ` +
  'Antes de responder sobre el código, míralo con las herramientas; no pidas al usuario que lo pegue. Si hay AGENTS.md o CLAUDE.md, léelos primero. ' +
  (graph ? 'Hay un mapa del proyecto: usa graph_query antes de buscar o leer archivos uno por uno. ' : '') +
  'Responde en el idioma del usuario y sé breve.' +
  instructionTail(instruction);

const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** Ruta relativa al proyecto; fuera de él no se entra. */
export function relativePath(raw: unknown, directory: string): string {
  let path = typeof raw === 'string' ? raw.trim() : '';
  if (path === directory) path = '';
  else if (path.startsWith(`${directory}/`)) path = path.slice(directory.length + 1);
  path = path.replace(/^(\.\/)+/, '');
  if (path.startsWith('/') || path.split('/').includes('..')) throw new Error('La ruta está fuera del proyecto.');
  return path || '.';
}

/** Entra al proyecto y comprueba que la ruta (con sus enlaces resueltos) no se salga de él. */
const inside = (directory: string, path: string) =>
  `cd ${quote(directory)} || exit 2; root=$(realpath .); case "$(realpath -m -- ${quote(path)})" in "$root"|"$root"/*) ;; *) echo "La ruta está fuera del proyecto."; exit 3;; esac; `;

async function must(shell: Shell, script: string, seconds = 30): Promise<string> {
  const { code, output } = await shell(script, seconds);
  if (code !== 0) throw new Error(output.trim().slice(-600) || `La orden terminó con el código ${code}.`);
  return output;
}

function fromBase64(data: string): string {
  const raw = atob(data.replace(/\s+/g, ''));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** El archivo entero, a trozos (la salida del puente es corta). */
async function readWhole(shell: Shell, directory: string, path: string): Promise<string> {
  const size = Number((await must(shell, `${inside(directory, path)}wc -c < ${quote(path)}`)).trim());
  if (!Number.isFinite(size) || size > MAX_EDIT_BYTES) throw new Error('El archivo es demasiado grande para editarlo así: usa run_command.');
  let data = '';
  const total = Math.ceil(size / 3) * 4;
  while (data.length < total) {
    const part = (await must(shell, `${inside(directory, path)}base64 -w0 -- ${quote(path)} | tail -c +${data.length + 1} | head -c ${PAGE}`)).trim();
    if (!part) break;
    data += part;
  }
  return fromBase64(data);
}

async function writeWhole(shell: Shell, directory: string, path: string, content: string): Promise<void> {
  const data = base64(content);
  const temp = `${path}.pyro-tmp`;
  const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '.';
  await must(shell, `${inside(directory, path)}mkdir -p -- ${quote(dir)} && : > ${quote(temp)}`);
  // Una variable de entorno admite poco más de 128 KB: el contenido viaja en partes.
  for (let i = 0; i < data.length; i += 60_000) {
    await must(shell, `${inside(directory, path)}printf %s ${quote(data.slice(i, i + 60_000))} >> ${quote(temp)}`);
  }
  // Se escribe sobre el archivo (no se reemplaza): así conserva sus permisos.
  await must(shell, `${inside(directory, path)}base64 -d < ${quote(temp)} > ${quote(path)}; code=$?; rm -f -- ${quote(temp)}; exit $code`);
}

/** Lo que se enseña en la tarjeta. */
export function toolTitle(name: string, args: Record<string, unknown>): string {
  const value = name === 'run_command' ? args.command : name === 'search' ? args.query : name === 'graph_query' ? args.question : args.path;
  const text = typeof value === 'string' && value ? value : '.';
  return text.length > 600 ? `${text.slice(0, 600)}…` : text;
}

export async function runTool(name: string, args: Record<string, unknown>, directory: string, shell: Shell): Promise<string> {
  const text = (key: string): string => {
    const value = args[key];
    if (typeof value !== 'string') throw new Error(`Falta «${key}».`);
    return value;
  };
  if (name === 'graph_query') {
    const { code, output } = await shell(graphQueryScript(directory, text('question')), COMMAND_SECONDS);
    return code === 0 ? output || '(sin resultados)' : `Código ${code}.\n${output.slice(-PAGE)}`;
  }
  if (name === 'run_command') {
    const { code, output } = await shell(`cd ${quote(directory)} || exit 2; ${text('command')}`, COMMAND_SECONDS);
    return `Código ${code}.\n${output.slice(-PAGE)}`;
  }
  const path = relativePath(args.path, directory);
  if (name === 'list_files') {
    const out = await must(
      shell,
      `${inside(directory, path)}{ git ls-files -co --exclude-standard -- ${quote(path)} 2>/dev/null || find ${quote(path)} -type f -not -path '*/.git/*' -not -path '*/node_modules/*'; } | head -c ${PAGE}`,
    );
    return out.length >= PAGE ? `${out}\n… (lista cortada: pide una subcarpeta)` : out || '(vacío)';
  }
  if (name === 'search') {
    const out = await must(
      shell,
      `${inside(directory, path)}grep -rnIE --exclude-dir=.git --exclude-dir=node_modules -e ${quote(text('query'))} -- ${quote(path)} | cut -c1-240 | head -c ${PAGE}`,
    );
    return out || '(sin coincidencias)';
  }
  if (name === 'read_file') {
    const line = Math.max(1, Math.floor(Number(args.line) || 1));
    const out = await must(shell, `${inside(directory, path)}test -f ${quote(path)} || { echo "No existe ese archivo."; exit 4; }; tail -n +${line} -- ${quote(path)} | head -c ${PAGE}`);
    if (out.length < PAGE) return out || '(vacío)';
    return `${out}\n… (cortado: sigue desde la línea ${line + out.split('\n').length - 1})`;
  }
  if (name === 'write_file') {
    await writeWhole(shell, directory, path, text('content'));
    return `Escrito: ${path}`;
  }
  if (name === 'edit_file') {
    const before = await readWhole(shell, directory, path);
    const old = text('old_text');
    const at = before.indexOf(old);
    if (!old || at < 0) throw new Error('old_text no aparece en el archivo: léelo y copia el trozo exacto.');
    if (before.indexOf(old, at + 1) >= 0) throw new Error('old_text aparece más de una vez: incluye más líneas alrededor.');
    await writeWhole(shell, directory, path, before.slice(0, at) + text('new_text') + before.slice(at + old.length));
    return `Cambiado: ${path}`;
  }
  throw new Error(`No existe la herramienta «${name}».`);
}

interface Delta {
  content?: string | null;
  reasoning_content?: string | null;
  reasoning?: string | null;
  tool_calls?: ({ index?: number; id?: string; function?: { name?: string; arguments?: string } } & Record<string, unknown>)[];
}

/** Junta una respuesta que llega a pedazos (texto, razonamiento y llamadas a herramientas). */
async function readAnswer(body: ReadableStream<Uint8Array>, sink: AgentSink, key: string, signal?: AbortSignal) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  let content = '';
  let reasoning = '';
  let thought = '';
  const calls: ToolCallWire[] = [];
  const byIndex = new Map<number, ToolCallWire>();
  try {
    let finished = false;
    while (!finished) {
      const { value, done } = await reader.read();
      if (signal?.aborted) throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
      pending += done ? '\n' : decoder.decode(value, { stream: true });
      const lines = pending.split('\n');
      pending = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') {
          finished = true;
          break;
        }
        let chunk: { choices?: { delta?: Delta }[]; error?: { message?: string } };
        try {
          chunk = JSON.parse(data) as typeof chunk;
        } catch {
          continue;
        }
        if (chunk.error) throw new Error(chunk.error.message ?? 'La respuesta se cortó con un error.');
        const delta = chunk.choices?.[0]?.delta;
        if (delta?.reasoning_content) reasoning += delta.reasoning_content;
        const think = delta?.reasoning_content ?? delta?.reasoning;
        if (think) {
          thought += think;
          sink.reasoning(think, key);
        }
        if (delta?.content) {
          content += delta.content;
          sink.text(delta.content, key);
        }
        for (const part of delta?.tool_calls ?? []) {
          const { index, id, function: f, ...extra } = part;
          let call = index !== undefined ? byIndex.get(index) : id ? calls.find((c) => c.id === id) : calls[calls.length - 1];
          // Con el mismo índice y otro identificador es otra llamada (así lo mandan algunas empresas).
          if (!call || (id && call.id && call.id !== id)) {
            call = { id: id ?? '', type: 'function', function: { name: '', arguments: '' } };
            calls.push(call);
            if (index !== undefined) byIndex.set(index, call);
          }
          Object.assign(call, extra, { type: 'function' });
          if (id) call.id = id;
          if (f?.name) call.function.name = f.name;
          if (f?.arguments) call.function.arguments += f.arguments;
        }
      }
      if (done) break;
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  calls.forEach((c, i) => (c.id ||= `call_${key}_${i}`));
  return { content, reasoning, thought, calls };
}

export interface CloudAgentOptions {
  url: string;
  providerId: string;
  providerName: string;
  apiModel: string;
  key: string | null;
  access: Access;
  directory: string;
  /** Agente que ejecuta (para permisos individuales). */
  agent?: WorkshopAgent;
  /** Conversación con el mensaje nuevo al final; aquí se le van sumando respuestas completas. */
  messages: WireMsg[];
  /** Tope de tokens del historial por turno (P105); sin valor, el presupuesto del proveedor. */
  maxContextTokens?: number;
  fetcher: AgentFetch;
  shell: Shell;
  sink: AgentSink;
  signal?: AbortSignal;
  /** El proyecto tiene el mapa (metodología aplicada): se ofrece `graph_query`. */
  graph?: boolean;
  /** «Prompt del sistema» elegido en el Taller. */
  instruction?: string;
}

/** Error HTTP o de capacidad de la API de nube, conservando código y detalle para clasificar el failover. */
export class CloudAgentError extends Error {
  override name = 'CloudAgentError';
  constructor(
    message: string,
    readonly status?: number,
    readonly detail?: string,
    readonly noTools?: boolean,
  ) {
    super(message);
  }
}

const POLLINATIONS_FREE_HARD_CHARS = 15_500;

/** Turnos de modelo y herramientas hasta que contesta sin pedir nada más. */
export async function runCloudAgent(o: CloudAgentOptions): Promise<void> {
  const system: WireMsg = { role: 'system', content: systemPrompt(o.directory, o.access, o.graph, o.instruction) };
  const tools = toolsFor(o.access, o.graph);
  const overheadChars = (system.content?.length ?? 0) + JSON.stringify(tools).length;
  const budget = presupuestoConTope(budgetForProvider(o.providerId, !!o.key), o.maxContextTokens);
  const stopped = () => {
    if (o.signal?.aborted) throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
  };
  const run = Date.now().toString(36);
  for (let step = 0; step < MAX_STEPS; step++) {
    stopped();
    trimWireHistory(o.messages, budget, overheadChars);
    const body = JSON.stringify({
      model: o.apiModel,
      messages: [system, ...o.messages],
      tools,
      stream: true,
      // OpenAI ya no admite «max_tokens» en sus modelos actuales.
      ...(o.providerId === 'openai' ? { max_completion_tokens: 8192 } : { max_tokens: 8192 }),
    });
    if (o.providerId === 'pollinations' && !o.key && body.length > POLLINATIONS_FREE_HARD_CHARS) {
      throw new CloudAgentError(
        `Pollinations sin clave admite máximo 16 000 caracteres contando mensajes y herramientas (esta petición pesa ${body.length.toLocaleString('es-CL')}). Añade una clave de Pollinations o usa OpenRouter, Gemini u OpenCode Zen.`,
        413,
        'PAYLOAD_TOO_LARGE',
      );
    }
    const res = await o.fetcher(o.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', ...(o.key ? { Authorization: `Bearer ${o.key}` } : {}) },
      body,
      ...(o.signal ? { signal: o.signal } : {}),
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      const noTools = (res.status === 400 || res.status === 404 || res.status === 422) && /tool|function/i.test(detail);
      throw new CloudAgentError(
        noTools
          ? `${o.providerName} no deja usar herramientas con este modelo, así que no puede trabajar en el repositorio. Elige otro modelo. (${detail})`
          : `${o.providerName} respondió ${res.status}${detail ? `: ${detail}` : ''}.`,
        res.status,
        detail,
        noTools,
      );
    }
    if (!res.body) throw new Error(`${o.providerName} no devolvió respuesta.`);
    const answer = await readAnswer(res.body, o.sink, `${run}-${step}`, o.signal);
    if (!answer.calls.length) {
      if (!answer.content.trim()) throw new Error(`${o.providerName} no devolvió texto.`);
      o.messages.push({ role: 'assistant', content: answer.content });
      return;
    }
    const results: WireMsg[] = [];
    for (const call of answer.calls) {
      stopped();
      const id = `cl-${run}-${step}-${call.id}`;
      const name = call.function.name;
      let args: Record<string, unknown> = {};
      let output: string;
      let status: ToolStatus = 'done';
      let detail = '';
      try {
        args = JSON.parse(call.function.arguments || '{}') as Record<string, unknown>;
        detail = toolTitle(name, args);
        // Verificación de permisos por agente (Fase 4).
        let decision = gate(o.access, name);
        if (o.agent) {
          const permisos = usePermisosAgente.getState().permisosDe(o.agent);
          const v = verificarPermiso(o.agent, name, permisos, o.access);
          if (v.resultado === 'denegado') {
            decision = 'no';
            usePermisosAgente.getState().registrar({ agente: o.agent, herramienta: name, resultado: 'denegado', motivo: v.motivo });
            useActividad.getState().registrar({ titulo: `Bloqueada: ${name}`, origen: 'Permisos', estado: 'cancelada', resultado: v.motivo });
          } else if (v.resultado === 'preguntar' && decision === 'auto') {
            decision = 'ask';
          }
        }
        let allowed = decision === 'auto';
        if (decision === 'ask') {
          const preview = name === 'write_file' ? `${detail}\n${String(args.content ?? '').slice(0, 500)}` : name === 'edit_file' ? `${detail}\n- ${String(args.old_text ?? '').slice(0, 250)}\n+ ${String(args.new_text ?? '').slice(0, 250)}` : detail;
          o.sink.tool({ id, name, detail: preview, status: 'ask' });
          allowed = await o.sink.permission(id);
          stopped();
          if (o.agent) {
            usePermisosAgente.getState().registrar({ agente: o.agent, herramienta: name, resultado: allowed ? 'autorizado' : 'rechazado', motivo: allowed ? 'Autorizado por el usuario' : 'Rechazado por el usuario' });
          }
        }
        if (!allowed) {
          status = 'denied';
          output = decision === 'no' ? 'No disponible con este nivel de acceso.' : 'El usuario no lo permitió.';
        } else {
          o.sink.tool({ id, name, detail, status: 'running' });
          output = await runTool(name, args, o.directory, o.shell);
        }
      } catch (e) {
        stopped();
        status = 'error';
        output = e instanceof Error ? e.message : 'Falló.';
      }
      o.sink.tool({ id, name, detail, status, output });
      results.push({ role: 'tool', tool_call_id: call.id, content: output });
    }
    // La petición y sus resultados entran juntos: un turno cortado a medias no deja la conversación inválida.
    o.messages.push(
      { role: 'assistant', content: answer.content || null, tool_calls: answer.calls, ...(answer.reasoning ? { reasoning_content: answer.reasoning } : {}) },
      ...results,
    );
  }
  o.sink.note(`Paré tras ${MAX_STEPS} pasos. Escribe «sigue» para continuar.`);
}
