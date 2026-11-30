/** Descarga de voces (P47): una a la vez; sigue aunque se salga de la pantalla (P41). */
import { create } from 'zustand';
import type { AppVoice } from '@/data/voices';
import { keepWorking } from '@/lib/background';
import { errorSummary } from '@/lib/log';
import { installAppVoice } from '@/lib/voice/app-voices';
import { cancelDownload } from '@pyrohorns/llama';

interface VoiceDownloads {
  active: { id: string; done: number; total: number; checking: boolean } | null;
  error: string | null;
}

export const useVoiceDownloads = create<VoiceDownloads>(() => ({ active: null, error: null }));

let target = '';

export async function downloadVoice(voice: AppVoice): Promise<void> {
  const set = useVoiceDownloads.setState;
  if (useVoiceDownloads.getState().active) return;
  const base = { id: voice.id, done: 0, total: voice.megabytes * 1e6, checking: false };
  set({ active: base, error: null });
  const done = keepWorking('Descargando una voz…');
  try {
    await installAppVoice(voice, {
      target: (path) => (target = path),
      progress: (n, total) => set({ active: { ...base, done: n, total } }),
      checking: () => set({ active: { ...base, done: base.total, checking: true } }),
    });
  } catch (e) {
    set({ error: errorSummary(e) });
  } finally {
    done();
    set({ active: null });
  }
}

/** Detiene la descarga; lo bajado se conserva y se continúa la próxima vez. */
export function stopVoiceDownload(): void {
  if (target) cancelDownload(target);
}
