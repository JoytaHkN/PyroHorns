import { execFileSync } from 'node:child_process';
import { andcodeScript, cloneScript, cloneSource, folderName, importScript, jobStep, listReposScript, newProjectScript, parseRepos, phonePath, publishScript } from '@/lib/projects';
import { check, done } from './helpers';

check(folderName('  Mi Aplicación / v2 ') === 'Mi-Aplicacion-v2' && folderName('..') === '' && folderName("a';rm -rf") === 'a-rm--rf', 'nombres de carpeta seguros');
check(cloneSource('JoytaHkN/PyroHorns')?.url === 'https://github.com/JoytaHkN/PyroHorns.git', 'dueño/nombre');
check(cloneSource('https://github.com/a/b/tree/main/src')?.name === 'b' && cloneSource('github.com/a/b.git')?.name === 'b', 'direcciones de GitHub');
check(cloneSource('https://gitlab.com/g/sub/proy.git')?.name === 'proy' && cloneSource('hola') === null && cloneSource("a/b'; reboot") === null, 'otros y basura');
check(cloneSource('JoytaHkN/Pyrohorn') === null && parseRepos(' aviso\n[{"nameWithOwner":"JoytaHkN/Pyrohorn","isPrivate":false},{"nameWithOwner":"JoytaHkN/PyroHorns","isPrivate":false}]').length === 1, 'excluye la copia antigua de Pyrohorn');
check(phonePath('content://com.android.externalstorage.documents/tree/primary%3AIA%2FProyectos') === '/sdcard/IA/Proyectos', 'carpeta del selector');
check(phonePath('content://x/tree/primary%3AIA/document/primary%3AIA%2FMi%20app') === '/sdcard/IA/Mi app', 'subcarpeta');
check(phonePath('file:///storage/emulated/0/Download/') === '/sdcard/Download' && phonePath('content://x/tree/1A2B-3C4D%3Afotos') === null, 'solo la memoria del teléfono');
check(parseRepos('aviso\n[{"nameWithOwner":"a/b","isPrivate":true}]')[0]?.nameWithOwner === 'a/b' && parseRepos('error').length === 0, 'lista de repos');
const down = jobStep('Receiving objects:  50% (500/1000), 12.00 MiB | 2.00 MiB/s');
check(down?.label === 'Descargando' && Math.abs(down.value! - 0.45) < 0.001 && down.detail === '12.00 MiB | 2.00 MiB/s', 'avance de la descarga con megas y velocidad');
check(jobStep('Updating files: 100% (9/9), done.')?.value === 1 && jobStep('Setting up git (1:2.47)')?.value === undefined && jobStep("Cloning into 'x'...") === null, 'fases de git y primera instalación');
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
