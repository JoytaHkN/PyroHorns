/**
 * La transmisión a la tele. Vive fuera de la pantalla: salir de Transmitir no la corta, y al volver siguen ahí los controles.
 * El aviso en primer plano la mantiene aunque se bloquee el teléfono.
 */
import { castControl, castDiscover, castPlay, castRemux, castSink, castStatus, castStop, type Tv } from '@pyrohorns/llama';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { keepWorking } from '@/lib/background';
import { attempts, verdict, type CastStatus } from '@/lib/cast-plan';
import { diag } from '@/lib/diag-log';
import { errorSummary } from '@/lib/log';
import { castRoute } from '@/lib/notice-route';
import { nextIndex, previousIndex, resumeFrom, type QueueItem, type Repeat } from '@/lib/stream';
import { useCastLibrary } from './cast-library';

export type CastFile = QueueItem;

interface Store {
  tvs: Tv[] | null;
  /** La tele a la que se envía lo de la cola. */
  device: Tv | null;
  queue: QueueItem[];
  /** Cuál de la cola está sonando o se eligió. */
  at: number;
  repeat: Repeat;
  shuffle: boolean;
  /** Segundos que se muestra cada foto. */
  hold: number;
  busy: string | null;
  playing: { tv: Tv; item: QueueItem; title: string; image: boolean; /** La tele aún no ha pedido el archivo. */ silent: boolean; since: number } | null;
  status: CastStatus | null;
  setDevice: (tv: Tv) => void;
  add: (items: QueueItem[]) => void;
  remove: (id: string) => void;
  move: (id: string, by: -1 | 1) => void;
  clear: () => void;
  setRepeat: (repeat: Repeat) => void;
  setShuffle: (shuffle: boolean) => void;
  setHold: (hold: number) => void;
  search: () => Promise<void>;
  /** Reproduce el de la cola en esa posición (o el actual) en la tele elegida. */
  playAt: (index?: number) => Promise<void>;
  next: () => Promise<void>;
  previous: () => Promise<void>;
  stop: () => Promise<void>;
  refresh: () => Promise<void>;
  control: (action: 'pause' | 'play' | 'seek' | 'volume', value?: number) => Promise<void>;
}

/** Cambia al empezar o detener: lo que estuviera a medias se abandona. */
let run = 0;
let release: (() => void) | null = null;
let stopped = 0;

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const readStatus = async () => (await castStatus()) as CastStatus;
const letGo = () => {
  release?.();
  release = null;
};

/** Mientras algo suena, se mira cómo va cada 3 s (también con otra pantalla abierta): así la cola avanza sola. */
let poll: ReturnType<typeof setInterval> | null = null;
const POLL_FOREGROUND_MS = 3000;
/** Con la app en segundo plano nadie mira la pantalla: basta avanzar la cola con menos frecuencia. */
const POLL_BACKGROUND_MS = 8000;
let pollRefresh: (() => Promise<void>) | null = null;
let pollSub: { remove: () => void } | null = null;
const schedulePoll = () => {
  if (poll) clearInterval(poll);
  const ms = AppState.currentState === 'active' ? POLL_FOREGROUND_MS : POLL_BACKGROUND_MS;
  poll = setInterval(() => void pollRefresh?.().catch(() => {}), ms);
};
const startPolling = (refresh: () => Promise<void>) => {
  if (poll) return;
  pollRefresh = refresh;
  schedulePoll();
  pollSub = AppState.addEventListener('change', () => poll && schedulePoll());
};
const stopPolling = () => {
  if (poll) clearInterval(poll);
  poll = null;
  pollRefresh = null;
  pollSub?.remove();
  pollSub = null;
};

