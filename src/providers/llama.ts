import { LOCAL_MODELS, estimateRamGiB } from '@/data/models';
import { ThinkSplitter } from '@/lib/think-parser';
import { diag } from '@/lib/diag-log';
import { useEngine } from '@/store/engine';
import { MockProvider } from './mock';
import type { ChatProvider, ProviderMessage, StreamEvent, StreamOptions } from './types';

/** Interfaz del módulo nativo (Expo Modules + JNI). Se inyecta en el paso 3. */
export interface NativeLlamaModule {
  /** Carga un GGUF y devuelve un id de modelo. */
  loadModel(modelId: string, contextTokens: number, threads: number): Promise<string>;
  /** Genera streaming de tokens. Los eventos llegan por `onEvent`. */
  generate(
    modelId: string,
    /** Conversación completa: instrucción, mensajes anteriores y el nuevo. */
    messages: ProviderMessage[],
    options: {
      threads?: number;
      /** Pide al modelo que no razone (se añade un bloque `<think></think>` vacío tras la plantilla). */
      noThink?: boolean;
      onEvent: (ev: StreamEvent) => void;
    },
    signal: AbortSignal
  ): Promise<void>;
  /** Procesa la instrucción por adelantado (opcional). */
  warm?(modelId: string, messages: ProviderMessage[], threads: number): Promise<void>;
  /** Texto corto aparte de la conversación (opcional); conserva la memoria del chat. */
  complete?(
    modelId: string,
    messages: ProviderMessage[],
    options: { threads: number; noThink: boolean; maxTokens: number; singleLine: boolean },
  ): Promise<string>;
  /** Visión (P77): una pregunta sobre una imagen (ruta del teléfono) con el complemento mmproj. Rechaza con un mensaje corto. */
  describeImage?(
    modelId: string,
    mmprojPath: string,
    imagePath: string,
    prompt: string,
    options: { threads: number; maxTokens: number },
  ): Promise<string>;
  /** Cancela la generación en curso. */
  cancel(modelId: string): Promise<void>;
  /** Descarga el modelo de la RAM. */
  unloadModel(modelId: string): Promise<void>;
  /** ¿Está disponible el módulo nativo? */
  isAvailable(): Promise<boolean>;
}

/** Hilos de generación: 6 de 8 núcleos, como LM Playground (n.º de núcleos − 2); en las medidas 8 daba más prefill y la generación no cambiaba. */
const DEFAULT_THREADS = 6;

/**
 * P90 (opción b, elegida por el usuario el 2026-12-04): con el teléfono muy caliente se usan menos núcleos, para que la
 * pantalla no vaya a tirones. La pone la app (lee el estado térmico); sin ella, siempre DEFAULT_THREADS.
 */
let threadPolicy: (() => number) | null = null;
export const setThreadPolicy = (fn: (() => number) | null) => {
  threadPolicy = fn;
};
const threads = () => {
  try {
    return threadPolicy?.() ?? DEFAULT_THREADS;
  } catch {
    return DEFAULT_THREADS;
  }
};

/** P90: el modelo se descarga tras este tiempo sin usarlo (libera unos 2–4 GB); el siguiente mensaje lo vuelve a cargar. */
export const IDLE_UNLOAD_MS = 5 * 60_000;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
function clearIdle() {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = null;
}
function scheduleIdle() {
  clearIdle();
  if (!loaded) return;
  idleTimer = setTimeout(() => {
    idleTimer = null;
    diag('modelo', 'reposo', { minutos: IDLE_UNLOAD_MS / 60_000 });
    void unloadLlamaModel();
  }, IDLE_UNLOAD_MS);
  // En las pruebas (Node) el temporizador no debe mantener vivo el proceso.
  (idleTimer as { unref?: () => void }).unref?.();
}

let nativeModule: NativeLlamaModule | null = null;

/**
 * Regla de memoria (M6): la pone la app, que sabe leer la memoria libre y preguntar al usuario. Si no se debe cargar,
 * lanza `MemoryDeclined`. `ask` falso: no preguntar (carga anticipada o textos cortos). Sin ella se carga siempre.
 */
