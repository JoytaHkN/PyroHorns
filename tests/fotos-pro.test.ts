import { readFileSync } from 'node:fs';
import {
  appIn,
  appOut,
  ENDEREZAR_SCRIPT,
  errorLines,
  ESRGAN_FAST_SHA256,
  ESRGAN_SCRIPT,
  ESRGAN_SHA256,
  EXT_COMMIT,
  FOTO_TOOLS,
  fotoEnd,
  fotoLine,
  installScript,
  IOPAINT_LAMA,
  IOPAINT_VERSION,
  iopaintName,
  isPhoto,
  photoName,
  PICK_TOOLS,
  progressText,
  q,
  runScript,
  TORCH_SPEC,
  toolUrl,
  WMR_COMMIT,
} from '@/lib/fotos-pro';
import { DOWNLOAD_HOOK, downloadName, isImageMime, parseDownload } from '@/lib/local-preview';
import { GFPGAN_SHA256, MEJORAR_SCRIPT, SCUNET_SHA256, pasosArg } from '@/lib/mejorar-fotos';
import { check, done } from './helpers';

const o = { base: '/root/fp', entrada: "/sdcard/in's", salida: '/sdcard/out' };
check(FOTO_TOOLS.length === 5 && FOTO_TOOLS.filter((t) => !t.serves).map((t) => t.key).join() === 'marcas,ampliar,mejorar', 'cinco herramientas; «marcas», «ampliar» y «mejorar» procesan carpeta');
check(q("a'b") === `'a'\\''b'`, 'comillas de sh');
check(installScript('todo', o).includes(`iopaint==${IOPAINT_VERSION}`), 'IOPaint con versión fijada');
check(installScript('marcas', o).includes(WMR_COMMIT) && installScript('orientacion', o).includes(EXT_COMMIT), 'commits fijados');
check(runScript('marcas', o).includes(`'/sdcard/in'\\''s'`) && runScript('marcas', { ...o, maxBbox: 500 }).includes('--max-bbox-percent=100'), 'rutas con comillas y límite acotado');
check(runScript('todo', o).includes('--host 127.0.0.1') && runScript('orientacion', o).includes('-H 127.0.0.1'), 'servidores solo en local');
check(runScript('todo', o).includes('nvidia-smi') && runScript('todo', o).includes('whl/cpu'), 'GPU o CPU según el equipo');
check(fotoLine('@@listo http://127.0.0.1:8081/')?.kind === 'ready' && fotoLine('hola') === null && toolUrl('orientacion').endsWith(':3081/'), 'marcas de salida');
const pc = readFileSync('kubuntu/fotos-pro.sh', 'utf8');
check(pc.includes(WMR_COMMIT) && pc.includes(EXT_COMMIT) && pc.includes(`IOPAINT_VERSION=${IOPAINT_VERSION}`), 'el script del PC usa las mismas versiones');
check(pc.includes(ESRGAN_SHA256) && pc.includes(ESRGAN_SCRIPT), 'el script del PC amplía con el mismo programa y pesos');
check(!installScript('ampliar', o).includes("BASE='"), 'la carpeta de trabajo deja pasar $HOME');
check(installScript('ampliar', { ...o, base: '$HOME/fp' }).includes('BASE="$HOME/fp"'), 'BASE entre comillas dobles');
check(installScript('marcas', o).includes('clonar ') && installScript('marcas', o).includes('git clone -q') && installScript('orientacion', o).includes('clonar '), 'clonado con reintentos');
check(installScript('todo', o).includes('import iopaint.api') && installScript('todo', o).includes('pydantic<2.11'), 'IOPaint con prueba de humo y dependencias acotadas');
check(pc.includes('import iopaint.api') && pc.includes('clonar '), 'el script del PC hace lo mismo');
check(errorLines('Traceback\n  File "x"\nValueError: mal\n', ['@@equipo cpu', 'Using device: cpu']).endsWith('ValueError: mal'), 'el error viene de stderr');
check(errorLines('', ['@@equipo cpu', 'Using device: cpu']) === 'Using device: cpu', 'sin stderr, la salida útil');
check(pasosArg(undefined) === 'luz,ruido,nitidez,caras' && pasosArg(['caras', 'luz', 'x; rm -rf /']) === 'luz,caras' && pasosArg([]) === '', 'pasos: solo los conocidos y en orden');
const mi = installScript('mejorar', o);
check(mi.includes(SCUNET_SHA256) && mi.includes(GFPGAN_SHA256) && mi.includes(ESRGAN_SHA256) && mi.includes('sha256sum -c'), 'mejorar verifica los tres pesos');
check(mi.includes('facexlib==') && mi.includes('@@aviso') && mi.includes('mejorar.py'), 'las caras son opcionales y avisan');
const mr = runScript('mejorar', { ...o, pasos: ['luz', 'ruido'] });
check(mr.includes("'/sdcard/in'\\''s'") && mr.trimEnd().endsWith('luz,ruido'), 'mejorar corre con rutas entrecomilladas y los pasos elegidos');
check(runScript('mejorar', { ...o, pasos: [] }).trimEnd().endsWith("''"), 'sin pasos, argumento vacío');
check(pc.includes(MEJORAR_SCRIPT) && pc.includes(SCUNET_SHA256) && pc.includes(GFPGAN_SHA256), 'el script del PC mejora con el mismo programa y pesos');
check(fotoLine('@@aviso sin caras')?.kind === 'warning', 'avisos del script');

