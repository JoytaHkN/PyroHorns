/**
 * «Agente local» del Taller, parte del teléfono (bloque L del plan unificado): un modelo GGUF que corre en el propio motor
 * de la app trabaja en el proyecto con las MISMAS herramientas, niveles de acceso y permisos que la Nube (API)
 * (`cloud-agent.ts`: se importan, no se copian).
 *
 * El motor nativo no devuelve llamadas a herramientas estructuradas, así que se usa un protocolo en texto pensado para
 * modelos pequeños: una llamada por turno en formato `<tool_call>{"name":…,"arguments":{…}}</tool_call>` (el que ya
 * conocen los Qwen), un analizador tolerante, reintento si viene mal formada y guardas contra bucles y contexto desbordado.
 * Puro: el modelo y la shell llegan de fuera.
 */
import { trimLocalHistory } from './agent-history';
import { gate, instructionTail, runTool, toolTitle, toolsFor, type AgentSink, type Shell } from './cloud-agent';
import type { Access } from './workshop';
import type { WorkshopAgent } from '@/store/agent';
import { verificarPermiso } from './permisos-agente';
import { usePermisosAgente } from '@/store/permisos-agente';
import { useActividad } from '@/store/actividad';

export interface LocalMsg {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/** Genera la respuesta completa del modelo; `onToken` recibe los fragmentos según llegan. */
export type Generate = (messages: LocalMsg[], signal: AbortSignal | undefined, onToken: (chunk: string) => void) => Promise<string>;

export const MAX_STEPS = 12;
/** Intentos extra cuando la llamada a una herramienta viene mal formada. */
export const MAX_RETRIES = 2;
/** Lo que vuelve al modelo de una herramienta: con 8 k de contexto, más se come la conversación. */
export const RESULT_CHARS = 2500;
/** Presupuesto de la conversación en caracteres (≈ 3,5 por token): deja sitio a la instrucción y a la respuesta. */
export const BUDGET_CHARS = 16000;

type Tool = ReturnType<typeof toolsFor>[number];

const describeTool = (t: Tool): string => {
  const props = Object.entries(t.function.parameters.properties as Record<string, { description?: string }>);
  const required = new Set(t.function.parameters.required as string[]);
  const args = props.map(([k, v]) => `${k}${required.has(k) ? '' : '?'}: ${v.description ?? ''}`).join('; ');
  return `- ${t.function.name}(${args}) — ${t.function.description}`;
};

/** La instrucción: corta a propósito (un modelo pequeño no sobrevive a un prompt largo). */
export function localSystemPrompt(directory: string, access: Access, graph = false, instruction?: string): string {
  const tools = toolsFor(access, graph);
  return [
    `Eres un agente de programación que trabaja en el proyecto de la carpeta ${directory}${access === 'plan' ? ' (modo solo plan: no puedes cambiar nada, propón un plan)' : ''}.`,
    'Para ver o cambiar el proyecto usa herramientas. Para usar UNA, responde solo con esto y espera el resultado:',
    '<tool_call>{"name":"read_file","arguments":{"path":"src/app.js"}}</tool_call>',
    'Herramientas:',
    ...tools.map(describeTool),
    graph ? 'Hay un mapa del proyecto: usa graph_query antes de leer archivos uno por uno.' : '',
    'Reglas: una herramienta por turno. No inventes rutas: lista o busca primero. Lee un archivo antes de editarlo; old_text debe ser exacto.',
    'Cuando tengas la respuesta, contesta en el idioma del usuario, breve y sin llamar herramientas.',
  ].filter(Boolean).join('\n') + instructionTail(instruction);
}

export interface ParsedCall {
  name: string;
  args: Record<string, unknown>;
}
export type Parsed = { kind: 'text'; text: string } | { kind: 'call'; call: ParsedCall; before: string } | { kind: 'bad'; reason: string };

/** Primer objeto JSON equilibrado a partir de `from` (respeta cadenas y escapes). */
function balanced(text: string, from: number): string | null {
  const start = text.indexOf('{', from);
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i]!;
    if (inString) {
      if (c === '\\') i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
}

/**
 * Lee la respuesta del modelo. Acepta `<tool_call>…</tool_call>` (también sin cierre), un bloque ```json y un objeto suelto
 * con «name» y «arguments». Lo que no parece una llamada es la respuesta final.
 */
export function parseLocalReply(reply: string, tools: Tool[]): Parsed {
  const names = new Set(tools.map((t) => t.function.name));
  const tagged = reply.match(/<tool_call>/i);
  const fenced = reply.match(/```(?:json|tool_call|herramienta)?[ \t]*\n\s*\{/i);
  const bare = /^\s*\{\s*"name"\s*:/.test(reply);
  if (!tagged && !fenced && !bare) return { kind: 'text', text: reply };
  const at = tagged ? tagged.index! + tagged[0].length : fenced ? fenced.index! : 0;
  const raw = balanced(reply, at);
  const before = reply.slice(0, tagged?.index ?? fenced?.index ?? 0).trim();
  if (!raw) return { kind: 'bad', reason: 'La llamada está cortada o no es JSON.' };
  let obj: unknown;
  try {
    obj = JSON.parse(raw);
  } catch {
    return { kind: 'bad', reason: 'El JSON de la llamada no es válido (comillas o llaves).' };
  }
  const o = obj as { name?: unknown; arguments?: unknown; parameters?: unknown };
  if (typeof o.name !== 'string') return { kind: 'bad', reason: 'Falta «name» en la llamada.' };
  if (!names.has(o.name)) return { kind: 'bad', reason: `«${o.name}» no existe. Herramientas: ${[...names].join(', ')}.` };
  const rawArgs = o.arguments ?? o.parameters ?? {};
  const args = typeof rawArgs === 'string' ? safeJson(rawArgs) : rawArgs;
  if (!args || typeof args !== 'object' || Array.isArray(args)) return { kind: 'bad', reason: '«arguments» debe ser un objeto.' };
  const tool = tools.find((t) => t.function.name === o.name)!;
  const missing = (tool.function.parameters.required as string[]).filter((k) => !(k in (args as object)));
  if (missing.length) return { kind: 'bad', reason: `Faltan argumentos de ${o.name}: ${missing.join(', ')}.` };
  return { kind: 'call', call: { name: o.name, args: args as Record<string, unknown> }, before };
}

const safeJson = (s: string): unknown => {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
};

/** Recorta primero los resultados viejos de herramientas; si aun así no cabe, descarta los turnos más antiguos. */
export function fitBudget(messages: LocalMsg[], budget = BUDGET_CHARS): LocalMsg[] {
  const size = (m: LocalMsg[]) => m.reduce((n, x) => n + x.content.length, 0);
  let out = messages.map((m) => ({ ...m }));
  for (let i = 0; i < out.length - 2 && size(out) > budget; i++) {
    const m = out[i]!;
    if (m.role === 'user' && m.content.startsWith(RESULT_MARK) && m.content.length > 400) out[i] = { ...m, content: `${m.content.slice(0, 380)}\n… (recortado para ganar espacio)` };
  }
  // El primer mensaje (el pedido original) y los dos últimos se conservan siempre.
  while (size(out) > budget && out.length > 3) out = [out[0]!, ...out.slice(2)];
  return out;
}

export const RESULT_MARK = '[Resultado de la herramienta]';
const clip = (s: string) => (s.length > RESULT_CHARS ? `${s.slice(0, RESULT_CHARS)}\n… (hay más: pide un rango o afina la búsqueda)` : s);

/** Deja pasar al panel solo lo que no parece el principio de una llamada. */
export function makeStreamer(emit: (chunk: string) => void) {
  let held = '';
  let mode: 'wait' | 'pass' | 'hide' = 'wait';
  return {
    push(chunk: string) {
      if (mode === 'pass') return emit(chunk);
      if (mode === 'hide') return;
      held += chunk;
      const t = held.trimStart();
      if (/^(<tool_call>|```(json|tool_call|herramienta)?\s*\n?\s*\{|\{\s*"name")/i.test(t)) {
        mode = 'hide';
        return;
      }
      // Un principio que aún podría ser una llamada se retiene unos caracteres más.
      if (t.length < 24 && /^[<`{]/.test(t)) return;
      mode = 'pass';
      emit(held);
      held = '';
    },
    /** Al terminar, si quedó retenido algo que no era una llamada, se entrega. */
    flush(isCall: boolean) {
      if (mode === 'wait' && held && !isCall) emit(held);
      held = '';
    },
  };
}

export interface LocalAgentOptions {
  access: Access;
  directory: string;
  /** Conversación con el mensaje nuevo al final. Se le suman respuestas y resultados. */
  messages: LocalMsg[];
  generate: Generate;
  shell: Shell;
  sink: AgentSink;
  signal?: AbortSignal;
  /** El proyecto tiene el mapa (metodología aplicada): se ofrece `graph_query`. */
  graph?: boolean;
  /** Agente que ejecuta (para permisos individuales). */
  agent?: WorkshopAgent;
  /** «Prompt del sistema» elegido en el Taller. */
  instruction?: string;
}

/** Turnos de modelo y herramientas hasta que contesta sin pedir nada más. */
export async function runLocalAgent(o: LocalAgentOptions): Promise<void> {
  const tools = toolsFor(o.access, o.graph);
  const system: LocalMsg = { role: 'system', content: localSystemPrompt(o.directory, o.access, o.graph, o.instruction) };
  const stopped = () => {
    if (o.signal?.aborted) throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
  };
  const run = Date.now().toString(36);
  const seen = new Map<string, number>();
  let retries = 0;
  for (let step = 0; step < MAX_STEPS; step++) {
    stopped();
    const key = `${run}-${step}`;
    const stream = makeStreamer((c) => o.sink.text(c, key));
    trimLocalHistory(o.messages);
    const reply = await o.generate([system, ...fitBudget(o.messages)], o.signal, (c) => stream.push(c));
    stopped();
    const parsed = parseLocalReply(reply, tools);
    stream.flush(parsed.kind !== 'text');
    if (parsed.kind === 'text') {
      if (!parsed.text.trim()) throw new Error('El modelo no devolvió texto.');
      o.messages.push({ role: 'assistant', content: parsed.text });
      return;
    }
    if (parsed.kind === 'bad') {
      o.messages.push({ role: 'assistant', content: reply }, { role: 'user', content: `${RESULT_MARK} Error: ${parsed.reason} Responde con UNA llamada válida: <tool_call>{"name":"…","arguments":{…}}</tool_call>, o con tu respuesta final sin llamadas.` });
      if (++retries > MAX_RETRIES) {
        o.sink.note('El modelo no logró formar una llamada válida a una herramienta. Prueba con una pregunta más concreta o con un modelo más grande.');
        return;
      }
      continue;
    }
    const { name, args } = parsed.call;
    const signature = `${name}:${JSON.stringify(args)}`;
    const times = (seen.get(signature) ?? 0) + 1;
    seen.set(signature, times);
    if (times > 2) {
      o.sink.note('El modelo repitió la misma acción varias veces y lo detuve para no dar vueltas. Reformula el pedido o dale más detalle.');
      o.messages.push({ role: 'assistant', content: reply });
      return;
    }
    const id = `lo-${run}-${step}`;
    let status: 'done' | 'error' | 'denied' = 'done';
    let detail = '';
    let output: string;
    try {
      detail = toolTitle(name, args);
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
    o.messages.push({ role: 'assistant', content: reply }, { role: 'user', content: `${RESULT_MARK}\n${clip(output)}` });
  }
  o.sink.note(`Paré tras ${MAX_STEPS} pasos. Escribe «sigue» para continuar.`);
}
