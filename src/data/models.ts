import { CLOUD_COMPANIES } from './cloud-catalog';
import { MY_PC } from './my-pc';
/** De dónde sale un modelo de agente local (OpenCode, Antigravity o Claude Code con la suscripción del usuario). */
export interface LocalAgentRef {
  runtime: 'opencode' | 'agy' | 'claude';
  /** OpenCode: empresa del modelo. */
  provider?: string;
  /** Id que acepta la CLI (`provider/modelo` en OpenCode; el slug en Antigravity; el alias en Claude Code, '' = el de su plan). */
  model: string;
}

/** Modelos GGUF de la carpeta del proyecto. Ver PLAN.md → sección 3. */
export interface LocalModel {
  id: string;
  name: string;
  file: string;
  quant: string;
  /** Tamaño exacto del archivo. */
  bytes: number;
  role: string;
  /** Admite razonamiento (modo Profundo). */
  thinking: boolean;
  /** Su plantilla de chat admite herramientas. */
  tools: boolean;
  /** Contexto por defecto y con el interruptor Profundo (tokens). */
  defaultCtx: number;
  deepCtx: number;
  /** Memoria de la caché KV por token, en KB (f16). Medido desde el GGUF. */
  kvKBPerToken: number;
  /** No se incluye por defecto; solo por elección manual. */
  optional?: boolean;
  /** `chat` (por defecto), `vision` (ve imágenes con su complemento) o `aux` (no se usa solo). */
  kind?: 'chat' | 'vision' | 'aux' | 'imagegen';
  /** Complemento de visión (mmproj): se descarga en Modelos y se guarda como `file` junto a los modelos. */
  mmproj?: { url: string; sizeMB: number; note: string; file: string; bytes: number; sha256: string };
  /** No se resume con él la búsqueda web (guardar su memoria no está comprobado). */
  noRewrite?: boolean;
  /** Modelo en la nube: se usa con la clave del usuario. */
  cloud?: { provider: CloudProviderId; apiModel: string };
  /** Modelo de un agente local (OpenCode o Antigravity): lo atiende su propio proceso, no llama.cpp. */
  localAgent?: LocalAgentRef;
}

/** Identificador de empresa (ver cloud-catalog.ts). */
export type CloudProviderId = string;

/** Modelo que usa el botón «Nube» (NVIDIA; necesita la clave del usuario). */
export const CLOUD_DEFAULT_ID = 'nvidia:nvidia/nemotron-3-ultra-550b-a55b';

/** Sirve para conversar (no es un borrador ni un adaptador). */
/** «1.6 GB», o en MB para los archivos pequeños (no «0.0 GB»). */
export const sizeText = (m: Pick<LocalModel, 'bytes'>) => (m.bytes < 1e8 ? `${Math.round(m.bytes / 1e6)} MB` : `${(m.bytes / 1e9).toFixed(1).replace('.', ',')} GB`);

export const canChat = (m: LocalModel) => m.kind !== 'aux' && m.kind !== 'imagegen';

const QWEN_MMPROJ = {
  url: 'https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct-GGUF/resolve/main/mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf',
  sizeMB: 454,
  note: 'Es el oficial de Qwen3-VL 4B; con esta variante no está comprobado.',
  file: 'mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf',
  bytes: 453974304,
  sha256: '30ba2c7dd3127a4561b6cba9d13d0f711c91bdb38742e2f56d73c8cb596bd06d',
};
const MINICPM_MMPROJ = {
  url: 'https://huggingface.co/openbmb/MiniCPM-V-4.7-1B-gguf/resolve/main/mmproj-model-f16.gguf',
  sizeMB: 1110,
  note: 'Publicado por OpenBMB para MiniCPM-V 4.7 1B; con esta variante no está comprobado.',
  // El original se llama «mmproj-model-f16.gguf»: se guarda diciendo de qué modelo es.
  file: 'mmproj-MiniCPM-V-4.7-1B-f16.gguf',
  bytes: 1110117984,
  sha256: 'fb9cc047a3cdad5317fd8433a4aeda2d22f00f02ca4bd93b34ad84165b25a900',
};
const GEMMA4_MMPROJ = {
  url: 'https://huggingface.co/ggml-org/gemma-4-E4B-it-GGUF/resolve/main/mmproj-gemma-4-E4B-it-Q8_0.gguf',
  sizeMB: 560,
  note: 'Es el de Gemma 4 E4B (la base); no está comprobado que sirva con este modelo.',
  file: 'mmproj-gemma-4-E4B-it-Q8_0.gguf',
  bytes: 559874848,
  sha256: '9257f21a0f5358204b4a612cff83fad2e56412f4f607f0049331ce60c0cf9d34',
};