// Revisión 2026-12-26 (probado en un Debian trixie-slim como el de la app, bajo PRoot).
const all = (['todo', 'marcas', 'ampliar', 'mejorar'] as const).map((t) => runScript(t, o));
check(all.every((x) => !x.includes('uv" pip install') && x.includes('-m pip install')), 'los paquetes los instala pip (uv deja enlaces rotos bajo PRoot)');
check(all.every((x) => x.includes(`TORCH="${TORCH_SPEC} --index-url`)) && TORCH_SPEC.includes('<2.16') && !TORCH_SPEC.includes('*'), 'torch de CPU sin GPU, antes de 2.16 (LaMa usa torch.jit.load) y sin comodines');
check(all.every((x) => x.includes('sincuda ')), 'los entornos con torch de CUDA se rehacen sin GPU');
check(runScript('todo', o).includes('singui iopaint') && runScript('mejorar', o).includes('singui mejorar-env'), 'OpenCV sin pantalla (sin libGL ni libxcb en Debian)');
check(runScript('ampliar', o).includes(ESRGAN_FAST_SHA256) && runScript('ampliar', o).includes('"$BASE/modelos/$ESRGAN_PESO"'), 'sin GPU, Real-ESRGAN compacto y verificado');
check(runScript('mejorar', o).includes('"$BASE/modelos/$ESRGAN_PESO"') && !runScript('mejorar', o).includes('modelos/RealESRGAN_x4plus.pth"'), 'mejorar usa el Real-ESRGAN según el equipo');
const marcas = runScript('marcas', o);
check(marcas.includes('--detection-prompt=watermark') && runScript('marcas', { ...o, detect: 'text' }).includes('--detection-prompt=text') && runScript('marcas', { ...o, detect: 'x; rm' as never }).includes('--detection-prompt=watermark'), 'qué buscar: solo valores conocidos');
check(marcas.indexOf('enderezar.py') > 0 && marcas.indexOf('enderezar.py') < marcas.indexOf('remwm.py') && marcas.includes('remwm.py "$BASE/marcas-entrada"'), 'marcas endereza las fotos (EXIF) antes de procesarlas');
check(ESRGAN_SCRIPT.includes('exif_transpose') && MEJORAR_SCRIPT.includes('exif_transpose') && ENDEREZAR_SCRIPT.includes('0x0112'), 'todas las herramientas respetan la rotación de la cámara');
check(ESRGAN_SCRIPT.includes('MAX_IN, MAX_OUT') && MEJORAR_SCRIPT.includes('MAX_CPU'), 'sin GPU hay tamaño máximo de trabajo');
const amp = runScript('ampliar', o);
check(amp.indexOf('cat > "$BASE/ampliar/ampliar.py"') > amp.indexOf('touch "$BASE/ampliar/.listo"; fi'), 'el programa se reescribe en cada ejecución (fuera del bloque de instalación)');
check(pc.includes(ENDEREZAR_SCRIPT) && pc.includes(ESRGAN_FAST_SHA256) && pc.includes(`TORCH_SPEC="${TORCH_SPEC}"`), 'el PC endereza y usa el mismo torch y Real-ESRGAN');

const pr = fotoLine('@@progreso 2 3 ruido 40');
check(pr?.kind === 'progress' && pr.photo === 2 && pr.of === 3 && pr.pct === 40 && progressText(pr) === 'Foto 2 de 3 · quitando ruido 40 %', 'avance por foto y etapa');
const wm = fotoLine('input_path:/a.jpg, output_path:/b.jpg, overall_progress:55%');
check(wm?.kind === 'progress' && wm.pct === 55 && progressText(wm) === '55 %', 'avance de WatermarkRemover-AI');
check(appIn('marcas') === '/workspace/fotos-pro/marcas/entrada' && appOut('todo') === '/workspace/fotos-pro/todo/salida' && PICK_TOOLS.join() === 'marcas,ampliar,mejorar', 'carpetas propias de la app (sin «Todo el almacenamiento»)');
check(photoName('file:///c/IMG.JPEG', 5, 0) === 'foto-5-1.jpeg' && photoName('content://x/123', 5, 1) === 'foto-5-2.jpg' && isPhoto('a.webp') && !isPhoto('a.txt'), 'nombres de las copias');