export type MemoryGate = (req: { modelId: string; ctx: number; releasedGiB: number; ask: boolean; vision?: boolean }) => Promise<void>;
let memoryGate: MemoryGate | null = null;
export const setMemoryGate = (gate: MemoryGate | null) => {
  memoryGate = gate;
};

type LoadTarget = Pick<StreamOptions, 'modelId' | 'contextTokens'> & {
  /** Se va a mirar una imagen: ocupa más (complemento de visión). */
  vision?: boolean;
};

type PreloadTarget = LoadTarget & {
  /** Instrucción de sistema que se procesa justo después de cargar. */
  system?: string;
};

/** Última carga anticipada pedida: si se cambia varias veces de modelo, solo se carga el último. */
let wanted: PreloadTarget | null = null;

/** Modelo que se queda cargado entre mensajes (P15-3). Solo hay uno a la vez (PLAN §3). */
let loaded: { key: string; id: string } | null = null;
/** Cola de generaciones: un contexto nativo no admite dos generaciones a la vez. */
let tail: Promise<unknown> = Promise.resolve();

export function setNativeLlamaModule(mod: NativeLlamaModule) {
  nativeModule = mod;
  loaded = null; // el modelo cargado pertenecía al módulo anterior
}

/** Espera su turno; devuelve la función que lo libera. */
function acquire(): Promise<() => void> {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const prev = tail;
  tail = prev.then(() => gate);
  clearIdle();
  return prev.then(() => () => {
    release();
    scheduleIdle();
  });
}

/** Carga el modelo si no está ya cargado con el mismo contexto; si cambia el modelo o el contexto, descarga el anterior. */
async function ensureLoaded(native: NativeLlamaModule, opts: LoadTarget, ask = true): Promise<string> {
  const key = `${opts.modelId}@${opts.contextTokens}`;
  if (loaded && loaded.key === key) return loaded.id;
  await checkMemory(opts, ask);
  await dropLoaded(native);
  useEngine.getState().setLoading(true);
  const started = Date.now();
  diag('modelo', 'cargar', { modelo: opts.modelId, contexto: opts.contextTokens });
  try {
    const id = await native.loadModel(opts.modelId, opts.contextTokens, threads());
    loaded = { key, id };
    diag('modelo', 'cargado', { modelo: opts.modelId, ms: Date.now() - started });
    return id;
  } catch (e) {
    diag('modelo', 'carga_fallida', {
      modelo: opts.modelId,
      error: e instanceof Error ? e.message : String(e),
    });
    throw e;
  } finally {
    useEngine.getState().setLoading(false);
  }
}

/** Antes de soltar el modelo anterior: si no se carga el nuevo, el anterior sigue disponible. */
async function checkMemory(opts: LoadTarget, ask: boolean): Promise<void> {
  const model = LOCAL_MODELS.find((m) => m.id === opts.modelId);
  if (!memoryGate || !model) return;
  // El modelo que ya está cargado se descarga antes de cargar este: su memoria vuelve a estar libre.
  const [oldId, oldCtx] = loaded?.key.split('@') ?? [];
  const old = oldId ? LOCAL_MODELS.find((m) => m.id === oldId) : undefined;
  const releasedGiB = old ? estimateRamGiB(old, Number(oldCtx)) : 0;
  await memoryGate({ modelId: opts.modelId, ctx: opts.contextTokens, releasedGiB, ask, vision: opts.vision });
}

async function dropLoaded(native: NativeLlamaModule) {
  const current = loaded;
  loaded = null;
  if (current) diag('modelo', 'descargar', { modelo: current.key });
  if (current) await native.unloadModel(current.id).catch(() => {});
}

/**
 * Carga el modelo antes de que haga falta (al abrir el chat o cambiar de modelo). Los errores se callan aquí:
 * si falta el archivo o no se puede abrir, el mensaje lo dirá al enviar.
 */
