// Visto en el móvil (2026-12-08): Qwen3-VL Q6 mirando una imagen llegó a 5,2 GiB y Android cerró la app.
import { modelById } from '@/data/models';
import { estimateRamGiB } from '@/data/models';
import { memoryMessage, memoryVerdict } from '@/lib/memory-rule';
import { check, done } from './helpers';

const q6 = modelById('qwen3-vl-4b-q6');
const seeing = estimateRamGiB(q6, 4096, true);
check(Math.abs(seeing - 5.2) < 0.2, `la estimación con imagen coincide con lo medido (${seeing.toFixed(2)} GiB)`);
const gib = 1024 * 1024;
check(memoryVerdict(q6, 4096, 6 * gib).fits && !memoryVerdict(q6, 4096, 6 * gib, 0, true).fits, 'con 6 GiB libres cabe para texto, no para mirar una imagen');
check(memoryVerdict(modelById('qwen3-vl-4b-q4'), 4096, 6 * gib, 0, true).fits, 'la versión Q4 sí cabe');
const message = memoryMessage(q6, memoryVerdict(q6, 4096, 3 * gib, 0, true), true);
check(message.includes('Qwen3-VL 4B') && !message.includes('LFM3'), 'para imágenes no sugiere un modelo que no ve');
done();