// Descargas de las páginas locales (Image Extender).
let hookOk = true;
try {
  new Function(DOWNLOAD_HOOK);
} catch {
  hookOk = false;
}
check(hookOk, 'el gancho es JavaScript válido');
check(DOWNLOAD_HOOK.includes('createObjectURL') && DOWNLOAD_HOOK.includes('ReactNativeWebView.postMessage') && DOWNLOAD_HOOK.trimEnd().endsWith('true;'), 'el gancho de descargas');
const dl = parseDownload(JSON.stringify({ t: 'descarga', name: 'foto_extended.png', data: 'data:image/png;base64,iVBORw0K' }));
check(!!dl && !('error' in dl) && dl.mime === 'image/png' && dl.base64 === 'iVBORw0K' && dl.name === 'foto_extended.png', 'lee una descarga');
check(parseDownload('no json') === null && parseDownload(JSON.stringify({ t: 'descarga', data: 'data:text/plain,hola' })) === null && parseDownload('{"t":"otro"}') === null, 'ignora lo que no es una descarga en base64');
const de = parseDownload(JSON.stringify({ t: 'descarga-error', error: 'revocado' }));
check(!!de && 'error' in de && de.error === 'revocado', 'error de descarga');
check(downloadName('../Mi foto ñ.png', 'image/png', 7) === '7-Mi_foto_n.png' && downloadName('', 'image/jpeg', 7) === '7-descarga.jpg' && downloadName('x', 'application/json', 7) === '7-x', 'nombre seguro y único');
check(isImageMime('image/png') && !isImageMime('application/json'), 'solo las imágenes van a la galería');
// IOPaint baja LaMa al instalar (antes de «listo»): `iopaint start` lo bajaba antes de escuchar y la espera de la página se agotaba.
const todoRun = runScript('todo', o);
check(IOPAINT_LAMA === '$BASE/modelos/torch/hub/checkpoints/big-lama.pt', 'LaMa donde lo deja `iopaint download --model-dir` (medido en el teléfono)');
check(todoRun.includes(`[ -f "${IOPAINT_LAMA}" ] ||`) && todoRun.indexOf('download --model lama --model-dir "$BASE/modelos"') > 0 && todoRun.indexOf('download --model lama') < todoRun.indexOf('@@listo'), 'LaMa se baja antes de abrir la página');
check(installScript('todo', o).indexOf('download --model lama') < installScript('todo', o).indexOf('@@instalado'), '«Instalar todo» también baja LaMa');
check(fotoLine('@@instalando el modelo LaMa (≈ 200 MB)')?.kind === 'installing', 'la descarga de LaMa se ve como instalación');
check(pc.includes('big-lama.pt') && pc.indexOf('download --model lama') < pc.indexOf('SOLO_INSTALAR" = 1'), 'el script del PC también baja LaMa al instalar');
// Lo guardado desde IOPaint: nombre único y sin espacios ni tildes (en `file://` irían codificados y la galería no lo encontraría).
check(iopaintName('Mi foto ñ 1.JPG', 5) === 'iopaint-5-Mi_foto_n_1.JPG' && iopaintName('..', 5) === 'iopaint-5-foto.png' && iopaintName('a.png', 6) !== iopaintName('a.png', 5), 'nombre seguro para lo guardado en IOPaint');
// Final de un trabajo: pantalla y aviso «terminó» (sin nombres de fotos).
const fail = fotoEnd({ exit: 1, why: 'Traceback…\nMemoryError', serves: false, salida: '/x', fotos: null });
check(fail.error === 'Traceback…\nMemoryError\n(código 1)' && fail.info.failed === true && !fail.info.text?.includes('Memory') && fail.status === '', 'un error se muestra y el aviso dice que falló (sin el detalle)');
check(fotoEnd({ exit: 2, why: '', serves: true, salida: '/x', fotos: null }).error === 'Sin detalle.\n(código 2)', 'error sin detalle');
check(fotoEnd({ exit: 130, why: '', serves: false, salida: '/x', fotos: 3 }).info.skip === true && fotoEnd({ why: '', serves: true, salida: '/x', fotos: null }).info.skip === true, 'detenido o página cerrada: sin aviso');
check(fotoEnd({ exit: 0, why: '', serves: false, salida: '/sdcard/out', fotos: null }).status === 'Listo. Revisa /sdcard/out', 'carpeta del teléfono: dónde quedaron');
const none = fotoEnd({ why: '', serves: false, salida: '/x', fotos: 0 });
check(none.status.startsWith('Terminó sin fotos nuevas') && !none.info.failed, 'sin fotos nuevas');
const two = fotoEnd({ why: '', serves: false, salida: '/x', fotos: 2 });
const one = fotoEnd({ why: '', serves: false, salida: '/x', fotos: 1 });
check(two.status.startsWith('Listo: 2 fotos.') && two.info.text === '2 fotos listas.' && one.info.text === '1 foto lista.', 'cuántas fotos quedaron');
done();
