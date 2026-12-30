// Verificación por ADB (etapa 1): el script se corre de verdad contra un «adb» falso que guarda los ajustes en una carpeta temporal.
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { check, done } from './helpers';

const dir = mkdtempSync(join(tmpdir(), 'adb-falso-'));
const fake = join(dir, 'adb');
// El «equipo»: SDK, ajustes y una opción para que rechace los cambios (como algunas marcas).
writeFileSync(fake, `#!/bin/sh
D="${dir}"
[ "$1" = "-s" ] && shift 2
case "$1" in
  devices) printf 'List of devices attached\\n'; [ -f "$D/sin-equipo" ] || printf '%s\\tdevice\\n' "\${SERIE_FALSA:-ABC123}"; [ -f "$D/dos" ] && printf 'XYZ789\\tdevice\\n'; exit 0 ;;
  install) echo "Success"; echo "$@" >> "$D/instalado"; exit 0 ;;
esac
shift  # shell
case "$1" in
  getprop) case "$2" in ro.build.version.sdk) cat "$D/sdk" ;; ro.product.model) echo "MatePad 11.5S" ;; ro.product.brand) echo HUAWEI ;; ro.build.version.release) echo 12 ;; ro.product.cpu.abi) echo arm64-v8a ;; *) echo ;; esac ;;
  settings) if [ "$2" = put ]; then [ -f "$D/rechaza" ] || echo "$5" > "$D/s_$4"; else cat "$D/s_$4" 2>/dev/null || echo null; fi ;;
  device_config) if [ "$2" = put ]; then [ -f "$D/rechaza" ] || echo "$5" > "$D/d_$4"; elif [ "$2" = get ]; then cat "$D/d_$4" 2>/dev/null || echo null; else echo "$@" >> "$D/dc"; fi ;;
  dumpsys) case "$2" in battery) echo "  level: 77" ;; package) echo "    versionName=0.1.0" ;; activity) printf 'reason=9 (SIGNAL 9)\\nreason=9 (SIGNAL 9)\\n' ;; *) echo ;; esac ;;
  df) printf 'Filesystem Size Used Avail\\n/data 100G 1G 99G 1%% /data\\n' ;;
  pm|appops) echo ok >> "$D/permisos" ;;
esac
exit 0
`);
chmodSync(fake, 0o755);
writeFileSync(join(dir, 'sdk'), '31\n');
const apk = join(dir, 'app.apk');
writeFileSync(apk, 'x');

const run = (args: string[], env: Record<string, string> = {}) => {
  const r = spawnSync('sh', ['scripts/verificar-adb.sh', ...args], { env: { ...process.env, ADB: fake, ...env }, encoding: 'utf8', stdin: 'ignore' } as never);
  return { code: r.status ?? -1, out: `${r.stdout}${r.stderr}` };
};

// ficha: no cambia nada y dice el equipo.
let r = run(['ficha']);
check(r.code === 0 && r.out.includes('HUAWEI MatePad 11.5S') && r.out.includes('SDK 31') && r.out.includes('max_phantom_processes = null'), 'ficha: equipo y estado del límite');
check(!existsSync(join(dir, 's_settings_enable_monitor_phantom_procs')), 'ficha no cambia ajustes');

// Sin terminal y sin --si: explica y no cambia nada.
r = run(['limite']);
check(r.code === 0 && r.out.includes('Por qué') && r.out.includes('No se cambió nada') && !existsSync(join(dir, 'd_max_phantom_processes')), 'sin permiso explícito no cambia nada y explica por qué');
r = run(['limite', '--no']);
check(r.out.includes('No se cambió nada') && !existsSync(join(dir, 'd_max_phantom_processes')), '--no nunca cambia');

// --si: aplica y lee de vuelta.
r = run(['limite', '--si']);
check(r.code === 0 && r.out.includes('✓ settings_enable_monitor_phantom_procs = false') && r.out.includes('✓ max_phantom_processes = 2147483647'), 'aplica y comprueba leyendo de vuelta');
r = run(['limite', '--restaurar']);
check(r.out.includes('restaurado') && readFileSync(join(dir, 'd_max_phantom_processes'), 'utf8').trim() === '32' && readFileSync(join(dir, 's_settings_enable_monitor_phantom_procs'), 'utf8').trim() === 'true', 'restaurar vuelve a 32 y activa el monitor');

// Un equipo que rechaza los cambios: no se da por bueno.
writeFileSync(join(dir, 'rechaza'), '');
writeFileSync(join(dir, 'd_max_phantom_processes'), '32\n');
r = run(['limite', '--si']);
check(r.code === 1 && r.out.includes('✗') && r.out.includes('no aceptó'), 'si el equipo lo rechaza, falla y lo dice');
writeFileSync(join(dir, 'rechaza'), '');
spawnSync('rm', ['-f', join(dir, 'rechaza')]);

// Android 11: no hay límite.
writeFileSync(join(dir, 'sdk'), '30\n');
r = run(['limite', '--si']);
check(r.code === 0 && r.out.includes('no tiene este límite'), 'Android 11 no necesita el cambio');
writeFileSync(join(dir, 'sdk'), '31\n');

// preparar con un APK dado: instala, da permisos y aplica con --si.
r = run(['preparar', '--apk', apk, '--si'], { PYROHORNS_ADB_OUT: join(dir, 'informe') });
check(r.code === 0 && existsSync(join(dir, 'instalado')) && existsSync(join(dir, 'permisos')) && existsSync(join(dir, 'informe', 'ficha.txt')) && existsSync(join(dir, 'informe', 'ficha-despues.txt')), 'preparar: instala, permisos e informe antes y después');
check(readFileSync(join(dir, 'd_max_phantom_processes'), 'utf8').trim() === '2147483647', 'preparar quita el límite');

// cierres cuenta las señales 9.
r = run(['cierres']);
check(r.out.includes('Cierres con SIGKILL (señal 9): 2'), 'cierres cuenta los SIGKILL');

// Sin equipo y con dos equipos.
writeFileSync(join(dir, 'sin-equipo'), '');
r = run(['ficha']);
check(r.code === 1 && r.out.includes('Depuración USB') && r.out.includes('Transferir archivos'), 'sin equipo: explica cómo conectar por USB');
spawnSync('rm', ['-f', join(dir, 'sin-equipo')]);
writeFileSync(join(dir, 'dos'), '');
r = run(['ficha']);
check(r.code === 2 && r.out.includes('--serie'), 'con dos equipos pide elegir');
r = run(['ficha', '--serie', 'XYZ789']);
check(r.code === 0, '--serie elige el equipo');

// Equipo que no es Android (sin SDK).
spawnSync('rm', ['-f', join(dir, 'dos')]);
writeFileSync(join(dir, 'sdk'), '\n');
r = run(['ficha']);
check(r.code === 1 && r.out.includes('HarmonyOS NEXT'), 'un equipo sin Android se detecta');

done();
