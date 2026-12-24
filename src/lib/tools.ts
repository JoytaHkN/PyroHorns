/**
 * v1 etapa 2: herramientas del agente (archivos de las carpetas del usuario, notas, agenda e internet) y permisos (S1). Puro: qué
 * pide el modelo, si se hace solo y a qué archivo se refiere. Quien toca el teléfono es el `ToolHost` que pone la app.
 */
export type ToolPermission = 'off' | 'plan' | 'ask' | 'edits' | 'full';

export const PERMISSIONS: { id: ToolPermission; label: string; hint: string }[] = [
  { id: 'off', label: 'Sin herramientas', hint: 'Solo conversa' },
  { id: 'plan', label: 'Solo plan', hint: 'Explica lo que haría' },
  { id: 'ask', label: 'Preguntar', hint: 'Cada herramienta espera tu toque' },
  { id: 'edits', label: 'Aceptar ediciones', hint: 'Archivos, notas y agenda solos; internet pregunta' },
  { id: 'full', label: 'Acceso total', hint: 'Todo solo, también internet' },
];

export type ToolCallRequest =
  | { tool: 'listar'; path: string }
  | { tool: 'leer'; path: string }
  | { tool: 'escribir'; path: string; content: string }
  | { tool: 'notas'; query: string }
  | { tool: 'agenda'; query: string }
  | { tool: 'internet'; query: string }
  | { tool: 'ejecutar'; command: string };

/** `direct`: la pidió la app por una orden clara tuya; el resultado se muestra sin volver a preguntar al modelo. */
export type ToolRequest = ToolCallRequest & { direct?: boolean };

/** Vueltas como mucho por mensaje: cada una es otra pasada del modelo. */
export const MAX_TOOL_STEPS = 3;
/** Lo que vuelve al modelo de una herramienta (≈ 1000 tokens): más haría lento el turno siguiente. */
export const MAX_RESULT_CHARS = 3200;
/** Un modelo en la nube sí encadena pasos y lee salidas largas sin frenar el teléfono. */
export const CLOUD_TOOL_STEPS = 20;
export const CLOUD_RESULT_CHARS = 16000;
/** Marca del mensaje que lleva el resultado al modelo. */
export const TOOL_MARK = '[Resultado de herramienta]';

export function toolInstructions(permission: ToolPermission, linux = false): string {
  if (permission === 'off') return '';
  if (permission === 'plan') return 'No puedes ejecutar nada: explica paso a paso lo que harías.';
  return [
    'Puedes usar herramientas. Para usar una, responde solo con un bloque así y espera el resultado:',
    '```herramienta\nleer: informe.txt\n```',
    'Herramientas:',
    '- leer: archivo (abre un archivo y te da su texto)',
    '- listar: carpeta (dice qué archivos hay)',
    '- escribir: archivo (y en las líneas siguientes el texto completo)',
    '- notas: palabras (busca en las notas del usuario)',
    '- agenda: día (mira sus eventos)',
    '- internet: búsqueda',
    ...(linux ? ['- ejecutar: comando (lo corre en Linux Debian y te da la salida; trabaja en la carpeta de los archivos)'] : []),
    'Si no hace falta ninguna, contesta normal.',
  ].join('\n');
}

