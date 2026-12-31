// P061: estudio mejorado. D (modelo para estudiar: OpenCode → Claude Code → el del chat), A (chat con mínimo de parecido y la página
// de cada cita), B (podcast guardado con voces propias) y C (video con una ilustración por diapositiva y su narración).
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chatPrompt, fuenteConPagina, generalPrompt, MIN_CUADERNO, NO_EN_FUENTES, TOP_CUADERNO, TOP_TELEFONO } from '@/lib/cuaderno';
import { chunkPages, MIN_SCORE } from '@/lib/documents';
import { CLAUDE_PLAN, CONTEXTO_AGENTE, CONTEXTO_TELEFONO, ESTUDIO_AUTO, ESTUDIO_CHAT, cadenaEstudio, esAgente, etiquetaEstudio, mejorOpenCode, opcionesEstudio, type Disponibles } from '@/lib/estudio-modelo';
import { filtroTono, leerPromptsImagenes, narracionDiapositiva, partir, podcastScript, promptsImagenes, textoHablado, videoNarradoScript, vocesPodcast } from '@/lib/podcast';
import { check, done } from './helpers';

const fuente = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const bashOk = (script: string) => spawnSync('bash', ['-n', '-c', script], { encoding: 'utf8' }).status === 0;

// ---- D: quién estudia ----
const oc = [
  { id: 'opencode-local:opencode/big-pickle', name: 'Big Pickle', providerId: 'opencode', modelId: 'big-pickle' },
  { id: 'opencode-local:opencode/gpt-6', name: 'GPT 6', providerId: 'opencode', modelId: 'gpt-6' },
  { id: 'opencode-local:otra/modelo-x', name: 'Modelo X', providerId: 'otra', modelId: 'modelo-x' },
];
check(mejorOpenCode(oc, [])?.modelId === 'gpt-6', 'OpenCode: sin recientes, uno de pago de Zen (la suscripción)');
check(mejorOpenCode(oc, ['opencode-local:otra/modelo-x'])?.modelId === 'modelo-x', 'OpenCode: el último usado en el chat manda');
check(mejorOpenCode(oc.slice(0, 1), [])?.modelId === 'big-pickle', 'OpenCode: si solo hay gratis, uno gratis');
check(mejorOpenCode([], []) === null, 'OpenCode: sin modelos, ninguno');

const todo: Disponibles = { openCode: oc, openCodeInstalado: true, claudeInstalado: true, recientes: [] };
check(JSON.stringify(cadenaEstudio(ESTUDIO_AUTO, todo)) === JSON.stringify(['opencode-local:opencode/gpt-6', CLAUDE_PLAN, ESTUDIO_CHAT]), 'Automático: OpenCode → Claude Code → el del chat');
check(JSON.stringify(cadenaEstudio(undefined, { ...todo, openCodeInstalado: false })) === JSON.stringify([CLAUDE_PLAN, ESTUDIO_CHAT]), 'sin OpenCode: Claude Code y el del chat');
check(JSON.stringify(cadenaEstudio(undefined, { ...todo, openCodeInstalado: false, claudeInstalado: false })) === JSON.stringify([ESTUDIO_CHAT]), 'sin agentes: el del chat');
check(JSON.stringify(cadenaEstudio('claude-code:opus', todo)) === JSON.stringify(['claude-code:opus']), 'uno elegido a mano va solo');
check(esAgente('opencode-local:a/b') && esAgente(CLAUDE_PLAN) && !esAgente('qwen3-1.7b'), 'reconoce los agentes por su id');
check(CONTEXTO_AGENTE >= 60_000 && CONTEXTO_TELEFONO === 4_500, 'un agente lee ~60 000 letras; el teléfono, 4 500');
const opts = opcionesEstudio(todo, { nombre: 'Qwen3 4B' });
check(opts[0]!.id === ESTUDIO_AUTO && opts[0]!.hint!.startsWith('OpenCode (GPT 6) → Claude Code → Qwen3 4B'), 'la rueda dice el orden de Automático');
check(opts.some((o) => o.id === CLAUDE_PLAN) && opts.some((o) => o.id === 'opencode-local:opencode/gpt-6' && o.hint === 'OpenCode · tu suscripción'), 'la rueda ofrece Claude Code y los modelos de OpenCode');
check(opts.findIndex((o) => o.id.endsWith('gpt-6')) < opts.findIndex((o) => o.id.endsWith('big-pickle')), 'los de pago de OpenCode van antes que los gratis');
check(!opcionesEstudio({ ...todo, claudeInstalado: false }, { nombre: 'x' }).some((o) => o.id.startsWith('claude-code:')), 'sin Claude Code no se ofrece');
check(etiquetaEstudio(undefined, opts) === 'Automático' && etiquetaEstudio(CLAUDE_PLAN, opts) === 'Claude Code · el de tu plan', 'la ficha dice el nombre corto');