/** Valores comunes de los modelos añadidos el 2026-11-25: opcionales y sin medir. */
const extra = (m: Omit<LocalModel, 'optional' | 'tools' | 'thinking' | 'defaultCtx' | 'deepCtx'> & Partial<LocalModel>): LocalModel => ({
  optional: true,
  tools: false,
  thinking: false,
  defaultCtx: 4096,
  deepCtx: 8192,
  ...m,
});

const LISTED: (LocalModel | readonly ['libre', string, string, string, number])[] = [
  {
    id: 'lfm3-1.7b',
    name: 'LFM3 1.7B',
    file: 'LFM3-1.7B-Q4_K_M.gguf',
    quant: 'Q4_K_M',
    bytes: 1115637312,
    role: 'Principal · general, agente, títulos y resúmenes',
    thinking: true,
    tools: true,
    defaultCtx: 8192,
    deepCtx: 16384,
    kvKBPerToken: 12,
  },
  {
    id: 'qwen3-1.7b',
    name: 'Qwen3 1.7B',
    file: 'Qwen3-1.7B-Q4_K_M.gguf',
    quant: 'Q4_K_M',
    bytes: 1282439328,
    role: 'Código · programación, construcción, depuración',
    thinking: true,
    tools: true,
    defaultCtx: 8192,
    deepCtx: 16384,
    kvKBPerToken: 112,
  },
  {
    id: 'cybersecqwen-4b',
    name: 'CyberSecQwen 4B',
    file: 'CyberSecQwen-4B.Q4_K_M.gguf',
    quant: 'Q4_K_M',
    bytes: 2497277536,
    role: 'Especialista · Red y Blue Cyber',
    thinking: false,
    tools: false,
    defaultCtx: 4096,
    deepCtx: 8192,
    kvKBPerToken: 144,
  },
  {
    id: 'phi-3.5-mini',
    name: 'Phi-3.5 mini',
    file: 'Phi-3.5-mini-instruct-Q4_K_M.gguf',
    quant: 'Q4_K_M',
    bytes: 2393232672,
    role: 'Opcional · solo por elección manual',
    thinking: false,
    tools: false,
    defaultCtx: 4096,
    deepCtx: 4096,
    kvKBPerToken: 384,
    optional: true,
  },
  {
    // El GGUF declara arquitectura gemma4 (42 capas, ventana deslizante de 512, 2 cabezas KV). kvKBPerToken es una cota
    // superior (todas las capas globales): con la ventana deslizante el uso real es menor. Plantilla y razonamiento sin probar.
    id: 'nemotron-bolt-e4b',
    name: 'Nemotron 3.5 Bolt E4B',
    file: 'NVIDIA-Nemotron-3.5-Bolt-E4B-Q4_K_M.gguf',
    quant: 'Q4_K_M',
    bytes: 6180446208,
    role: 'Opcional · en prueba de rendimiento',
    // Gemma 4 razona: sin esto, con «Profundo» apagado razonaba igual (3,5 min por una pregunta corta).
    thinking: true,
    tools: false,
    defaultCtx: 4096,
    deepCtx: 4096,
    kvKBPerToken: 172,
    optional: true,
    mmproj: GEMMA4_MMPROJ,
  },
  extra({
    id: 'nemotron-bolt-uncensored',
    name: 'Nemotron 3.5 Bolt sin restricciones',
    file: 'NVIDIA-Nemotron-3.5-Bolt-E4B-Uncensored-AD-Q4_K_M-00001-of-00001.gguf',
    quant: 'Q4_K_M',
    bytes: 5060482880,
    role: 'Opcional · variante sin filtros, sin probar',
    thinking: true,
    deepCtx: 4096,
    kvKBPerToken: 172,
    mmproj: GEMMA4_MMPROJ,
  }),
  extra({
    id: 'llama-nemotron-8b',
    name: 'Nemotron Nano 8B',
    file: 'Llama-3.1-Nemotron-Nano-8B-v1-Q4_K_M.gguf',
    quant: 'Q4_K_M',
    bytes: 4920737344,
    role: 'Solo declara inglés · puede no caber en memoria',
    deepCtx: 4096,
    kvKBPerToken: 128,
  }),
  extra({
    id: 'llama-nemotron-8b-nv',
    name: 'Nemotron Nano 8B (copia 2)',
    file: 'nvidia-llama-3_1-nemotron-nano-8b-v1-q4_k_m.gguf',
    quant: 'Q4_K_M',
    bytes: 4920736640,
    role: 'El mismo modelo que el anterior',
    deepCtx: 4096,
    kvKBPerToken: 128,
  }),
  extra({
    id: 'dory-4b',
    name: 'Dory 1.0 4B',
    file: 'Dory1.0-4B-Q4_K_M-noimat.gguf',
    quant: 'Q4_K_M',
    bytes: 2431669184,
    role: 'Experimental · motor con parche aún no aceptado oficialmente',
    thinking: true,
    defaultCtx: 2048,
    deepCtx: 4096,
    kvKBPerToken: 768,
    noRewrite: true,
  }),
  extra({
    id: 'qwen3-vl-4b-q4',
    name: 'Qwen3-VL 4B',
    file: 'Qwen3-VL-4B-Instruct-Uncensored-AD-Q4_K.gguf',
    quant: 'Q4_K',
    bytes: 2488824256,
    role: 'Visión · sin filtros · por ahora solo texto',
    kind: 'vision',
    kvKBPerToken: 144,
    mmproj: QWEN_MMPROJ,
  }),
  extra({
    id: 'qwen3-vl-4b-q6',
    name: 'Qwen3-VL 4B (Q6)',
    file: 'Qwen3-VL-4B-Instruct-Uncensored-AD-Q6_K.gguf',
    quant: 'Q6_K',
    bytes: 3677270976,
    role: 'Visión · más pesado y lento que el Q4 · por ahora solo texto',
    kind: 'vision',
    kvKBPerToken: 144,
    mmproj: QWEN_MMPROJ,
  }),
  extra({
    id: 'minicpm-v-1b',
    name: 'MiniCPM-V 1B',
    file: 'MiniCPM-V-4.7-1B-AD-Q4_K_M.gguf',
    quant: 'Q4_K_M',
    bytes: 666104928,
    role: 'Visión · el más ligero · por ahora solo texto',
    kind: 'vision',
    thinking: true,
    defaultCtx: 8192,
    kvKBPerToken: 48,
    mmproj: MINICPM_MMPROJ,
  }),
  extra({
    id: 'minicpm-v-1b-q5',
    name: 'MiniCPM-V 1B (Q5)',
    file: 'MiniCPM-V-4.7-1B-AD-Q5_K_M-Q4_K_M.gguf',
    quant: 'Q5_K_M',
    bytes: 692790368,
    role: 'Visión · algo más fino que el Q4 · por ahora solo texto',
    kind: 'vision',
    thinking: true,
    defaultCtx: 8192,
    kvKBPerToken: 48,
    mmproj: MINICPM_MMPROJ,
  }),
  extra({
    id: 'cosmos3-nano-vlm',
    name: 'Cosmos3 Nano VLM',
    file: 'Cosmos3-Nano-VLM.Q4_K_M.gguf',
    quant: 'Q4_K_M',
    bytes: 5027784832,
    role: 'Visión y robótica · no encontré su complemento',
    kind: 'vision',
    deepCtx: 4096,
    kvKBPerToken: 144,
  }),
  // P85: generar imágenes (stable-diffusion.cpp). DreamShaper 8 con LCM (6 pasos), único generador desde el 2026-12-07. CreativeML OpenRAIL-M.
  extra({
    id: 'dreamshaper8-lcm',
    name: 'DreamShaper 8 LCM',
    file: 'dreamshaper_8LCM-iq4_nl-imv2.gguf',
    quant: 'IQ4_NL',
    bytes: 1570742432,
    role: 'Genera imágenes de 512 px en 6 pasos · CreativeML OpenRAIL-M',
    kind: 'imagegen',
    kvKBPerToken: 0,
  }),
  extra({
    id: 'realistic-vision6',
    name: 'Realistic Vision 6 (fotos)',
    file: 'realisticVisionV60B1_v51HyperVAE-Q4_0.gguf',
    quant: 'Q4_0',
    bytes: 1570410496,
    role: 'Imágenes con aspecto de fotografía, en 6 pasos · CreativeML OpenRAIL-M',
    kind: 'imagegen',
    kvKBPerToken: 0,
  }),
  extra({
    id: 'animemix-lcm',
    name: 'AnimeMix LCM (anime)',
    file: 'LCM_AAM_AnyLoRA_AnimeMix.safetensors',
    quant: 'F16',
    bytes: 2133804992,
    role: 'Imágenes de estilo anime, en 6 pasos · CreativeML OpenRAIL-M',
    kind: 'imagegen',
    kvKBPerToken: 0,
  }),
  extra({
    id: 'sdxs-512',
    name: 'SDXS (borrador rápido)',
    file: 'sdxs-512-tinySDdistilled_Q8_0.gguf',
    quant: 'Q8_0',
    bytes: 682847200,
    role: 'La más rápida (1 paso), con menos detalle · OpenRAIL++',
    kind: 'imagegen',
    kvKBPerToken: 0,
  }),
  // v1 etapa 3: vectores de significado para «Mis documentos». Granite (IBM), Apache-2.0; medido 12/12 en español.
  extra({
    id: 'granite-embed',
    name: 'Búsqueda en documentos (Granite)',
    file: 'granite-embedding-278m-multilingual-Q4_K_M.gguf',
    quant: 'Q4_K_M',
    bytes: 218732192,
    role: 'Encuentra en tus documentos lo que preguntas, aunque uses otras palabras · Apache-2.0',
    kind: 'aux',
    kvKBPerToken: 0,
  }),
  extra({
    id: 'taesd-sd15',
    name: 'TAESD (final rápido al dibujar)',
    // El original se llama «diffusion_pytorch_model.safetensors»: se guarda diciendo qué es.
    file: 'taesd-sd15.safetensors',
    quant: 'F32',
    bytes: 9793292,
    role: 'Termina antes las imágenes de DreamShaper · MIT',
    kind: 'aux',
    kvKBPerToken: 0,
  }),
  extra({
    id: 'draft-qwen35-4b',
    name: 'Borrador Qwen3.5 4B',
    file: 'Qwen3.5-4B-Qwen3.8-27B-Draft-Q4_K_M.gguf',
    quant: 'Q4_K_M',
    bytes: 2724766560,
    role: 'Ayudante de Qwen3.8 27B (que no está): no se usa solo',
    kind: 'aux',
    kvKBPerToken: 80,
  }),
  extra({
    id: 'draft-qwen35-08b',
    name: 'Borrador Qwen3.5 0.8B',
    file: 'Qwen3.5-0.8B-Qwen3.8-27B-Draft-Q4_K_M.gguf',
    quant: 'Q4_K_M',
    bytes: 503507584,
    role: 'Ayudante de Qwen3.8 27B (que no está): no se usa solo',
    kind: 'aux',
    kvKBPerToken: 48,
  }),
  extra({
    id: 'lora-bonsai-2b',
    name: 'Ternary-Bonsai LoRA',
    file: 'Ternary-Bonsai-2-2B-Uncensored-LoRA.gguf',
    quant: 'LoRA',
    bytes: 1187136,
    role: 'Adaptador sin su modelo base: no se usa solo',
    kind: 'aux',
    kvKBPerToken: 0,
  }),
  extra({
    // NVIDIA Nemotron 3 Nano 4B (oficial, híbrido nemotron_h): solo 4 capas de atención, así que su caché es pequeña (≈16 KB por token).
    id: 'nemotron-nano-4b',
    name: 'Nemotron 3 Nano 4B',
    file: 'NVIDIA-Nemotron3-Nano-4B-Q4_K_M.gguf',
    quant: 'Q4_K_M',
    bytes: 2837072864,
    role: 'NVIDIA · edge · razona · solo inglés y código',
    thinking: true,
    defaultCtx: 8192,
    deepCtx: 16384,
    kvKBPerToken: 16,
  }),
  // P44: versiones que se pueden descargar y no estaban en la lista (ver src/data/downloads.ts).
  ['libre', 'lfm3-1.7b', 'LFM3 1.7B sin restricciones', 'LFM3-1.7B-Uncensored-AD-Q4_K_M.gguf', 1132208000] as const,
  ['libre', 'qwen3-1.7b', 'Qwen3 1.7B sin restricciones', 'Qwen3-1.7B-abliterated.Q4_K_M.gguf', 1107409024] as const,
  ['libre', 'phi-3.5-mini', 'Phi-3.5 mini sin restricciones', 'Phi-3.5-mini-instruct_Uncensored.i1-Q4_K_M.gguf', 2393232896] as const,
  ['libre', 'llama-nemotron-8b', 'Nemotron Nano 8B sin restricciones', 'Llama-3.1-Nemotron-Nano-8B-v1-abliterated-Uncensored-Toxic-DPO.Q4_K_M.gguf', 4920737952] as const,
  ['libre', 'nemotron-nano-4b', 'Nemotron 3 Nano 4B sin restricciones', 'Nemotron3-Nano-4B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf', 2837073312] as const,
  extra({
    id: 'qwen3-vl-4b-oficial',
    name: 'Qwen3-VL 4B oficial',
    file: 'Qwen3VL-4B-Instruct-Q4_K_M.gguf',
    quant: 'Q4_K_M',
    bytes: 2497281664,
    role: 'Visión · la del creador · por ahora solo texto',
    kind: 'vision',
    kvKBPerToken: 144,
    mmproj: QWEN_MMPROJ,
  }),
  ['libre', 'qwen3-vl-4b-oficial', 'Qwen3-VL 4B sin restricciones', 'Qwen3-VL-4B-Instruct-c_abliterated-v2.Q4_K_M.gguf', 2497282848] as const,
  extra({
    id: 'minicpm-v-1b-oficial',
    name: 'MiniCPM-V 1B oficial',
    file: 'MiniCPM-V-4_7-1B-Q4_K_M.gguf',
    quant: 'Q4_K_M',
    bytes: 672003680,
    role: 'Visión · la del creador · por ahora solo texto',
    kind: 'vision',
    thinking: true,
    defaultCtx: 8192,
    kvKBPerToken: 48,
    mmproj: MINICPM_MMPROJ,
  }),
  ['libre', 'minicpm-v-1b-oficial', 'MiniCPM-V 1B sin restricciones', 'Sakura-MiniCPM-V-4.7-1B-Uncensored-Q4_K_M-0.63GiB.gguf', 672003968] as const,
];

