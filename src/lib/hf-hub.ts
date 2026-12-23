// Cliente compartido de Hugging Face: una sola instancia con caché que reutilizan models.tsx y modelos-hf.tsx.
// Vive aparte de `hf.ts` para que este siga siendo puro (sin cargar módulos nativos) y se pueda probar en node.
import { makeHub } from '@/lib/hf';
import { getCloudKey } from '@/lib/cloud';

/** Cliente único de Hugging Face con caché y la llave del usuario si existe. */
export const hub = makeHub((url, init) => fetch(url, init), undefined, () => getCloudKey('huggingface'));
