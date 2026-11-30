/**
 * Conversación del modo de voz (P34): escuchar → pensar → hablar → volver a escuchar hasta que se cierre.
 * El teléfono se inyecta para poder probar el ciclo sin micrófono ni voz.
 */
import { splitSentences, webRequest, type VoiceReply } from './sentences';

export type VoicePhase = 'listening' | 'transcribing' | 'thinking' | 'speaking';

export interface VoiceDeps {
  /** Graba y transcribe; texto vacío si no se oyó nada. `heard`: lo que oyó, si la corrección lo cambió. */
  listen(): Promise<{ text: string; heard?: string }>;
  stopMic(): void;
  /** Corta y tira lo grabado, sin transcribirlo. */
  discardMic(): void;
  /** Envía y termina cuando la respuesta está completa. */
  send(text: string, web: boolean, heard?: string): Promise<void>;
  /** El globo del modo de voz: ¿busca en internet esta frase? */
  searches?(text: string): boolean;
  reply(): VoiceReply | null;
  /** Avisa cada vez que cambia la conversación; devuelve cómo dejar de avisar. */
  watch(onChange: () => void): () => void;
  /** Encola una frase para leerla. */
  say(sentence: string, done: () => void): void;
  hush(): void;
  /** Detiene la respuesta que se está generando. */
  cancel(): void;
  /** Termina cuando la app está en primer plano (con el marcador delante no se escucha). */
  foreground(): Promise<void>;
}

export interface VoiceState {
  phase: VoicePhase;
  /** Lo último que se entendió. */
  heard?: string;
  /** Error que detiene el modo de voz. */
  error?: string;
}

export function createVoiceSession(deps: VoiceDeps, onState: (patch: Partial<VoiceState>) => void) {
  let alive = false;
  /** Cambia con cada respuesta y con cada interrupción: lo que quedaba de la anterior se ignora. */
  let turn = 0;
  let queued = 0;
  let drain: (() => void) | null = null;
  let phase: VoicePhase = 'listening';
  let discard = false;

  const set = (next: VoicePhase, patch: Partial<VoiceState> = {}) => {
    phase = next;
    onState({ ...patch, phase: next });
  };
  const release = () => {
    const resolve = drain;
    drain = null;
    resolve?.();
  };
  const speak = (sentence: string, mine: number) => {
    queued++;
    set('speaking');
    deps.say(sentence, () => {
      if (mine !== turn) return;
      queued = Math.max(0, queued - 1);
      if (!queued) release();
    });
  };
  /** Espera a que se haya leído todo lo encolado. */
  const spoken = () =>
    new Promise<void>((resolve) => {
      drain = resolve;
      if (!queued) release();
    });

  async function answer(said: string, heard: string | undefined) {
    const mine = ++turn;
    queued = 0;
    let count = 0;
    const feed = (final: boolean) => {
      const reply = alive && mine === turn ? deps.reply() : null;
      if (!reply) return;
      const sentences = splitSentences(reply.text, final);
      for (; count < sentences.length; count++) speak(sentences[count]!, mine);
      if (final && reply.extra) speak(reply.extra, mine);
    };
    set('thinking', { heard: said });
    const { text, web } = webRequest(said);
    const unwatch = deps.watch(() => feed(false));
    try {
      await deps.send(text, web || !!deps.searches?.(text), heard);
    } finally {
      unwatch();
    }
    feed(true);
    if (alive && mine === turn) await spoken();
  }

  async function run() {
    try {
      while (alive) {
        await deps.foreground();
        if (!alive) return;
        discard = false;
        set('listening');
        const said = await deps.listen();
        // Si la app pasó a segundo plano mientras grababa, lo grabado no vale.
        if (!alive || discard || !said.text) continue;
        await answer(said.text, said.heard);
      }
    } catch (e) {
      alive = false;
      onState({ error: e instanceof Error ? e.message : String(e) });
    }
  }

  /** Calla (o deja de pensar) y vuelve a escuchar. */
  const interrupt = () => {
    if (!alive || (phase !== 'speaking' && phase !== 'thinking')) return;
    turn++;
    queued = 0;
    deps.hush();
    deps.cancel();
    release();
  };

  return {
    start() {
      if (alive) return;
      alive = true;
      void run();
    },
    /** El micrófono terminó de grabar y se está pasando a texto. */
    recorded() {
      if (alive && phase === 'listening') set('transcribing');
    },
    /** Tocar el círculo: termina de escuchar (se envía lo dicho) o interrumpe la respuesta (P35). */
    tap() {
      if (!alive) return;
      if (phase === 'listening') deps.stopMic();
      else interrupt();
    },
    /** La app deja de estar a la vista. */
    background() {
      if (!alive || phase !== 'listening') return;
      discard = true;
      deps.discardMic();
    },
    close() {
      if (!alive) return;
      alive = false;
      turn++;
      deps.discardMic();
      deps.hush();
      release();
    },
  };
}
