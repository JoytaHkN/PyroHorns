// Ninguna escritura/copia de expo-file-system queda sin esperar (el 2026-12-26 había 17: la copia de Finanzas se borraba
// antes de escribirse y las notas se podían subir a medias). Corre scripts/revisar-escrituras.mjs (≈ 25 s en el teléfono).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { check, done } from './helpers';

if (!existsSync('node_modules/typescript')) {
  console.log('(sin node_modules: se revisa en la caché con sh scripts/sync-build.sh)');
} else {
  const r = spawnSync(process.execPath, ['scripts/revisar-escrituras.mjs'], { encoding: 'utf8' });
  if (r.stdout.trim()) console.log(r.stdout.trim());
  if (r.stderr.trim()) console.log(r.stderr.trim());
  check(r.status === 0, 'todas las escrituras, copias y lecturas de archivos se esperan (await)');
}
done();
