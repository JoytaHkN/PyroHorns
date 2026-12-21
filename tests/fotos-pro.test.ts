import { readFileSync } from 'node:fs';
import { EXT_COMMIT, FOTO_TOOLS, fotoLine, installScript, IOPAINT_VERSION, q, runScript, toolUrl, WMR_COMMIT } from '@/lib/fotos-pro';
import { check, done } from './helpers';

const o = { base: '/root/fp', entrada: "/sdcard/in's", salida: '/sdcard/out' };
check(FOTO_TOOLS.length === 3 && FOTO_TOOLS.filter((t) => !t.serves).length === 1, 'tres herramientas, solo «marcas» procesa carpeta');
check(q("a'b") === `'a'\\''b'`, 'comillas de sh');
check(installScript('todo', o).includes(`iopaint==${IOPAINT_VERSION}`), 'IOPaint con versión fijada');
check(installScript('marcas', o).includes(WMR_COMMIT) && installScript('orientacion', o).includes(EXT_COMMIT), 'commits fijados');
check(runScript('marcas', o).includes(`'/sdcard/in'\\''s'`) && runScript('marcas', { ...o, maxBbox: 500 }).includes('--max-bbox-percent=100'), 'rutas con comillas y límite acotado');
check(runScript('todo', o).includes('--host 127.0.0.1') && runScript('orientacion', o).includes('-H 127.0.0.1'), 'servidores solo en local');
check(runScript('todo', o).includes('nvidia-smi') && runScript('todo', o).includes('whl/cpu'), 'GPU o CPU según el equipo');
check(fotoLine('@@listo http://127.0.0.1:8081/')?.kind === 'ready' && fotoLine('hola') === null && toolUrl('orientacion').endsWith(':3081/'), 'marcas de salida');
const pc = readFileSync('kubuntu/fotos-pro.sh', 'utf8');
check(pc.includes(WMR_COMMIT) && pc.includes(EXT_COMMIT) && pc.includes(`IOPAINT_VERSION=${IOPAINT_VERSION}`), 'el script del PC usa las mismas versiones');
done();
