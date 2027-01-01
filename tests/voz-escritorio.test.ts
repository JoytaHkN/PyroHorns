// P087 fase 4 (voz de salida): el puente web manda cada operación de voz al núcleo Rust del escritorio, y en el teléfono suelto sigue fallando con su mensaje.
import { check, done } from './helpers';

const llamadas: { op: string; args: Record<string, unknown>; modo: 'sync' | 'async' }[] = [];
(globalThis as { pyrohornsDesktop?: unknown }).pyrohornsDesktop = {
  paths: { document: 'file:///d', cache: 'file:///c', bundle: 'file:///b' },
  fsSync: (op: string, args: Record<string, unknown>) => {
    llamadas.push({ op, args, modo: 'sync' });
    return op === 'voices_dir' ? '/datos/voces' : op === 'dictation_dir' ? '/datos/dictado' : null;
  },
  fsAsync: async (op: string, args: Record<string, unknown>) => {
    llamadas.push({ op, args, modo: 'async' });
    return op === 'voice_to_file' ? 2.5 : op === 'voice_measure' ? '{"ms":10,"seconds":1}' : null;
  },
};

async function main() {
  const v = await import('../modules/pyrohorns-llama/src/index.web');
  check(v.voicesDir() === '/datos/voces' && v.dictationDir() === '/datos/dictado', 'las carpetas vienen del núcleo');
  await v.voiceExtract('/x/p.tar.bz2', '/datos/voces/davefx', '/datos/voces/espeak-ng-data', 'abc');
  await v.voiceSpeak('/datos/voces/davefx', '/datos/voces/espeak-ng-data', 'hola', 1, 1.2, 1.5);
  v.voiceStop();
  v.voicePrune(['davefx:abc']);
  v.voiceDelete('/datos/voces/otra');
  check((await v.voiceMeasure('/d', '/e', 'hola', 0)) === '{"ms":10,"seconds":1}', 'medir devuelve el JSON');
  check((await v.voiceToFile('/d', '/e', 'hola', 0, 1, '/o.wav')) === 2.5, 'guardar a archivo devuelve los segundos');
  await v.dictationExtract('/x/c.tar.bz2', '/datos/dictado/canary', 'canary', '123');
  const ops = llamadas.map((l) => `${l.modo}:${l.op}`);
  for (const esperado of ['async:voice_extract', 'async:voice_speak', 'sync:voice_stop', 'sync:voice_prune', 'sync:voice_delete', 'async:voice_measure', 'async:voice_to_file', 'async:dictation_extract']) {
    check(ops.includes(esperado), `se llamó a ${esperado}`);
  }
  const habla = llamadas.find((l) => l.op === 'voice_speak')!;
  check(habla.args.sid === 1 && habla.args.speed === 1.2 && !('pitch' in habla.args), 'se manda la velocidad y no el tono');
  done();
}
void main();