export const LOCAL_MODELS: LocalModel[] = [];
for (const item of LISTED) {
  if (!Array.isArray(item)) LOCAL_MODELS.push(item as LocalModel);
  else {
    const [, baseId, name, file, bytes] = item as readonly ['libre', string, string, string, number];
    LOCAL_MODELS.push(libreOf(LOCAL_MODELS.find((m) => m.id === baseId)!, name, file, bytes));
  }
}

/** Versión sin restricciones de un modelo de la lista: mismos ajustes que su base, publicada por terceros. */
function libreOf(base: LocalModel, name: string, file: string, bytes: number): LocalModel {
  return { ...base, id: `${base.id}-libre`, name, file, bytes, role: 'Sin restricciones · publicada por terceros', optional: true, tools: false, noRewrite: base.noRewrite };
}

/** Agentes en la nube: uno por modelo de cada empresa del catálogo (cloud-catalog.ts, generado). */
export const CLOUD_MODELS: LocalModel[] = [...CLOUD_COMPANIES, MY_PC].flatMap((c) =>
  c.models.map((m) => ({
    id: `${c.id}:${m.apiModel}`,
    name: m.name,
    file: '',
    quant: '',
    bytes: 0,
    role: c.name,
    thinking: true,
    tools: false,
    defaultCtx: 32768,
    deepCtx: 65536,
    kvKBPerToken: 0,
    cloud: { provider: c.id, apiModel: m.apiModel },
  })),
);