export async function preloadLlamaModel(target: PreloadTarget): Promise<void> {
  const native = nativeModule;
  if (!native) return;
  wanted = target;
  const release = await acquire();
  try {
    if (wanted !== target) return;
    const fresh = loaded?.key !== `${target.modelId}@${target.contextTokens}`;
    const id = await ensureLoaded(native, target, false);
    // Si mientras tanto llegó un mensaje u otro modelo (`wanted` cambió), no se adelanta nada.
    if (fresh && target.system && native.warm && wanted === target) {
      useEngine.getState().setLoading(true);
      try {
        await native.warm(id, [{ role: 'system', content: target.system }], threads());
      } finally {
        useEngine.getState().setLoading(false);
      }
    }
  } catch {
    // Se reintenta al enviar.
  } finally {
    release();
  }
}

/**
 * Visión (P77): carga el modelo si hace falta (con la regla de memoria) y le hace una pregunta sobre una imagen. Espera su
 * turno como cualquier generación. El motor vacía la memoria del chat: el siguiente mensaje la procesa de nuevo.
 */
export async function describeWithLlama(
  opts: LoadTarget & { signal?: AbortSignal },
  mmprojPath: string,
  imagePath: string,
  prompt: string,
  maxTokens = 512,
): Promise<string> {
  const native = nativeModule;
  if (!native?.describeImage) throw new Error('Este teléfono no tiene el motor de visión');
  wanted = null;
  const release = await acquire();
  try {
    // Si el modelo ya está cargado para conversar, el complemento aún no cuenta: se comprueba igual.
    if (loaded?.key === `${opts.modelId}@${opts.contextTokens}`) await checkMemory({ ...opts, vision: true }, true);
    const modelId = await ensureLoaded(native, { ...opts, vision: true });
    if (opts.signal?.aborted) throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
    const abort = () => void native.cancel(modelId).catch(() => {});
    opts.signal?.addEventListener('abort', abort, { once: true });
    const started = Date.now();
    diag('vision', 'inicio', { modelo: opts.modelId });
    try {
      const text = await native.describeImage(modelId, mmprojPath, imagePath, prompt, { threads: threads(), maxTokens });
      diag('vision', 'fin', { ms: Date.now() - started, caracteres: text.length });
      return text;
    } catch (e) {
      diag('vision', 'fallo', { ms: Date.now() - started });
      // Tras un error el contexto nativo puede quedar en mal estado: la próxima vez se carga de nuevo.
      await dropLoaded(native);
      throw e;
    } finally {
      opts.signal?.removeEventListener('abort', abort);
    }
  } finally {
    release();
  }
}

/** Libera el modelo cargado (por ejemplo, para recuperar RAM). La siguiente generación lo vuelve a cargar. */
export async function unloadLlamaModel(): Promise<void> {
  const native = nativeModule;
  if (!native) return;
  wanted = null;
  const release = await acquire();
  try {
    await dropLoaded(native);
  } finally {
    release();
  }
}

export function isNativeLlamaAvailable(): boolean {
  return nativeModule !== null;
}

/** ¿Está ya cargado este modelo con este contexto? No carga nada (lo usa el dictado para no esperar una carga). */
export function isLoadedLlama(modelId: string, contextTokens: number): boolean {
  return loaded?.key === `${modelId}@${contextTokens}`;
}

/**
 * LlamaProvider: proveedor real basado en llama.cpp nativo.
 * Si el módulo nativo no está disponible (web, pruebas, Android sin native),
 * delega en MockProvider para que la UI siga funcionando igual.
 */
