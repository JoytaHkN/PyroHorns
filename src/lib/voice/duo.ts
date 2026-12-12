/** El audio a dos voces (Ana y Luis): cada intervención suena con una voz distinta del teléfono, o con el mismo timbre más grave o más agudo. */
import * as Speech from 'expo-speech';
import type { Turn } from '@/lib/cuaderno';
import { useSettings } from '@/store/settings';
import { stopSpeaking } from './speak';
import { toSpeech } from './text';

let epoch = 0;

export function stopDuo(): void {
  epoch++;
  void Speech.stop();
}

/** Lee el diálogo en orden; `onTurn` avisa cuál suena y `onEnd` cuando termina o se corta. */
export async function speakDuo(turns: Turn[], onTurn?: (index: number) => void, onEnd?: () => void): Promise<void> {
  stopSpeaking();
  const mine = ++epoch;
  const voices = (await Speech.getAvailableVoicesAsync().catch(() => [])).filter((v) => (v.language ?? '').toLowerCase().startsWith('es'));
  const first = voices[0]?.identifier;
  const second = voices.find((v) => v.identifier !== first)?.identifier ?? first;
  const distinct = first !== second;
  const rate = useSettings.getState().speechRate;
  let i = 0;
  const next = () => {
    if (mine !== epoch) return;
    if (i >= turns.length) return onEnd?.();
    const turn = turns[i]!;
    onTurn?.(i);
    i++;
    const text = toSpeech(turn.text);
    if (!text) return next();
    const voice = turn.host === 0 ? first : second;
    Speech.speak(text, { language: 'es', rate, pitch: distinct ? 1 : turn.host === 0 ? 1.2 : 0.8, ...(voice ? { voice } : {}), onDone: next, onError: next });
  };
  next();
}
