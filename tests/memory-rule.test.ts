// M6: regla de memoria al cargar. Cifras medidas el 2026-12-01 en el HUAWEI de 11,6 GB.
import { modelById } from '@/data/models';
import { applyMemoryRule, memoryMessage, memoryVerdict, MemoryDeclined } from '@/lib/memory-rule';
import { LlamaProvider, setMemoryGate, setNativeLlamaModule, type NativeLlamaModule } from '@/providers/llama';
import { check, done } from './helpers';

const GiB = 1024 * 1024; // KiB
const lfm = modelById('lfm3-1.7b');
const bolt = modelById('nemotron-bolt-uncensored');

check(memoryVerdict(lfm, 8192, 2.3 * GiB).fits, 'LFM3 cabe incluso con 2,3 GB libres');
check(!memoryVerdict(bolt, 4096, 2.3 * GiB).fits, 'Bolt no cabe con 2,3 GB libres (cerró la app)');
check(!memoryVerdict(bolt, 4096, 6.6 * GiB).fits, 'Bolt no cabe ni con 6,6 GB libres (80 % = 5,3; necesita 5,8)');
check(memoryVerdict(bolt, 4096, 8 * GiB).fits, 'Bolt cabe con 8 GB libres');
check(memoryVerdict(bolt, 4096, -1).fits && memoryVerdict(bolt, 4096, 0).fits, 'sin dato de memoria se deja pasar');
check(!memoryVerdict(bolt, 4096, 4 * GiB).fits && memoryVerdict(bolt, 4096, 4 * GiB, 4).fits, 'la memoria del modelo que se descarga cuenta como libre');
const text = memoryMessage(bolt, memoryVerdict(bolt, 4096, 2.3 * GiB));
check(text.includes('Nemotron') && /5,\d GB/.test(text) && /2,\d GB/.test(text) && text.includes('LFM3'), 'el aviso lleva las cifras y la salida');

const yes = async () => true;
const no = async () => false;
let asked = 0;
const counting = async () => {
  asked++;
  return true;
};
await applyMemoryRule(lfm, 8192, 4 * GiB, 0, true, counting);
check(asked === 0, 'si cabe no se pregunta');
await applyMemoryRule(bolt, 4096, 2 * GiB, 0, true, counting);
check(asked === 1, 'si no cabe se pregunta, cada vez');
await applyMemoryRule(bolt, 4096, 2 * GiB, 0, true, yes);
let declined = false;
try {
  await applyMemoryRule(bolt, 4096, 2 * GiB, 0, true, no);
} catch (e) {
  declined = e instanceof MemoryDeclined;
}
check(declined, 'si no quiere, no se carga');
declined = false;
try {
  await applyMemoryRule(bolt, 4096, 2 * GiB, 0, false, yes);
} catch (e) {
  declined = e instanceof MemoryDeclined;
}
check(declined, 'sin preguntar (carga anticipada) no se carga lo que no cabe');

// Proveedor: rechazar la carga no toca el modelo anterior ni llega al motor.
const seen = { loads: [] as string[], unloads: 0 };
const native: NativeLlamaModule = {
  isAvailable: async () => true,
  loadModel: async (id) => {
    seen.loads.push(id);
    return `${id}#${seen.loads.length}`;
  },
  generate: async (_i, _m, o) => {
    o.onEvent({ type: 'token', text: 'ok' });
    o.onEvent({ type: 'done' });
  },
  cancel: async () => {},
  unloadModel: async () => {
    seen.unloads++;
  },
};
setNativeLlamaModule(native);
const run = async (modelId: string) => {
  const out: string[] = [];
  for await (const ev of LlamaProvider.stream([{ role: 'user', content: 'hola' }], { modelId, mode: 'general', deep: false, contextTokens: 4096 })) out.push(ev.type);
  return out;
};
setMemoryGate(null);
await run('lfm3-1.7b');
check(seen.loads.length === 1, 'sin regla se carga');
setMemoryGate(async ({ modelId }) => {
  if (modelId === 'nemotron-bolt-uncensored') throw new MemoryDeclined(bolt, memoryVerdict(bolt, 4096, 2 * GiB));
});
let blocked = '';
try {
  await run('nemotron-bolt-uncensored');
} catch (e) {
  blocked = e instanceof Error ? e.name : '';
}
check(blocked === 'MemoryDeclined' && seen.loads.length === 1 && seen.unloads === 0, 'rechazado: no se carga ni se descarga el anterior');
await run('lfm3-1.7b');
check(seen.loads.length === 1, 'el modelo anterior sigue cargado y se reutiliza');
setMemoryGate(null);
done();