export const LlamaProvider: ChatProvider = {
  id: 'llama',
  async complete(messages: ProviderMessage[], opts: StreamOptions): Promise<string> {
    const native = nativeModule;
    if (!native?.complete) return '';
    wanted = null;
    const release = await acquire();
    try {
      const modelId = await ensureLoaded(native, opts, false);
      if (opts.signal?.aborted) throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
      const abort = () => void native.cancel(modelId).catch(() => {});
      opts.signal?.addEventListener('abort', abort, { once: true });
      try {
        const noThink = LOCAL_MODELS.find((m) => m.id === opts.modelId)?.thinking ?? false;
        return await native.complete(modelId, messages, { threads: threads(), noThink, maxTokens: opts.maxTokens ?? 32, singleLine: !!opts.singleLine });
      } finally {
        opts.signal?.removeEventListener('abort', abort);
      }
    } finally {
      release();
    }
  },
  async *stream(messages: ProviderMessage[], opts: StreamOptions): AsyncIterable<StreamEvent> {
    if (!nativeModule) {
      yield* MockProvider.stream(messages, opts);
      return;
    }

    const native = nativeModule;

    // Profundo apagado: los modelos con razonamiento no deben razonar (PLAN §3).
    const noThink = !opts.deep && (LOCAL_MODELS.find((m) => m.id === opts.modelId)?.thinking ?? false);

    wanted = null; // el mensaje manda sobre una carga anticipada pendiente
    const release = await acquire();
    let failed = false;
    try {
      const modelId = await ensureLoaded(native, opts);
      // «Detener» pulsado mientras se cargaba: no se genera nada.
      if (opts.signal?.aborted) throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
      for await (const ev of streamFromNative(native, modelId, messages, opts, noThink)) {
        if (ev.type === 'error') failed = true;
        yield ev;
      }
    } catch (e) {
      // Detener o no querer cargar un modelo que no cabe no son fallos del motor: el modelo anterior sigue bueno.
      failed = !(e instanceof Error && (e.name === 'AbortError' || e.name === 'MemoryDeclined'));
      throw e;
    } finally {
      // Tras un error el contexto nativo puede quedar en mal estado: la próxima vez se carga de nuevo.
      if (failed) await dropLoaded(native);
      release();
    }
  },
};

async function* streamFromNative(
  native: NativeLlamaModule,
  modelId: string,
  messages: ProviderMessage[],
  opts: StreamOptions,
  noThink: boolean
): AsyncGenerator<StreamEvent> {
  const queue: StreamEvent[] = [];
  let resolveEvent: (() => void) | null = null;
  let done = false;

  const wake = () => {
    const r = resolveEvent;
    resolveEvent = null;
    r?.();
  };
  const enqueue = (ev: StreamEvent) => {
    queue.push(ev);
    if (ev.type === 'done' || ev.type === 'error') done = true;
    wake();
  };

  const signal = opts.signal ?? new AbortController().signal;
  const abort = () => void native.cancel(modelId).catch(() => {});
  signal.addEventListener('abort', abort, { once: true });

  // La generación corre a la vez que se reparten sus fragmentos (P37-1). Antes se esperaba a que terminara y la respuesta
  // aparecía de golpe.
  const run = native
    .generate(modelId, messages, { threads: threads(), noThink, onEvent: enqueue }, signal)
    .catch((e: unknown) => enqueue({ type: 'error', message: String(e) }))
    .finally(() => {
      done = true;
      signal.removeEventListener('abort', abort);
      wake();
    });

  // El motor entrega todo mezclado; aquí se separa el razonamiento `<think>` del texto de la respuesta.
  const splitter = new ThinkSplitter();
  const mapEvent = function* (ev: StreamEvent): Generator<StreamEvent> {
    if (ev.type === 'token') {
      for (const part of splitter.push(ev.text)) {
        yield part.kind === 'thinking' ? { type: 'thinking_delta', text: part.text } : { type: 'token', text: part.text };
      }
      return;
    }
    if (ev.type === 'usage' || ev.type === 'done' || ev.type === 'error') {
      for (const part of splitter.flush()) {
        yield part.kind === 'thinking' ? { type: 'thinking_delta', text: part.text } : { type: 'token', text: part.text };
      }
    }
    yield ev;
  };

  while (queue.length > 0 || !done) {
    if (queue.length > 0) {
      yield* mapEvent(queue.shift()!);
      continue;
    }
    await new Promise<void>((res) => {
      resolveEvent = res;
    });
  }
  // El motor no admite dos generaciones a la vez: no se da por terminada hasta que vuelve.
  await run;
}
