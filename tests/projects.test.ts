import { execFileSync } from 'node:child_process';
import { andcodeScript, cloneScript, cloneSource, folderName, importScript, listReposScript, newProjectScript, parseRepos, phonePath, publishScript } from '@/lib/projects';
import { check, done } from './helpers';

check(folderName('  Mi Aplicación / v2 ') === 'Mi-Aplicacion-v2' && folderName('..') === '' && folderName("a';rm -rf") === 'a-rm--rf', 'nombres de carpeta seguros');
check(cloneSource('JoytaHkN/PyroHorns')?.url === 'https://github.com/JoytaHkN/PyroHorns.git', 'dueño/nombre');
check(cloneSource('https://github.com/a/b/tree/main/src')?.name === 'b' && cloneSource('github.com/a/b.git')?.name === 'b', 'direcciones de GitHub');
check(cloneSource('https://gitlab.com/g/sub/proy.git')?.name === 'proy' && cloneSource('hola') === null && cloneSource("a/b'; reboot") === null, 'otros y basura');
check(phonePath('content://com.android.externalstorage.documents/tree/primary%3AIA%2FProyectos') === '/sdcard/IA/Proyectos', 'carpeta del selector');
check(phonePath('content://x/tree/primary%3AIA/document/primary%3AIA%2FMi%20app') === '/sdcard/IA/Mi app', 'subcarpeta');
check(phonePath('file:///storage/emulated/0/Download/') === '/sdcard/Download' && phonePath('content://x/tree/1A2B-3C4D%3Afotos') === null, 'solo la memoria del teléfono');
check(parseRepos('aviso\n[{"nameWithOwner":"a/b","isPrivate":true}]')[0]?.nameWithOwner === 'a/b' && parseRepos('error').length === 0, 'lista de repos');
for (const script of [cloneScript('https://github.com/a/b.git', 'b'), newProjectScript('x'), importScript("/sdcard/a b's", 'a'), andcodeScript(), listReposScript(), publishScript("/sdcard/a b's", 'a')]) {
  let ok = true;
  try {
    execFileSync('sh', ['-n', '-c', script]);
  } catch {
    ok = false;
  }
  check(ok, 'la orden se puede leer en la shell');
}
done();
