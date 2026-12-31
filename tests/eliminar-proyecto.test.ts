// P057: eliminar un proyecto del Taller (papelera de 7 días) y en GitHub con copia .zip, nombre exacto, huella o PIN y 10 s.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  DIAS_PAPELERA,
  ESPERA_GITHUB_S,
  archivarRepoScript,
  borrarRepoScript,
  borrarScript,
  carpetaRespaldo,
  diasRestantes,
  eliminable,
  faltaPermisoBorrar,
  infoScript,
  leerInfo,
  leerZip,
  nombreConfirmado,
  repoDeUrl,
  respaldoScript,
  seDeberiaSubir,
  tamano,
  vencidos,
} from '@/lib/papelera-taller';
import { usePapeleraTaller } from '@/store/papelera-taller';
import { check, done } from './helpers';

const DIA = 86_400_000;
const fuente = (r: string) => readFileSync(join(process.cwd(), r), 'utf8');

// Qué se puede eliminar: solo proyectos de /workspace.
check(eliminable('/workspace/repos/Proyecto') && eliminable('/workspace/Otro'), 'proyectos de /workspace sí');
check(!eliminable('/workspace') && !eliminable('/workspace/') && !eliminable('/sdcard/IA/Proyectos/APK IA') && !eliminable('/'), 'ni /workspace entero ni carpetas del teléfono');
check(!eliminable('/workspace/repos/../..') && !eliminable('/workspace/./x') && !eliminable('/workspace/a\nrm'), 'sin «..», «.» ni saltos de línea');
check(borrarScript('/sdcard/IA').includes('exit 1') && !borrarScript('/sdcard/IA').includes('rm '), 'la orden de borrar se niega fuera de /workspace');
check(borrarScript("/workspace/repos/it's").includes(`rm -rf -- '/workspace/repos/it'\\''s'`), 'la ruta va entre comillas');

// Papelera: 7 días.
const e = { path: '/workspace/repos/P', name: 'P', at: 1_000 * DIA };
check(DIAS_PAPELERA === 7 && diasRestantes(e, e.at) === 7 && diasRestantes(e, e.at + 6.5 * DIA) === 1 && diasRestantes(e, e.at + 8 * DIA) === 0, 'días que le quedan');
check(vencidos([e], e.at + 7 * DIA - 1).length === 0 && vencidos([e], e.at + 7 * DIA).length === 1, 'se borra al cumplir 7 días');
const pap = usePapeleraTaller.getState();
pap.enviar('/workspace/repos/A', 'A', 5);
pap.enviar('/sdcard/IA/Proyectos/APK IA', 'APK IA', 5);
pap.enviar('/workspace/repos/A', 'A', 9);
check(usePapeleraTaller.getState().lista.length === 1 && usePapeleraTaller.getState().lista[0]!.at === 9, 'la papelera no acepta carpetas del teléfono ni repite');
pap.recuperar('/workspace/repos/A');
check(usePapeleraTaller.getState().lista.length === 0, 'recuperar lo saca de la papelera');