/**
 * «Claude · automático» (pedido del usuario, por defecto): no es un modelo real de la API, es una señal que
 * claude-router.ts reemplaza por Haiku, Sonnet u Opus según el pedido, justo antes de llamar a la nube. No va en
 * cloud-catalog.ts (ese archivo es generado) para que no se borre al regenerarlo. Va primero en la lista de Anthropic
 * para que sea la opción natural al elegir ese proveedor; los niveles fijos siguen disponibles para elegir a mano.
 */
const CLAUDE_AUTO: LocalModel = {
  id: 'anthropic:auto',
  name: 'Claude · automático (recomendado)',
  file: '',
  quant: '',
  bytes: 0,
  role: 'Anthropic (Claude)',
  thinking: true,
  tools: false,
  defaultCtx: 32768,
  deepCtx: 65536,
  kvKBPerToken: 0,
  cloud: { provider: 'anthropic', apiModel: 'auto' },
};
{
  const at = CLOUD_MODELS.findIndex((m) => m.cloud?.provider === 'anthropic');
  if (at >= 0) CLOUD_MODELS.splice(at, 0, CLAUDE_AUTO);
}

export const FALLBACK_MODEL_ID = 'lfm3-1.7b';

/**
 * Modelos de los agentes locales (OpenCode y Antigravity), descubiertos al usarlos: no están escritos en el código porque
 * cambian con la cuenta y con el servidor. Se registran aquí para que el resto de la app los trate como un modelo más.
 */
