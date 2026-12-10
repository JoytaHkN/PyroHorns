/** Un audio o video a texto, por tramos, con el modelo de dictado. Lo usan «Transcribir» y el material de las asignaturas. */
import { audioChunk, audioClose, audioOpen, fileSize } from '@pyrohorns/llama';
import { joinChunks } from '@/lib/transcribe';
import { dictationPath, voiceModelInstalled } from '@/lib/voice/model';

const THREADS = 4;

/** El modelo de dictado es un archivo (whisper) o una carpeta con sus pesos. */
export function dictationReady(): boolean {
  const model = dictationPath();
  return voiceModelInstalled() || fileSize(`${model}/tokens.txt`) > 0 || fileSize(model) > 0;
}

export async function transcribeFile(uri: string, onPart: (done: number, total: number, seconds: number, text: string) => void, stopped: () => boolean): Promise<string> {
  const model = dictationPath();
  try {
    const { chunks, seconds } = await audioOpen(uri);
    const parts: string[] = [];
    for (let i = 0; i < chunks && !stopped(); i++) {
      onPart(i, chunks, seconds, joinChunks(parts));
      parts.push(await audioChunk(i, model, THREADS));
    }
    const text = joinChunks(parts);
    onPart(chunks, chunks, seconds, text);
    return text;
  } finally {
    await audioClose().catch(() => {});
  }
}
