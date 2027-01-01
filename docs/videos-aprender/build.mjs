// P096: ejemplos de los videos didácticos. La página la da `src/lib/video/pagina.ts` (la misma del reproductor de la app y del grabador de .mp4).
// Uso:  node docs/videos-aprender/build.mjs [curso/lección ...]      (por defecto so/interbloqueo diseno/expulsion redes/icmp)
// Además escribe un ejemplo de repaso de tarjetas (Ciberseguridad) y de presentación de cuaderno.
// Un instante:  chromium --headless --screenshot=x.png --window-size=540,960 "file://…/ejemplo.html#t=12"   (necesita fonts-noto-color-emoji)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const pedidas = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const quiero = pedidas.length ? pedidas : ['so/interbloqueo', 'diseno/expulsion', 'redes/icmp'];

const tmp = mkdtempSync(join(tmpdir(), 'video-leccion-'));
writeFileSync(
  join(tmp, 'entrada.ts'),
  [
    `export { COURSES } from '${ROOT}/src/data/aprender/index';`,
    `export { DECKS } from '${ROOT}/src/data/ciber';`,
    `export { guionDeVideo, diagramaDe } from '${ROOT}/src/lib/aprender/video';`,
    `export { guionDeTarjetas, guionDeDiapositivas } from '${ROOT}/src/lib/video/guiones';`,
    `export { paginaVideo } from '${ROOT}/src/lib/video/pagina';`,
  ].join('\n'),
);
execFileSync('npx', ['esbuild', join(tmp, 'entrada.ts'), '--bundle', '--platform=node', '--format=esm', `--outfile=${join(tmp, 'salida.mjs')}`, '--alias:@=./src', '--log-level=error'], { cwd: ROOT, stdio: 'inherit' });
const { COURSES, DECKS, guionDeVideo, diagramaDe, guionDeTarjetas, guionDeDiapositivas, paginaVideo } = await import(pathToFileURL(join(tmp, 'salida.mjs')).href);

const escribir = (nombre, guion, diagrama, titulo) => {
  const salida = join(HERE, nombre);
  writeFileSync(salida, paginaVideo({ guion, diagrama, modo: 'vista', titulo }));
  console.log('escrito', salida, `· ${guion.escenas.length} escenas · ${guion.total} s`);
};

for (const id of quiero) {
  const [cid, lid] = id.split('/');
  const curso = COURSES.find((c) => c.id === cid);
  const leccion = curso?.lessons.find((l) => l.id === lid);
  if (!curso || !leccion) throw new Error(`No existe la lección ${id}`);
  escribir(`ejemplo-${cid}-${lid}.html`, guionDeVideo(leccion, curso.title), diagramaDe(leccion), `Video de la lección: ${leccion.title}`);
}
escribir('ejemplo-repaso-tarjetas.html', guionDeTarjetas(DECKS.conmut, 'Conmutación'), null, 'Repaso de tarjetas: Conmutación');
escribir(
  'ejemplo-cuaderno.html',
  guionDeDiapositivas(
    [
      { title: 'Qué es un switch', points: ['Une los equipos de una red local', 'Mira la dirección MAC de destino', 'Manda la trama solo por el puerto correcto'], notes: '' },
      { title: 'Cómo aprende', points: ['Anota la MAC de origen de cada trama', 'Si no conoce el destino, inunda todos los puertos'], notes: '' },
      { title: 'Por qué importa', points: ['Menos tráfico inútil', 'Más velocidad para cada equipo'], notes: '' },
    ],
    'Redes locales',
  ),
  null,
  'Presentación de un cuaderno',
);
