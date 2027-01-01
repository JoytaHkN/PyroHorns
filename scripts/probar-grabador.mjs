// P096: prueba de punta a punta del grabador de .mp4 en un PC con Chromium, ffmpeg y Node (lo mismo que corre en el Debian de la app).
// Uso:  node scripts/probar-grabador.mjs [curso/lección | tarjetas | cuaderno] [--voz] [--fps=8]
//   --voz  usa audios de prueba (tonos) de distinta duración en cada escena, para comprobar que el video se ajusta a su audio.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const que = args.find((a) => !a.startsWith('--')) ?? 'so/interbloqueo';
const conVoz = args.includes('--voz');
const fps = Number(args.find((a) => a.startsWith('--fps='))?.slice(6) ?? 8);

const tmp = mkdtempSync(join(tmpdir(), 'grabar-'));
writeFileSync(join(tmp, 'e.ts'), [
  `export { COURSES } from '${ROOT}/src/data/aprender/index';`,
  `export { DECKS } from '${ROOT}/src/data/ciber';`,
  `export { guionDeVideo, diagramaDe } from '${ROOT}/src/lib/aprender/video';`,
  `export { guionDeTarjetas, guionDeDiapositivas } from '${ROOT}/src/lib/video/guiones';`,
  `export { paginaVideo } from '${ROOT}/src/lib/video/pagina';`,
  `export { GRABADOR_MJS } from '${ROOT}/src/lib/video/grabador';`,
].join('\n'));
execFileSync('npx', ['esbuild', join(tmp, 'e.ts'), '--bundle', '--platform=node', '--format=esm', `--outfile=${join(tmp, 's.mjs')}`, '--alias:@=./src', '--log-level=error'], { cwd: ROOT, stdio: 'inherit' });
const m = await import(pathToFileURL(join(tmp, 's.mjs')).href);

let guion, diagrama = null, titulo;
if (que === 'tarjetas') { guion = m.guionDeTarjetas(m.DECKS.conmut.slice(0, 3), 'Conmutación'); titulo = 'Repaso'; }
else if (que === 'cuaderno') { guion = m.guionDeDiapositivas([{ title: 'Qué es un switch', points: ['Une equipos', 'Mira la MAC'], notes: '' }, { title: 'Cómo aprende', points: ['Anota la MAC de origen'], notes: '' }], 'Redes locales'); titulo = 'Cuaderno'; }
else {
  const [c, l] = que.split('/');
  const curso = m.COURSES.find((x) => x.id === c); const leccion = curso.lessons.find((x) => x.id === l);
  guion = m.guionDeVideo(leccion, curso.title); diagrama = m.diagramaDe(leccion); titulo = leccion.title;
}

const T = join(tmp, 'trabajo'); mkdirSync(T, { recursive: true });
writeFileSync(join(T, 'pagina.html'), m.paginaVideo({ guion, diagrama, modo: 'grabar', titulo }));
writeFileSync(join(T, 'grabar.mjs'), m.GRABADOR_MJS);
const tono = (f, seg) => spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `sine=frequency=330:duration=${seg}`, '-ar', '22050', '-ac', '1', f]);
const escenas = guion.escenas.map((e, i) => {
  const o = { dur: e.dur };
  if (conVoz) {
    tono(join(T, `v${i}.wav`), i % 2 ? e.dur * 1.4 : e.dur * 0.6); o.voz = join(T, `v${i}.wav`);
    if (e.kind === 'tarjeta') { tono(join(T, `w${i}.wav`), 2.5); o.despues = { en: e.revela, voz: join(T, `w${i}.wav`) }; o.pensar = 4; }
  } else if (e.kind === 'tarjeta') o.despues = { en: e.revela };
  return o;
});
const salida = join(tmp, 'salida.mp4');
writeFileSync(join(T, 'plan.json'), JSON.stringify({ pagina: join(T, 'pagina.html'), salida, tmp: T, fps, chromium: process.env.CHROMIUM || '/usr/bin/chromium', escenas }));
const t0 = Date.now();
const r = spawnSync('node', [join(T, 'grabar.mjs'), join(T, 'plan.json')], { encoding: 'utf8', timeout: 20 * 60_000 });
console.log(r.stdout.split('\n').filter((l) => l.startsWith('@@salida') || /Listo/.test(l)).join('\n'), r.status !== 0 ? `\nERROR ${r.status}: ${r.stderr.slice(-600)}` : '');
const sonda = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', salida], { encoding: 'utf8' }));
const v = sonda.streams.find((s) => s.codec_type === 'video'), a = sonda.streams.find((s) => s.codec_type === 'audio');
console.log(`video ${v.width}x${v.height} ${v.codec_name} ${v.r_frame_rate} fps · audio ${a?.codec_name ?? 'NO'} · dura ${Number(sonda.format.duration).toFixed(1)} s · ${(Number(sonda.format.size) / 1e6).toFixed(2)} MB · estimada ${guion.total} s · tardó ${((Date.now() - t0) / 1000).toFixed(0)} s`);
console.log('archivo:', salida);
