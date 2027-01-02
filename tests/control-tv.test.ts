import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, chmodSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  APPS_CONOCIDAS, TECLAS, abrirUrlTvScript, appsTvScript, crearEnvio, estadoConexionTv, lanzarAppTvScript, leerAppsTv, leerInfoTv,
  normalizarDireccion, ordenLibreTvScript, teclasScript, textoTvScript, volumenTvScript, conectarTvScript, instalarApkTvScript,
} from '../src/lib/control-tv';
import { sanearTvs } from '../src/store/tvs';
import { check, done } from './helpers';

const tira = (f: () => unknown) => { try { f(); return false; } catch { return true; } };
const S = '192.168.1.50:5555';

check(normalizarDireccion('192.168.1.50') === S, 'añade el puerto 5555');
check(normalizarDireccion('192.168.1.50:6000') === '192.168.1.50:6000', 'respeta el puerto');
check(normalizarDireccion('hola; rm -rf /') === null && normalizarDireccion('') === null, 'rechaza lo que no es dirección');
check(new Set(TECLAS.map((t) => t.id)).size === TECLAS.length, 'ids de teclas sin repetir');
check(TECLAS.every((t) => /^KEYCODE_[A-Z0-9_]+$/.test(t.code)), 'todos los códigos son KEYCODE_…');

check(teclasScript(S, ['KEYCODE_HOME', 'KEYCODE_BACK']).includes('input keyevent KEYCODE_HOME KEYCODE_BACK'), 'varias teclas en una orden');
check(tira(() => teclasScript(S, ['KEYCODE_HOME; reboot'])), 'tecla con inyección rechazada');
check(tira(() => teclasScript('x; ls', ['KEYCODE_HOME'])), 'serie con inyección rechazada');
check(tira(() => teclasScript(S, [])), 'sin teclas rechazado');
check(tira(() => textoTvScript(S, 'ñandú')), 'texto no ASCII rechazado');
check(textoTvScript(S, 'hola mundo').includes('hola%smundo'), 'el espacio pasa a %s');
check(tira(() => abrirUrlTvScript(S, "https://a.com/'; reboot; '")) && tira(() => abrirUrlTvScript(S, 'javascript:alert(1)')), 'enlaces peligrosos rechazados');
check(tira(() => lanzarAppTvScript(S, 'com.x; reboot')), 'paquete con inyección rechazado');
check(tira(() => volumenTvScript(S, 101)), 'volumen fuera de rango');
check(tira(() => ordenLibreTvScript(S, 'ls\nreboot')), 'orden con salto de línea rechazada');
check(tira(() => instalarApkTvScript(S, '../x.apk')) && !tira(() => instalarApkTvScript(S, '/workspace/a.apk')), 'ruta de apk');
check(tira(() => conectarTvScript('no es ip')), 'conectar valida');
check(APPS_CONOCIDAS.length >= 8, 'apps conocidas');

// Lectura
const i = leerInfoTv('MARCA:Sony\nMODELO:BRAVIA\nANDROID:12\nPANTALLA:  mCurrentFocus=Window{1 u0 com.netflix.ninja/com.netflix.ninja.MainActivity}\nENERGIA:  mWakefulness=Awake');
check(i.marca === 'Sony' && i.enPantalla === 'com.netflix.ninja' && i.encendida === true, 'leerInfoTv');
const apps = leerAppsTv('===TERCEROS\npackage:com.netflix.ninja\npackage:org.xbmc.kodi\n===TV\ncom.netflix.ninja/.Main\ncom.android.tv.settings/.MainSettings\n');
check(apps.length === 3 && apps.find((a) => a.paquete === 'com.netflix.ninja')?.tipo === 'tv', 'leerAppsTv junta sin repetir');
check(estadoConexionTv(`List of devices attached\n${S}\tdevice product:x\n`, S).conectada, 'estado conectada');
check(/Permitir/.test(estadoConexionTv(`${S}\tunauthorized\n`, S).motivo ?? ''), 'estado sin autorizar');
check(sanearTvs([{ id: 'a', nombre: 'Sala', direccion: '192.168.1.5' }, { id: 'b', nombre: 'x', direccion: '192.168.1.5:5555' }, { id: 'c', nombre: 'mal', direccion: '$(x)' }]).length === 1, 'sanearTvs');

// El lote junta pulsaciones rápidas
const corridas: string[] = [];
const e = crearEnvio(S, async (s) => { corridas.push(s); }, 10);
['KEYCODE_DPAD_DOWN', 'KEYCODE_DPAD_DOWN', 'KEYCODE_DPAD_CENTER', 'NO VALIDA; x'].forEach((c) => e.tecla(c));
await e.vaciar();
check(corridas.length === 1 && corridas[0]!.includes('KEYCODE_DPAD_DOWN KEYCODE_DPAD_DOWN KEYCODE_DPAD_CENTER') && !corridas[0]!.includes('NO VALIDA'), 'lote en una sola orden');

