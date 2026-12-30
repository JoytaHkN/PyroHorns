// P036: el mejor GGUF de cada área según la RAM del equipo, lo que usa cada modo por defecto y el catálogo por pestañas.
import { readFileSync } from 'node:fs';
import { modelForMode, MODES } from '@/data/agents';
import { LOCAL_MODELS } from '@/data/models';
import { IMAGE_PROFILES, chosenProfile } from '@/lib/imagegen';
import { AREAS, areaDe, areaPorId, cabe, fijarEquipo, mejorDisponible, ordenarPorEquipo, recomendado } from '@/lib/mejores-modelos';
import { isImageModel } from '@/lib/vision';
import { activeModelId, modeModelId } from '@/store/settings';
import { check, done } from './helpers';

const ids = new Set(LOCAL_MODELS.map((m) => m.id));
const m = (id: string) => LOCAL_MODELS.find((x) => x.id === id)!;
const todos = () => true;

// --- las listas solo nombran modelos que existen ---
for (const a of AREAS) for (const id of a.candidatos) check(ids.has(id), `área ${a.id}: «${id}» existe en el catálogo`);
for (const mode of MODES) check(ids.has(mode.modelId) && AREAS.some((a) => a.id === mode.area), `modo ${mode.id}: modelo y área válidos`);

// --- sin datos del equipo, todo igual que antes ---
fijarEquipo({ ramGiB: null, instalado: todos });
for (const mode of MODES) check(modelForMode(mode.id).id === mode.modelId, `sin medir: el modo ${mode.id} usa su preferido`);
check(recomendado(areaPorId('ver')) === 'qwen3-vl-4b-q6', 'sin medir: en ver imágenes se recomienda el primero');

// --- teléfono grande: lo mejor de cada área ---
fijarEquipo({ ramGiB: 16, instalado: todos });
check(modelForMode('red').id === 'cybersecqwen-4b', '16 GB: Red Cyber usa CyberSecQwen 4B');
check(modelForMode('code').id === 'qwen3-1.7b-libre', '16 GB: Programación sigue con el elegido por el usuario');
check(recomendado(areaPorId('ver'), 16) === 'qwen3-vl-4b-q6', '16 GB: para ver imágenes, Qwen3-VL Q6');
check(recomendado(areaPorId('dibujar'), 16) === 'dreamshaper8-lcm', '16 GB: para dibujar, DreamShaper');

// --- teléfono chico: lo mejor que cabe ---
fijarEquipo({ ramGiB: 4, instalado: todos });
check(modelForMode('red').id === 'qwen3-1.7b', '4 GB: Red Cyber baja a Qwen3 1.7B (el de 4B no cabe)');
check(modelForMode('general').id === 'lfm3-1.7b', '4 GB: General sigue con LFM3');
const ver4 = recomendado(areaPorId('ver'), 4)!;
check(ver4.startsWith('minicpm-v-1b'), `4 GB: para ver imágenes, uno ligero (salió ${ver4})`);
check(m(ver4).bytes <= Math.min(...areaPorId('ver').candidatos.map((id) => m(id).bytes)), '4 GB: si ninguno cabe cómodo, se recomienda el más liviano');
check(cabe(m(recomendado(areaPorId('ver'), 8)!), areaPorId('ver'), 8), '8 GB: el recomendado para ver cabe cómodo');
check(!cabe(m('qwen3-vl-4b-q6'), areaPorId('ver'), 4), '4 GB: Qwen3-VL Q6 no cabe cómodo');
check(recomendado(areaPorId('ver'), 8) === 'qwen3-vl-4b-q4' || recomendado(areaPorId('ver'), 8)!.startsWith('minicpm'), '8 GB: Q6 no, algo más liviano');

// --- solo lo descargado se usa ---
fijarEquipo({ ramGiB: 16, instalado: (id) => id === 'qwen3-1.7b' || id === 'lfm3-1.7b' });
check(modelForMode('red').id === 'qwen3-1.7b', 'sin CyberSecQwen descargado: Red Cyber usa el que hay');
check(modelForMode('code').id === 'qwen3-1.7b', 'sin la versión libre: Programación usa Qwen3 1.7B normal');
fijarEquipo({ ramGiB: 16, instalado: () => false });
check(modelForMode('red').id === 'cybersecqwen-4b', 'nada descargado: se devuelve el recomendado (el chat avisa que falta)');
fijarEquipo({ ramGiB: 3, instalado: (id) => id === 'cybersecqwen-4b' });
check(mejorDisponible(areaPorId('ciber')) === 'cybersecqwen-4b', 'si solo hay uno que no cabe bien, se usa igual (mejor que nada)');