// ---- A: chat fiable y páginas ----
const pages = ['Introducción a OSPF y su funcionamiento general en redes de ejemplo. '.repeat(8), '', 'Corta.', 'El costo se calcula con el ancho de banda de referencia. '.repeat(10)];
const piezas = chunkPages(pages);
check(piezas.length >= 2 && piezas[0]!.page === 1, 'cada fragmento lleva su página (desde 1)');
check(piezas.some((p) => p.page === 3 && p.text.includes('Corta.') && p.text.includes('costo')), 'una página corta se junta con la siguiente y lleva la página donde empieza');
check(!piezas.some((p) => p.page === 2), 'las páginas vacías no dan fragmentos');
check(MIN_CUADERNO > 0.4 && MIN_CUADERNO <= MIN_SCORE, 'el cuaderno usa un mínimo de parecido (no -1)');
check(TOP_CUADERNO > TOP_TELEFONO, 'un agente recibe más fragmentos que el teléfono');
const ask = chatPrompt('¿Qué es el costo?', [{ doc: 'Apunte.pdf', text: 'El costo…', page: 12 }, { doc: 'Notas.txt', text: 'Otra cosa' }], 'normal', 'normal');
check(ask.includes('[1] (Apunte.pdf, pág. 12)') && ask.includes('[2] (Notas.txt)'), 'el pedido nombra la página de cada fragmento');
check(fuenteConPagina({ doc: 'A.pdf', text: '', page: 3 }) === 'A.pdf, pág. 3', 'la cita dice la página');
const gen = generalPrompt('¿Qué es BGP?', 'normal', 'normal');
check(gen.includes('Esto no sale de tus fuentes') && gen.includes('sin citas'), 'la respuesta general avisa que no sale de las fuentes');
check(NO_EN_FUENTES.length > 10, 'hay un texto para «no está en tus fuentes»');

const chat = fuente('src/components/cuaderno/chat.tsx');
check(chat.includes("'notebook', MIN_CUADERNO)") && chat.includes('sinFuentes: q') && chat.includes('Responder con conocimiento general'), 'el chat usa el mínimo y ofrece la respuesta general');
check(chat.includes('conEstudio(') && chat.includes('Ver la página') && chat.includes('imagenDePagina('), 'el chat usa el modelo elegido y abre la página citada');
const docIndex = fuente('src/lib/doc-index.ts');
check(docIndex.includes('pdfPageTexts(file.uri)') && docIndex.includes('chunkPages(pages)') && docIndex.includes('docId: c.docId'), 'los PDF se indexan página a página');
check(fuente('src/db/schema.ts').includes('ALTER TABLE doc_chunks ADD COLUMN page INTEGER;') && fuente('src/db/sql-repo.ts').includes('c.page ?? null'), 'la página se guarda en la base (v21)');
check(fuente('src/lib/materia-import.ts').includes('await new File(file.uri).copy(copy, { overwrite: true })'), 'el PDF de la materia se guarda para abrir sus páginas');

// ---- D en las pantallas ----
check(fuente('src/components/studio.tsx').includes('conEstudio(') && fuente('src/components/cuaderno/fuentes.tsx').includes('conEstudio('), 'estudio y guías usan el modelo elegido');
check(fuente('src/app/cuadernos.tsx').includes('<ModeloEstudio nombre={library} />') && fuente('src/components/estudio/apunte-panel.tsx').includes('<ModeloEstudio nombre={api.nombre} />'), 'la rueda está en el cuaderno y en el apunte de Ciberseguridad');
check(fuente('src/lib/apunte-run.ts').includes('turnosDe(subject)'), 'el apunte maestro prueba primero el modelo elegido');
check(fuente('src/lib/engine.ts').includes("ev.type === 'text_replace'"), 'el texto final de Claude Code reemplaza los pedazos');