// Ejecución real con un adb falso: comprueba lo que de verdad recibe la tele.
const dir = mkdtempSync(join(tmpdir(), 'tv-'));
const log = join(dir, 'log');
writeFileSync(join(dir, 'adb'), `#!/bin/sh\necho "$@" >> "${log}"\ncase "$3" in shell) case "$4" in *LEANBACK*) echo "** No activities found"; exit 0;; esac;; esac\nexit 0\n`);
chmodSync(join(dir, 'adb'), 0o755);
const env = { ...process.env, PATH: `${dir}:${process.env.PATH}` };
execFileSync('sh', ['-c', textoTvScript(S, "a b'c;d")], { env });
execFileSync('sh', ['-c', lanzarAppTvScript(S, 'com.netflix.ninja')], { env });
execFileSync('sh', ['-c', abrirUrlTvScript(S, 'https://youtu.be/abc?t=1&x=2')], { env });
const visto = readFileSync(log, 'utf8');
check(visto.includes('-s 192.168.1.50:5555 shell input text a%sb\\\'c\\;d'), `texto escapado para la tele (${visto.split('\n')[0]})`);
check(visto.includes('LEANBACK_LAUNCHER') && visto.includes('android.intent.category.LAUNCHER 1'), 'cae al lanzador normal si no hay Leanback');
check(visto.includes("am start -a android.intent.action.VIEW -d 'https://youtu.be/abc?t=1&x=2'"), 'enlace entero a la tele');
void appsTvScript;

// P130: buscar en la red, nombre sugerido, reproducir un video
import { PY_ESCANEO, abrirVideoTvScript, escanearRedTvScript, leerEscaneoTv, nombreSugeridoTv } from '../src/lib/control-tv';
import { useTvs } from '../src/store/tvs';
const esc = leerEscaneoTv('TV:192.168.1.50:5555\nTV:192.168.1.77:5555\nTV:basura\nRED:192.168.1.0/24\n');
check(esc.encontradas.length === 2 && esc.red === '192.168.1.0/24' && !esc.sinRed && leerEscaneoTv('SIN_RED').sinRed, 'leerEscaneoTv');
writeFileSync(join(dir, 'esc.py'), PY_ESCANEO);
execFileSync('python3', ['-m', 'py_compile', join(dir, 'esc.py')]);
check(escanearRedTvScript().includes("python3 -"), 'el escaneo es un solo proceso de Python que compila');
check(nombreSugeridoTv({ marca: 'Sony', modelo: 'BRAVIA 4K' }, S) === 'Sony BRAVIA 4K' && nombreSugeridoTv({ marca: 'Xiaomi', modelo: 'Xiaomi TV Box' }, S) === 'Xiaomi TV Box' && nombreSugeridoTv({ marca: '', modelo: '' }, S) === S, 'nombre sugerido');
const v = abrirVideoTvScript(S, 'http://192.168.1.9:8899/abc/v.mp4', 'org.videolan.vlc');
writeFileSync(join(dir, 'log'), '');
execFileSync('sh', ['-c', v], { env });
check(readFileSync(log, 'utf8').includes("-t 'video/*' -p org.videolan.vlc"), 'la tele recibe el video y el reproductor');
check( tira(() => abrirVideoTvScript(S, 'http://x/a b')) && tira(() => abrirVideoTvScript(S, 'http://x.com/v.mp4', 'p; reboot')), 'abrir video por adb y validaciones');

// Registro de teles: nombre, renombrar y la más usada primero
useTvs.setState({ tvs: [], activa: '' });
const a = useTvs.getState().agregar('Sala', '192.168.1.50')!;
const b = useTvs.getState().agregar('', '192.168.1.60')!;
check(a.nombre === 'Sala' && b.nombre === '192.168.1.60:5555' && useTvs.getState().activa === b.id, 'agregar con y sin nombre');
useTvs.getState().renombrar(b.id, '  Cuarto  ');
check(useTvs.getState().tvs.find((t) => t.id === b.id)?.nombre === 'Cuarto', 'renombrar');
check(useTvs.getState().agregar('Sala nueva', '192.168.1.50')?.id === a.id && useTvs.getState().tvs.length === 2 && useTvs.getState().tvs.find((t) => t.id === a.id)?.nombre === 'Sala nueva', 'una IP repetida no duplica y actualiza el nombre');
useTvs.getState().elegir(a.id);
check(useTvs.getState().activa === a.id && (useTvs.getState().tvs.find((t) => t.id === a.id)?.usada ?? 0) > 0, 'elegir marca la usada');
done();