// --- ordenar y crear imágenes ---
const ver = ordenarPorEquipo(areaPorId('ver'), LOCAL_MODELS.filter((x) => isImageModel(x)), 4);
check(ver[0]!.id.startsWith('minicpm'), '4 GB: al mirar fotos en automático se prueba primero el más liviano');
check(!isImageModel(m('realistic-vision6')), 'Realistic Vision crea imágenes, no las mira');
const ver8 = ordenarPorEquipo(areaPorId('ver'), LOCAL_MODELS.filter((x) => isImageModel(x)), 8);
check(cabe(ver8[0]!, areaPorId('ver'), 8), '8 GB: primero uno que cabe cómodo');
const copia = [...LOCAL_MODELS];
ordenarPorEquipo(areaPorId('ver'), LOCAL_MODELS, 4);
check(copia.every((x, i) => LOCAL_MODELS[i] === x), 'ordenar no cambia la lista original');
fijarEquipo({ ramGiB: 2.5, instalado: todos });
check(chosenProfile(IMAGE_PROFILES, null)?.modelId === 'sdxs-512', '2,5 GB: para dibujar en automático, SDXS (el más liviano que cabe)');
check(chosenProfile(IMAGE_PROFILES, 'anime')?.id === 'anime', 'el perfil elegido a mano sigue mandando');
fijarEquipo({ ramGiB: 16, instalado: todos });
check(chosenProfile(IMAGE_PROFILES, null)?.id === 'dreamshaper-lcm', '16 GB: DreamShaper en automático');

// --- pestañas del catálogo ---
check(areaDe(m('lfm3-1.7b'), isImageModel) === 'conversar', 'pestaña: LFM3 en Conversar');
check(areaDe(m('qwen3-1.7b'), isImageModel) === 'programar', 'pestaña: Qwen3 en Programación');
check(areaDe(m('cybersecqwen-4b'), isImageModel) === 'ciber', 'pestaña: CyberSecQwen en Ciberseguridad');
check(areaDe(m('minicpm-v-1b'), isImageModel) === 'ver', 'pestaña: MiniCPM-V en Ver imágenes');
check(areaDe(m('dreamshaper8-lcm'), isImageModel) === 'dibujar', 'pestaña: DreamShaper en Crear imágenes');
check(areaDe(m('granite-embed'), isImageModel) === 'complementos', 'pestaña: Granite en Complementos');
check(areaDe(m('phi-3.5-mini'), isImageModel) === 'conversar', 'pestaña: el resto de texto va a Conversar');
check(LOCAL_MODELS.filter((x) => !x.cloud && !x.localAgent).every((x) => areaDe(x, isImageModel) !== null), 'pestaña: todo GGUF tiene su pestaña');

// --- la pantalla ---
const pantalla = readFileSync('src/app/models.tsx', 'utf8');
check(/AREAS\.map/.test(pantalla) && /accessibilityRole="tab"/.test(pantalla), 'pantalla: pestañas por área con su número');
check(/⭐ Mejor para ti/.test(pantalla) && /holgura\(/.test(pantalla), 'pantalla: tarjetas con la estrella y cuánto cabe');
check(/uiFontScale > 1\.15 \? 1 : 2/.test(pantalla), 'pantalla: dos columnas; una con letra grande');
check(/medirEquipo\(\)/.test(readFileSync('src/lib/user-models.ts', 'utf8')), 'el equipo se mide al revisar las carpetas de modelos');

// --- un modelo por especialidad (P036 C) ---
fijarEquipo({ ramGiB: null, instalado: todos });
const nube = 'nvidia:nvidia/nemotron-3-ultra-550b-a55b';
check(modeModelId({ mode: 'plan', modeloPorModo: { plan: nube } }) === nube, 'especialidad: Planificación usa el modelo elegido');
check(modeModelId({ mode: 'code', modeloPorModo: { plan: nube } }) === 'qwen3-1.7b-libre', 'especialidad: los demás modos siguen en automático');
check(modeModelId({ mode: 'plan', modeloPorModo: { plan: 'ya-no-existe' } }) === 'lfm3-1.7b', 'especialidad: si el elegido ya no existe, automático');
check(activeModelId({ mode: 'plan', modelOverride: 'qwen3-1.7b', modeloPorModo: { plan: nube } }) === 'qwen3-1.7b', 'el modelo elegido a mano en el chat manda');
check(activeModelId({ mode: 'plan', modelOverride: 'minicpm-v-1b', modeloPorModo: { plan: nube } }) === nube, 'un modelo de imágenes fijado no conversa: se usa el de la especialidad');
check(/function Especialidades/.test(pantalla) && /setModeloPorModo/.test(pantalla), 'pantalla: «Modelo por especialidad» con su rueda');

done();
