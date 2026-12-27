import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { ChatRepo } from '@/db/repo';
import {
  backupSupported,
  bootStorage,
  clearBackupPassword,
  hasBackupPassword,
  setBackupPassword,
  startFresh,
  unlockWithBackupPassword,
} from '@/db/vault';
import type { BootResult } from '@/db/vault-types';
import { diag } from '@/lib/diag-log';
import { errorSummary, log } from '@/lib/log';
import { cleanConversations } from '@/lib/respuestas-duplicadas';
import type { ChatData } from '@/types/chat';
import { attachRepo, flushWrites, useChat } from './chat';

type State = 'loading' | 'ready' | 'locked' | 'unreadable' | 'error';

interface BootState {
  state: State;
  error: string | null;
  /** Hay contraseña de copia (el sobre existe). */
  backupSet: boolean;
  backupSupported: boolean;
  start: () => Promise<void>;
  /** Devuelve false si la contraseña es incorrecta. */
  unlock: (password: string) => Promise<boolean>;
  startFresh: () => Promise<void>;
  setBackupPassword: (password: string) => Promise<void>;
  clearBackupPassword: () => Promise<void>;
}

/** Una sola vez: quita las respuestas repetidas que dejó el fallo de OpenCode en el historial guardado (`lib/respuestas-duplicadas.ts`). */
const CLEAN_KEY = 'pyrohorns:limpieza-respuestas-duplicadas:1';

/** Nunca debe impedir abrir la app: si algo falla, el historial queda como estaba y se vuelve a intentar en el próximo arranque. */
async function cleanDuplicates(repo: ChatRepo, data: ChatData): Promise<ChatData> {
  try {
    if (await AsyncStorage.getItem(CLEAN_KEY)) return data;
    const { conversations, fixed } = cleanConversations(data.conversations);
    for (const m of fixed) await repo.updateMessage(m);
    await AsyncStorage.setItem(CLEAN_KEY, String(Date.now())).catch(() => {});
    if (fixed.length) diag('datos', 'limpieza_duplicados', { mensajes: fixed.length });
    return fixed.length ? { ...data, conversations } : data;
  } catch (e) {
    log.error('db.limpieza', e);
    return data;
  }
}

async function attach(repo: ChatRepo) {
  attachRepo(repo);
  const started = Date.now();
  const data = await cleanDuplicates(repo, await repo.loadAll());
  useChat.getState().hydrate(data);
  // Para decidir con datos si hace falta cargar el historial por partes: lo que cuesta abrir la base crece con los mensajes.
  diag('datos', 'carga_historial', { ms: Date.now() - started, conversaciones: data.conversations.length, mensajes: data.conversations.reduce((n, c) => n + c.messages.length, 0) });
}

/** Arranque en curso: la app y el orbe pueden pedirlo a la vez y la base se abre una sola vez. */
let starting: Promise<void> | null = null;

export const useBoot = create<BootState>()((set, get) => {
  const apply = async (r: BootResult) => {
    if (r.state === 'ready') {
      await attach(r.repo);
      set({ state: 'ready', error: null, backupSet: backupSupported ? await hasBackupPassword() : false });
    } else set({ state: r.state, error: r.state === 'error' ? r.message : null });
  };

  return {
    state: 'loading',
    error: null,
    backupSet: false,
    backupSupported,

    start: async () => {
      if (get().state === 'ready') return;
      starting ??= (async () => {
        set({ state: 'loading' });
        await apply(await bootStorage());
      })().finally(() => {
        starting = null;
      });
      return starting;
    },

    unlock: async (password) => {
      try {
        await attach(await unlockWithBackupPassword(password));
        set({ state: 'ready', error: null, backupSet: true });
        return true;
      } catch (e) {
        if (e instanceof Error && e.name === 'WrongPasswordError') return false;
        log.error('db.unlock', e);
        set({ error: errorSummary(e) });
        return false;
      }
    },

    startFresh: async () => {
      set({ state: 'loading' });
      await apply(await startFresh());
    },

    setBackupPassword: async (password) => {
      await flushWrites();
      await setBackupPassword(password);
      set({ backupSet: true });
    },

    clearBackupPassword: async () => {
      await clearBackupPassword();
      set({ backupSet: false });
    },
  };
});