export const AGENT_MODELS: LocalModel[] = [];

/** Prefijo de los modelos de Claude Code en el chat general (spec 002, corrección B). */
export const CLAUDE_CODE_PREFIX = 'claude-code:';

/**
 * Claude Code con la suscripción del usuario (Cuenta 1 o 2, la elegida al escogerlo) en el chat general: corre `claude -p` dentro del
 * Debian de la app, sin herramientas (solo responde). Los alias son los que acepta la CLI; «el de tu plan» no pasa `--model`.
 */
export const CLAUDE_CODE_MODELS: LocalModel[] = [
  { alias: '', name: 'Claude Code · el de tu plan' },
  { alias: 'sonnet', name: 'Claude Code · Sonnet' },
  { alias: 'opus', name: 'Claude Code · Opus' },
  { alias: 'haiku', name: 'Claude Code · Haiku' },
].map(({ alias, name }) => ({
  id: `${CLAUDE_CODE_PREFIX}${alias || 'plan'}`,
  name,
  file: '',
  quant: '',
  bytes: 0,
  role: 'Claude Code · tu suscripción',
  thinking: true,
  tools: false,
  defaultCtx: 200_000,
  deepCtx: 200_000,
  kvKBPerToken: 0,
  localAgent: { runtime: 'claude', model: alias },
}));
AGENT_MODELS.push(...CLAUDE_CODE_MODELS);