// ---- B: podcast ----
const soloHombre = vocesPodcast(['Ana', 'Luis'], ['davefx']);
check(soloHombre[0]!.voz === 'davefx' && soloHombre[0]!.tono > 1.1 && soloHombre[1]!.tono < 1, 'con una sola voz: Ana más aguda y Luis con otro tono');
const conMujer = vocesPodcast(['Ana', 'Luis'], ['davefx', 'sharvard']);
check(conMujer[0]!.voz === 'sharvard' && conMujer[0]!.sid === 1 && conMujer[0]!.tono === 1 && conMujer[1]!.voz === 'davefx' && conMujer[1]!.tono === 1, 'con voz de mujer: cada uno su voz y su tono');
const cuatro = vocesPodcast(['Ana', 'Luis', 'Marta', 'Pedro'], ['davefx', 'sharvard', 'daniela']);
check(cuatro[2]!.voz === 'daniela' && cuatro[3]!.voz === 'davefx' && cuatro[3]!.tono !== 1, 'cuatro voces: Marta con daniela y Pedro con otro tono');
check(filtroTono(1) === 'anull' && filtroTono(1.18).startsWith('asetrate=26019,aresample=22050,atempo='), 'el tono se cambia sin cambiar la duración');
check(textoHablado('**Hola** [1] mira https://x.y/z') === 'Hola mira', 'lo hablado va sin marcas, citas ni enlaces');
const turnos = Array.from({ length: 10 }, (_, i) => ({ host: i % 2, text: `Frase ${i} con 'comillas'` }));
const pod = podcastScript({ tmp: '/sdcard/Documents/PyroHorns/Cuadernos/.tmp-x', out: "/sdcard/Documents/PyroHorns/Cuadernos/Redes - Podcast d'ejemplo.m4a", turnos, voces: soloHombre, titulo: 'Redes; podcast', hosts: ['Ana', 'Luis'] });
check(bashOk(pod), 'el guion del podcast no tiene errores de sintaxis');
check(pod.includes('"$T/t9.wav"') && pod.includes('[CHAPTER]') && pod.includes('echo "title=Redes  podcast"') && (pod.match(/START=\$CH/g) ?? []).length === 2, 'une las 10 frases con 2 capítulos y el título limpio');
const cap = podcastScript({ tmp: '/t', out: '/o/a.m4a', turnos: turnos.slice(0, 3), voces: soloHombre, titulo: 'x', hosts: ['Luis'], porCapitulo: 1, titulos: ['Intro', 'Uno', 'Cierre'] });
check(bashOk(cap) && cap.includes("CHT2='Cierre'"), 'el audio de un narrador usa los títulos de sus capítulos');
check(fuente('modules/pyrohorns-llama/android/src/main/java/expo/modules/pyrohornsllama/PyroHornsLlamaModule.kt').includes('voiceToFileFn.runOnQueue(PyroHornsThreads.voice)'), 'la voz a archivo corre en la cola de la voz');
check(fuente('modules/pyrohorns-llama/android/src/main/java/expo/modules/pyrohornsllama/PyroHornsVoices.kt').includes('fun toFile(') && fuente('modules/pyrohorns-llama/android/src/main/java/expo/modules/pyrohornsllama/PyroHornsOcr.kt').includes('fun renderPage('), 'Kotlin: voz a WAV y página del PDF a PNG');

// ---- C: video con imágenes ----
const slides = [
  { title: 'Qué es OSPF', points: ['Protocolo de estado de enlace', 'Usa el algoritmo de Dijkstra'], notes: '' },
  { title: 'Costo', points: ['Se calcula con el ancho de banda'], notes: 'El costo de cada enlace sale del ancho de banda de referencia dividido por el del enlace.' },
];
check(narracionDiapositiva(slides[0]!) === 'Qué es OSPF. Protocolo de estado de enlace. Usa el algoritmo de Dijkstra', 'sin notas se lee el título y las viñetas');
check(narracionDiapositiva(slides[1]!).startsWith('El costo de cada enlace'), 'con notas se leen las notas');
const video = videoNarradoScript({ tmp: '/sdcard/Documents/PyroHorns/Cuadernos/.tmp-y', out: '/sdcard/Documents/PyroHorns/Cuadernos/Redes - Presentación.mp4', slides, conImagen: [true, false], colores: ['#0F766E', '7C3AED'] });
check(bashOk(video), 'el guion del video no tiene errores de sintaxis');
check(video.includes('"$T/img0.png"') && !video.includes('"$T/img1.png"') && video.includes('"$T/v1.wav"') && video.includes('color=c=0x0F766E'), 'cada diapositiva con su imagen (si se dibujó), su voz y su color');
check(video.includes('overlay=60:60') && video.includes('-t "$D"'), 'la imagen va a la izquierda y la diapositiva dura lo que su narración');
check(partir('uno dos tres cuatro cinco seis', 9, 2) === 'uno dos\ntres…', 'parte el texto en renglones con «…» si sobra');
check(promptsImagenes(slides, 'Redes').includes('no text') && promptsImagenes(slides, 'Redes').includes('2. Costo'), 'pide ilustraciones sin texto, una por diapositiva');
const leidos = leerPromptsImagenes('1. a router network diagram, flat style\n**3.** extra', slides);
check(leidos[0] === 'a router network diagram, flat style' && leidos[1] === 'educational illustration about Costo', 'lee las descripciones y rellena las que faltan');
check(fuente('src/lib/startup.ts').includes("o?.gallery === false ? false"), 'las ilustraciones del cuaderno no van a la galería');
const studio = fuente('src/components/studio.tsx');
check(studio.includes('💾 Guardar podcast (.m4a)') && studio.includes('🎬 Video con imágenes y voz') && studio.includes('<DiagramaAnimado'), 'el Estudio ofrece podcast, video con imágenes y (P068) el diagrama animado en lugar de «🖼 Ilustrar»');

done();