export const useCast = create<Store>((set, get) => ({
  tvs: null,
  device: null,
  queue: [],
  at: 0,
  repeat: 'no',
  shuffle: false,
  hold: 6,
  busy: null,
  playing: null,
  status: null,
  setDevice: (device) => set({ device }),
  add: (items) => set((s) => ({ queue: [...s.queue, ...items.filter((i) => !s.queue.some((q) => q.uri === i.uri))] })),
  remove: (id) =>
    set((s) => {
      const index = s.queue.findIndex((q) => q.id === id);
      if (index < 0) return s;
      return { queue: s.queue.filter((q) => q.id !== id), at: index < s.at ? s.at - 1 : s.at };
    }),
  move: (id, by) =>
    set((s) => {
      const i = s.queue.findIndex((q) => q.id === id);
      const j = i + by;
      if (i < 0 || j < 0 || j >= s.queue.length) return s;
      const queue = [...s.queue];
      [queue[i], queue[j]] = [queue[j]!, queue[i]!];
      return { queue, at: s.at === i ? j : s.at === j ? i : s.at };
    }),
  clear: () => set({ queue: [], at: 0 }),
  setRepeat: (repeat) => set({ repeat }),
  setShuffle: (shuffle) => set({ shuffle }),
  setHold: (hold) => set({ hold }),
  search: async () => {
    set({ busy: 'Buscando televisores en tu wifi…' });
    try {
      const tvs = await castDiscover();
      set({ tvs, device: get().device && tvs.some((t) => t.host === get().device!.host && t.type === get().device!.type) ? get().device : tvs[0] ?? null });
      diag('tele', 'buscar', { dlna: tvs.filter((t) => t.type === 'dlna').length, cast: tvs.filter((t) => t.type === 'cast').length });
    } finally {
      set({ busy: null });
    }
  },
  playAt: async (index) => {
    const tv = get().device;
    const at = index ?? get().at;
    const item = get().queue[at];
    if (!tv) throw new Error('Primero busca y elige una tele.');
    if (!item) return;
    set({ at });
    const mine = ++run;
    const current = () => mine === run;
    const image = item.mime.startsWith('image/');
    letGo();
    // El aviso de trabajo lleva solo rótulos fijos (P108), no el nombre de la tele.
    release = keepWorking('Transmitiendo a la tele', castRoute, { notify: false });
    set({ busy: `Enviando a ${tv.name}…`, playing: null, status: null });
    let failure: unknown;
    let remuxFailure: unknown;
    try {
      const sink = tv.type === 'dlna' ? await castSink(tv).catch(() => '') : '';
      let converted: string | null = null;
      for (const attempt of attempts(tv.type, item.mime, sink)) {
        if (!current()) return;
        try {
          if (attempt.remux && !converted) {
            set({ busy: 'Preparando el video para esta tele (sin perder calidad)…' });
            try {
              converted = await castRemux(item.uri);
            } catch (e) {
              remuxFailure = e;
              throw e;
            }
          }
          if (!current()) return;
          set({ busy: `Enviando a ${tv.name}…` });
          await castPlay(tv, attempt.remux ? converted! : item.uri, attempt.mime, item.name);
          const start = Date.now();
          let result: ReturnType<typeof verdict> = 'wait';
          while (result === 'wait' && current()) {
            await wait(1000);
            result = verdict(await readStatus(), Date.now() - start, image);
          }
          if (!current()) return;
          if (result === 'fail') throw new Error('La tele no pudo reproducir ese formato.');
          stopped = 0;
          set({ playing: { tv, item, title: item.name, image, silent: result === 'silent', since: Date.now() } });
          const library = useCastLibrary.getState();
          library.seen(item);
          // Seguir donde quedaste (no con fotos ni en directo).
          const from = image ? 0 : resumeFrom(library.history.find((h) => h.uri === item.uri));
          if (from > 0) setTimeout(() => void castControl('seek', from).catch(() => {}), 2500);
          startPolling(get().refresh);
          diag('tele', 'reproducir', { tipo: tv.type, formato: attempt.mime, mp4: attempt.remux ? 1 : 0, sin_pedir: result === 'silent' ? 1 : 0, enlace: item.uri.startsWith('https://') ? 1 : 0, cola: get().queue.length });
          return;
        } catch (e) {
          failure = e;
          diag('tele', 'fallo', { tipo: tv.type, formato: attempt.mime, mp4: attempt.remux ? 1 : 0, error: errorSummary(e) });
          // Si no hay conexión, probar otros formatos solo hace perder tiempo.
          if (e instanceof Error && e.message.includes('No pude conectar')) break;
        }
      }
      if (!current()) return;
      letGo();
      await castStop().catch(() => {});
      // Lo del MP4 explica mejor por qué no se pudo («el audio no cabe…»).
      throw remuxFailure ?? failure;
    } catch (e) {
      if (current()) letGo();
      throw e;
    } finally {
      if (current()) set({ busy: null });
    }
  },
  next: async () => {
    const { queue, at, repeat, shuffle } = get();
    const n = nextIndex(queue.length, at, repeat === 'una' ? 'lista' : repeat, shuffle);
    if (n === null) return get().stop();
    await get().playAt(n);
  },
  previous: async () => {
    const n = previousIndex(get().queue.length, get().at);
    if (n !== null) await get().playAt(n);
  },
  stop: async () => {
    const { playing, status } = get();
    // Guardar la posición antes de limpiar, para seguir donde quedaste.
    if (playing && status && status.duration > 0 && !playing.image) {
      useCastLibrary.getState().progress(playing.item.uri, status.position, status.duration);
    }
    run++;
    letGo();
    stopPolling();
    set({ playing: null, status: null, busy: null });
    await castStop();
  },
  refresh: async () => {
    const { playing } = get();
    if (!playing || get().busy) return;
    const mine = run;
    const status = await readStatus();
    if (mine !== run) return;
    set({ status, playing: playing.silent && status.served > 0 ? { ...playing, silent: false } : playing });
    if (status.duration > 0 && !playing.image) useCastLibrary.getState().progress(playing.item.uri, status.position, status.duration);
    // Una foto pasa a la siguiente cuando termina su tiempo.
    if (playing.image) {
      if (get().queue.length > 1 && Date.now() - playing.since >= get().hold * 1000) await get().next();
      return;
    }
    // Terminó (o se paró con el mando): tres veces seguidas, porque al adelantar algunas teles dicen «parada» un instante.
    stopped = status.state === 'stopped' && status.served > 0 ? stopped + 1 : 0;
    if (stopped >= 3) {
      stopped = 0;
      const { queue, at, repeat, shuffle } = get();
      const n = nextIndex(queue.length, at, repeat, shuffle);
      if (n === null) await get().stop();
      else await get().playAt(n);
    }
  },
  control: async (action, value) => {
    await castControl(action, value);
    await get().refresh();
  },
}));
