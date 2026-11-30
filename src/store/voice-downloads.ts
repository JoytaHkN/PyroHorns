/** Descargas de voces (P47) y de modelos de dictado (P48): una a la vez; siguen aunque se salga de la pantalla (P41). */
import { create } from 'zustand';
import type { DictationModel } from '@/data/dictation';
import type { AppVoice } from '@/data/voices';
import { keepWorking } from '@/lib/background';
import { errorSummary } from '@/lib/log';
import { installAppVoice, type InstallEvents } from '@/lib/voice/app-voices';
import { installDictation } from '@/lib/voice/dictation-models';
import { cancelDownload } from '@pyrohorns/llama';

interface VoiceDownloads {
  active: { id: string; done: number; total: number; checking: boolean } | null;
  error: string | null;
  /** Cambia al terminar una instalación, para que las listas vuelvan a mirar qué hay. */
  installed: number;
}

export const useVoiceDownloads = create<VoiceDownloads>(() => ({ active: null, error: null, installed: 0 }));

let target = '';

async function run(id: string, megabytes: number, label: string, install: (events: InstallEvents) => Promise<void>) {
  const set = useVoiceDownloads.setState;
  if (useVoiceDownloads.getState().active) return;
  const base = { id, done: 0, total: megabytes * 1e6, checking: false };
  set({ active: base, error: null });
  const done = keepWorking(label);
  try {
    await install({
      target: (path) => (target = path),
      progress: (n, total) => set({ active: { ...base, done: n, total } }),
      checking: () => set({ active: { ...base, done: base.total, checking: true } }),
    });
  } catch (e) {
    set({ error: errorSummary(e) });
  } finally {
    done();
    set((s) => ({ active: null, installed: s.installed + 1 }));
  }
}

export const downloadVoice = (voice: AppVoice) => run(voice.id, voice.megabytes, 'Descargando una voz…', (e) => installAppVoice(voice, e));

export const downloadDictation = (model: DictationModel) =>
  run(model.id, model.megabytes, 'Descargando un modelo de dictado…', (e) => installDictation(model, e));

/** Detiene la descarga; lo bajado se conserva y se continúa la próxima vez. */
export function stopVoiceDownload(): void {
  if (target) cancelDownload(target);
}