/** Suma o actualiza modelos de agentes; nunca quita los viejos, para que una conversación guardada con uno siga abriéndose. */
export function registerAgentModels(models: LocalModel[]): void {
  for (const m of models) {
    const i = AGENT_MODELS.findIndex((x) => x.id === m.id);
    if (i >= 0) AGENT_MODELS[i] = m;
    else AGENT_MODELS.push(m);
  }
}

const GIB = 1024 ** 3;

/**
 * Un modelo de agente guardado que aún no está en [AGENT_MODELS] (la lista llega después de arrancar): se reconoce por su
 * id para que el chat siga usando el agente elegido en vez de caer al modelo de siempre.
 */
function agentPlaceholder(id: string): LocalModel | null {
  const opencode = id.startsWith('opencode-local:');
  const agy = id.startsWith('agy-local:');
  if (!opencode && !agy) return null;
  const rest = id.slice((opencode ? 'opencode-local:' : 'agy-local:').length);
  if (!rest) return null;
  const slash = rest.indexOf('/');
  const provider = opencode ? (slash > 0 ? rest.slice(0, slash) : undefined) : undefined;
  const model = opencode ? (slash > 0 ? rest.slice(slash + 1) : rest) : rest;
  return {
    id,
    name: model,
    file: '',
    quant: '',
    bytes: 0,
    role: opencode ? 'OpenCode · local' : 'Antigravity · tu cuenta de Google',
    thinking: true,
    tools: true,
    defaultCtx: 200_000,
    deepCtx: 200_000,
    kvKBPerToken: 0,
    localAgent: opencode ? { runtime: 'opencode', ...(provider ? { provider } : {}), model } : { runtime: 'agy', model },
  };
}

