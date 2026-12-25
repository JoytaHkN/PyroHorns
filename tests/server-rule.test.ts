import { MemoryDeclined, applyServerRule, memoryVerdict } from '@/lib/memory-rule';
import { LOCAL_MODELS } from '@/data/models';
import { check, done } from './helpers';

const model = LOCAL_MODELS[0]!;
const v = memoryVerdict(model, 2048, 8_000_000);

(async () => {
  let stopped = 0;
  const stop = async () => { stopped++; };
  check((await applyServerRule(model, [], v, true, async () => false, stop)) === false && stopped === 0, 'sin servidores no pregunta ni apaga');
  check((await applyServerRule(model, ['Ollama'], v, true, async () => true, stop)) === true && stopped === 1, 'acepta: apaga y avisa');
  let err: unknown;
  try { await applyServerRule(model, ['llama.cpp'], v, true, async () => false, stop); } catch (e) { err = e; }
  check(err instanceof MemoryDeclined && stopped === 1, 'rechaza: no apaga y lanza MemoryDeclined');
  err = undefined;
  let asked = false;
  try { await applyServerRule(model, ['Ollama'], v, false, async () => { asked = true; return true; }, stop); } catch (e) { err = e; }
  check(err instanceof MemoryDeclined && !asked && stopped === 1, 'carga anticipada: ni pregunta ni apaga');
  done();
})();