/** El primer bloque de herramienta de la respuesta, o null. */
export function parseTool(reply: string): ToolCallRequest | null {
  const block = reply.match(/```(?:herramienta|tool)[ \t]*\n([\s\S]*?)(?:\n```|```|$)/i)?.[1];
  if (!block) return null;
  const lines = block.split('\n');
  // «leer: archivo». También lo que escribe a veces un modelo pequeño: «usar: leer» o el nombre solo, con «dato: archivo».
  const head = lines[0]!.match(/^\s*(?:usar\s*:\s*)?(listar|leer|escribir|notas|agenda|internet|ejecutar)\s*(?::\s*(.*))?$/i);
  if (!head) return null;
  const tool = head[1]!.toLowerCase() as ToolCallRequest['tool'];
  let rest = lines.slice(1);
  let value = (head[2] ?? '').trim();
  const data = rest[0]?.match(/^\s*(?:dato|archivo|carpeta)\s*:\s*(.*)$/i);
  if (!value && data) {
    value = data[1]!.trim();
    rest = rest.slice(1);
  }
  switch (tool) {
    case 'ejecutar': {
      // El comando puede seguir en las líneas siguientes (un guion corto).
      const command = [value, ...rest].join('\n').replace(/^\s*comando\s*:[ \t]*/i, '').trim();
      return command ? { tool, command } : null;
    }
    case 'listar':
      return { tool, path: value };
    case 'leer':
      return value ? { tool, path: value } : null;
    case 'escribir': {
      const content = rest.join('\n').replace(/^\s*contenido\s*:[ \t]*\n?/i, '');
      return value && content.trim() ? { tool, path: value, content } : null;
    }
    default:
      return value ? { tool, query: value } : null;
  }
}

/**
 * «¿Cómo se instala git?» pide una explicación, no que se haga: ahí un comando espera tu toque (el modelo quiso ejecutarlo).
 * «¿Qué versión hay?» o «instala git» sí son órdenes.
 */
export const asksHow = (message: string) =>
  /(?<![\p{L}])(?:c[oó]mo|expl[ií]ca(?:me|r)?|ens[eé][nñ]ame|qu[eé] (?:hace|significa)|para qu[eé] sirve)(?![\p{L}])/iu.test(message);

/** S1 y S3: «Aceptar ediciones» ejecuta solo en su carpeta de trabajo; /sdcard se ve si apruebas cada vez o con «Acceso total». */
export const sharesStorage = (permission: ToolPermission) => permission === 'ask' || permission === 'full';

/** ¿Se hace sin preguntar? (S1: «Aceptar ediciones» trabaja sola dentro de sus carpetas; internet sale del teléfono.) */
export const runsAlone = (permission: ToolPermission, request: ToolCallRequest) =>
  permission === 'full' || (permission === 'edits' && request.tool !== 'internet');

export function describeTool(r: ToolCallRequest): string {
  switch (r.tool) {
    case 'listar':
      return `Ver la carpeta ${r.path || '(raíz)'}`;
    case 'leer':
      return `Leer ${r.path}`;
    case 'escribir':
      return `Escribir ${r.path} (${r.content.length} letras)`;
    case 'notas':
      return `Buscar en tus notas: ${r.query}`;
    case 'agenda':
      return `Mirar la agenda: ${r.query}`;
    case 'internet':
      return `Buscar en internet: ${r.query}`;
    case 'ejecutar':
      return `Ejecutar: ${r.command.length > 160 ? `${r.command.slice(0, 160)}…` : r.command}`;
  }
}

export interface Root {
  uri: string;
  name: string;
}
export interface Entry {
  name: string;
  uri: string;
  isDir: boolean;
}

/**
 * Resuelve «carpeta/sub/archivo» dentro de las carpetas que el usuario añadió, sin salirse de ellas. Devuelve la carpeta donde
 * está (o iría) y, si existe, el elemento. El primer tramo puede ser el nombre de una carpeta añadida; si no, vale la primera.
 */
export function resolvePath(path: string, roots: Root[], list: (uri: string) => Entry[]): { folder: string; name: string; entry?: Entry } {
  if (!roots.length) throw new Error('No hay carpetas añadidas. Añade una en Perfil → Configuración general.');
  const parts = path.replace(/\\/g, '/').split('/').map((p) => p.trim()).filter((p) => p && p !== '.');
  if (parts.includes('..')) throw new Error('No se puede salir de las carpetas añadidas.');
  const named = roots.find((r) => r.name.toLowerCase() === parts[0]?.toLowerCase());
  let folder = (named ?? roots[0]!).uri;
  if (named) parts.shift();
  if (!parts.length) return { folder, name: '' };
  const find = (uri: string, name: string) => list(uri).find((e) => e.name.toLowerCase() === name.toLowerCase());
  for (const step of parts.slice(0, -1)) {
    const next = find(folder, step);
    if (!next?.isDir) throw new Error(`No existe la carpeta «${step}».`);
    folder = next.uri;
  }
  const name = parts[parts.length - 1]!;
  const entry = find(folder, name);
  return { folder, name, ...(entry ? { entry } : {}) };
}

/*
 * Órdenes claras que hace la app sin depender del modelo. Visto en el móvil y reproducido con Qwen3: con las instrucciones
 * completas no pide la herramienta; enseña el código y dice que lo ejecutó.
 */
const FILE = String.raw`([\w\-./]+\.(?:py|sh|js|txt|md|html|css|json|csv))`;
const CREATE = new RegExp(String.raw`^\s*(?:(?:por favor|ahora|oye)[,\s]+)?(?:cr[eé]a(?:me)?|crear|haz(?:me)?|escribe(?:me)?|guarda(?:me)?|genera(?:me)?)(?![\p{L}])[^\n]*?(?<![\w.])${FILE}(?![\w])`, 'iu');
const RUN = new RegExp(
  String.raw`^\s*(?:(?:por favor|ahora|ya|y|bien|ok)[,\s]+)*(?:ej[eé]c[uú]ta(?:lo|la|r)?|c[oó]rre(?:lo|la)?|pru[eé]balo)(?:\s+(?:el|ese|este|la|ese mismo))?(?:\s+(?:archivo|c[oó]digo|script|programa))?(?:\s+${FILE})?[\s.!]*(?:por favor)?[\s.!]*$`,
  'iu',
);

/** El archivo que pides crear («crea saludo.py que imprima hola»), o null. Preguntar cómo se hace no cuenta. */
export const fileAsked = (message: string): string | null => (asksHow(message) ? null : (message.match(CREATE)?.[1] ?? null));

/** «Ejecútalo», «corre saludo.py»: null si no es esa orden. */
export function runAsked(message: string): { file?: string } | null {
  const m = message.match(RUN);
  return m ? (m[1] ? { file: m[1] } : {}) : null;
}

export interface CodeBlockFound {
  lang: 'python' | 'sh' | 'js' | 'texto';
  code: string;
}
const LANGS: Record<string, CodeBlockFound['lang']> = { python: 'python', py: 'python', sh: 'sh', bash: 'sh', shell: 'sh', javascript: 'js', js: 'js' };

/** El último bloque de código de una respuesta (los de herramientas y acciones no cuentan). */
export function codeIn(reply: string): CodeBlockFound | null {
  let found: CodeBlockFound | null = null;
  for (const m of reply.matchAll(/```([\w+-]*)[ \t]*\n([\s\S]*?)```/g)) {
    const tag = m[1]!.toLowerCase();
    if (['herramienta', 'tool', 'accion', 'action', 'opciones'].includes(tag) || !m[2]!.trim()) continue;
    // Un bloque sin lenguaje con la «salida» inventada no es código.
    if (!tag && found) continue;
    found = { lang: LANGS[tag] ?? 'texto', code: m[2]!.replace(/\n$/, '') };
  }
  return found;
}

const RUNNERS: Record<string, string> = { py: 'python3', sh: 'sh', js: 'node' };
const DEFAULT_NAME: Record<string, string> = { python: 'programa.py', sh: 'programa.sh', js: 'programa.js' };

/**
 * El comando para «ejecútalo»: guarda el último código en la carpeta de trabajo y lo corre. `name` es el archivo del que se
 * habló. Null si no hay nada que ejecutar.
 */
export function runCommand(name: string | undefined, code: CodeBlockFound | null): string | null {
  const file = name ?? (code ? DEFAULT_NAME[code.lang] : undefined);
  const runner = RUNNERS[file?.split('.').pop()?.toLowerCase() ?? ''];
  if (!file || !runner || !/^[\w\-./]+$/.test(file) || file.includes('..') || file.startsWith('/')) return null;
  const run = `${runner} ${file}`;
  return code ? `cat > ${file} <<'PYRO_FIN'\n${code.code}\nPYRO_FIN\n${run}` : run;
}