// Lo que hay en el proyecto (con bash y git reales).
const dir = mkdtempSync(join(tmpdir(), 'p057-'));
const proyecto = join(dir, 'proyecto');
mkdirSync(proyecto);
const git = (...a: string[]) => spawnSync('git', ['-C', proyecto, ...a], { encoding: 'utf8' });
if (spawnSync('git', ['--version']).status === 0) {
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'a@ejemplo.invalid');
  git('config', 'user.name', 'Ejemplo');
  writeFileSync(join(proyecto, 'a.txt'), 'hola');
  git('add', '-A');
  git('commit', '-qm', 'uno');
  writeFileSync(join(proyecto, 'b.txt'), 'nuevo');
  git('remote', 'add', 'origin', 'https://github.com/Ejemplo/Proyecto-de-ejemplo.git');
  const r = spawnSync('bash', ['-c', infoScript(proyecto).replace("git config --global --replace-all safe.directory '*' >/dev/null 2>&1; ", '')], { encoding: 'utf8' });
  const info = leerInfo(r.stdout);
  check(!!info && info.archivos === 2 && info.cambios === 1 && info.sinSubir === null && info.repo === 'Ejemplo/Proyecto-de-ejemplo', `lee archivos, cambios y repositorio (${JSON.stringify(info)})`);
  check(!!info && seDeberiaSubir(info), 'con cambios sin commit, avisa de subir primero');
  const borrar = spawnSync('bash', ['-c', borrarScript(proyecto)], { encoding: 'utf8' });
  check(borrar.status !== 0 && existsSync(proyecto), 'fuera de /workspace, la orden real no borra nada');
}
check(leerInfo('basura') === null, 'sin datos, null');
check(!seDeberiaSubir({ archivos: 3, kb: 1, cambios: 0, sinSubir: 0, repo: 'a/b' }), 'todo subido: sin aviso');
check(seDeberiaSubir({ archivos: 3, kb: 1, cambios: 0, sinSubir: null, repo: null }), 'nunca subido: aviso');
check(repoDeUrl('git@github.com:Due/no.git') === 'Due/no' && repoDeUrl('https://gitlab.com/a/b') === null, 'dueño/nombre de https o ssh, solo GitHub');
check(tamano(740) === '740 KB' && tamano(5 * 1024) === '5,0 MB' && tamano(86 * 1024) === '86 MB' && tamano(1.2 * 1024 * 1024) === '1,2 GB', 'tamaños legibles');

// GitHub: restricciones.
check(nombreConfirmado(' Due/Repo ', 'Due/Repo') && !nombreConfirmado('due/repo', 'Due/Repo') && !nombreConfirmado('Repo', 'Due/Repo'), 'hay que escribir dueño/nombre exacto');
check(ESPERA_GITHUB_S === 10, 'espera de 10 s');
const zip = respaldoScript('Due/Repo', carpetaRespaldo(true), new Date('2026-01-02T03:04:00Z'));
check(zip.includes('git clone --mirror') && zip.includes("'https://github.com/Due/Repo.git'") && zip.includes('zip -qr') && zip.includes('Due__Repo-202601020304.zip'), 'copia: clon espejo comprimido en .zip con fecha');
check(carpetaRespaldo(true).startsWith('/sdcard/Documents/PyroHorns') && carpetaRespaldo(false).startsWith('/workspace/'), 'la copia va al teléfono si la app lo ve');
check(leerZip('...\nZIP=/x/y.zip\n') === '/x/y.zip' && leerZip('error') === null, 'lee dónde quedó la copia');
check(borrarRepoScript('Due/Repo').includes("gh repo delete 'Due/Repo' --yes") && borrarRepoScript('Due/Repo; rm -rf /').includes('exit 1'), 'borrar en GitHub, solo con un nombre válido');
check(archivarRepoScript('Due/Repo').includes("gh repo archive 'Due/Repo' --yes"), 'archivar');
check(faltaPermisoBorrar('HTTP 403: Must have admin rights to Repository. This API operation needs the "delete_repo" scope'), 'detecta que falta el permiso delete_repo');

// La pantalla sigue el orden decidido y el Taller lo usa.
const ui = fuente('src/app/taller-eliminar.tsx');
check(ui.includes('const listo = pasoNombre && huella && espera === 0') && ui.includes('const pasoNombre = !!zip &&'), 'GitHub: copia → nombre → huella → 10 s, sin saltos');
check(ui.includes('authenticate(') && ui.includes('hasDeviceSecurity()'), 'pide huella o PIN del teléfono');
check(ui.indexOf('aLaPapelera();\n      Alert.alert(\'Eliminado en GitHub\'') > 0, 'tras borrar en GitHub, la carpeta va a la papelera');
check(ui.includes("useAgent.getState().reset(path)"), 'el chat vivo se guarda antes (vuelve si se recupera)');
const taller = fuente('src/app/taller.tsx');
check(taller.includes('🗑 Eliminar del teléfono…') && taller.includes('⚠ Eliminar también en GitHub…') && taller.includes('eliminable(p.path)'), 'el menú del proyecto trae las dos opciones');
check(taller.includes('!papelera.some((e) => e.path === p.path)') && taller.includes('🗑 Papelera ('), 'lo de la papelera se oculta y tiene su sección');
check(taller.includes('convs.remove(c.id)') && !taller.includes('lifetime') , 'al borrar de verdad se van sus conversaciones; el consumo no se toca');

done();