export function modelById(id: string): LocalModel {
  return LOCAL_MODELS.find((m) => m.id === id) ?? CLOUD_MODELS.find((m) => m.id === id) ?? AGENT_MODELS.find((m) => m.id === id) ?? agentPlaceholder(id) ?? LOCAL_MODELS[0]!;
}

/** Tamaño para mostrar, en GB decimales (como los muestra Android). */
export const sizeGB = (m: LocalModel) => m.bytes / 1e9;

/** La memoria «ligera»: gasta menos RAM (con Qwen3 1.7B, unos 450 MB menos), a cambio de recordar menos de la conversación. */
export const SHORT_CONTEXT = 4096;

/** `short` (elegible en el chat) recorta los modelos del teléfono; Profundo pide más memoria a propósito y no se recorta. */
export const contextTokens = (m: LocalModel, deep: boolean, short: boolean) =>
  deep ? m.deepCtx : short && !m.cloud && !m.localAgent ? Math.min(m.defaultCtx, SHORT_CONTEXT) : m.defaultCtx;

/** RAM estimada en GiB: pesos + contexto × KB por token + 0,4 GiB de buffers (PLAN, sección 3). */
export function estimateRamGiB(m: LocalModel, ctx: number, vision = false): number {
  // Para mirar una imagen se suman el complemento y lo que ocupa procesarla. Medido el 2026-12-08: Qwen3-VL Q6 llegó a 5,2 GiB
  // (se estimaban 4,4) y Android cerró la app.
  const seeing = vision && m.mmproj ? m.mmproj.bytes / GIB + 0.4 : 0;
  return m.bytes / GIB + (ctx * m.kvKBPerToken) / (1024 * 1024) + 0.4 + seeing;
}

/** Regla de memoria: cabe si la estimación no supera el 80 % de la RAM libre. */
export function fitsInMemory(m: LocalModel, ctx: number, freeGiB: number, vision = false): boolean {
  return estimateRamGiB(m, ctx, vision) <= freeGiB * 0.8;
}
