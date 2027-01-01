/**
 * P096: el grabador de .mp4. Es un script de Node que corre en el Debian de la app: abre la página del video (`pagina.ts`, modo «grabar»)
 * en Chromium sin pantalla, la recorre cuadro a cuadro por el protocolo de depuración y se los pasa a ffmpeg junto con el audio de la voz
 * (o silencio). Cada escena dura lo que dura su audio, así el video y la voz siempre van a la par. Puro: aquí solo está su texto y el
 * guion de shell que lo prepara; se prueba de punta a punta en un PC con Chromium y ffmpeg (tests/video-grabador.test.ts lo revisa).
 */

import type { Guion } from './guion';
import { PENSAR } from './guiones';

/** El plan que lee el grabador (`plan.json`). Las rutas son de Debian. */
export interface PlanGrabacion {
  pagina: string;
  salida: string;
  /** Carpeta de trabajo (se borra al terminar). */
  tmp: string;
  fps: number;
  chromium: string;
  escenas: {
    /** Duración estimada. */
    dur: number;
    /** Audio de la narración (wav), si hay voz. */
    voz?: string;
    /** Lo que se dice después (la respuesta de una tarjeta): en qué segundo y su audio. */
    despues?: { en: number; voz?: string };
    /** Si la escena tiene «revela» (tarjeta): cuánto se deja para pensar como mínimo tras leer la pregunta. */
    pensar?: number;
  }[];
}

export const GRABADOR_MJS = String.raw`
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const plan = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const { pagina, salida, tmp, fps, chromium, escenas } = plan;
const PAUSA = 0.6;

const correr = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(cmd + ' falló: ' + String(r.stderr || r.error || '').slice(-400));
  return r.stdout;
};
const duracionDe = (f) => parseFloat(correr('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]));
const avance = (p, t) => console.log('@@p ' + Math.round(p) + ' ' + t);

// 1) Cuánto dura cada escena: lo que dura su audio (con una pausa) y nunca menos que lo estimado.
const durs = [], revelas = [];
for (const e of escenas) {
  let d = e.dur, r = 0;
  if (e.voz) {
    const q = duracionDe(e.voz);
    if (e.despues) {
      r = Math.max(e.despues.en, q + (e.pensar || 0));
      d = Math.max(e.dur, r + (e.despues.voz ? duracionDe(e.despues.voz) : 0) + PAUSA);
    } else d = Math.max(e.dur, q + PAUSA);
  } else if (e.despues) r = e.despues.en;
  durs.push(d); revelas.push(r);
}
const total = durs.reduce((a, b) => a + b, 0);
avance(2, 'Preparando el audio');

// 2) La pista de audio, escena por escena, de la duración exacta de cada una.
mkdirSync(tmp, { recursive: true });
const lista = [];
escenas.forEach((e, i) => {
  const out = join(tmp, 'a' + i + '.wav'), d = durs[i].toFixed(3);
  const base = ['-y', '-loglevel', 'error'];
  const fin = ['-t', d, '-ar', '44100', '-ac', '1', out];
  if (e.voz && e.despues && e.despues.voz) {
    const ms = Math.round(revelas[i] * 1000);
    correr('ffmpeg', [...base, '-i', e.voz, '-i', e.despues.voz, '-filter_complex', '[1:a]adelay=' + ms + '|' + ms + '[b];[0:a][b]amix=inputs=2:duration=longest:normalize=0,apad=whole_dur=' + d + '[o]', '-map', '[o]', ...fin]);
  } else if (e.voz) {
    correr('ffmpeg', [...base, '-i', e.voz, '-af', 'apad=whole_dur=' + d, ...fin]);
  } else {
    correr('ffmpeg', [...base, '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', ...fin]);
  }
  lista.push("file '" + out.replace(/'/g, "'\\''") + "'");
});
writeFileSync(join(tmp, 'audio.txt'), lista.join('\n'));
correr('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(tmp, 'audio.txt'), '-c', 'copy', join(tmp, 'audio.wav')]);

// 3) Chromium sin pantalla, manejado por el protocolo de depuración.
const puerto = 9300 + Math.floor(Math.random() * 500);
const navegador = spawn(chromium, ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--hide-scrollbars', '--mute-audio', '--remote-debugging-port=' + puerto, '--user-data-dir=' + join(tmp, 'chrome'), '--window-size=720,1280', 'about:blank'], { stdio: 'ignore' });
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
let destino = null;
for (let k = 0; k < 120 && !destino; k++) {
  try {
    const lista2 = await (await fetch('http://127.0.0.1:' + puerto + '/json')).json();
    destino = lista2.find((x) => x.type === 'page');
  } catch (_) { await dormir(250); }
}
if (!destino) { navegador.kill(); throw new Error('Chromium no arrancó.'); }
const ws = new WebSocket(destino.webSocketDebuggerUrl);
await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = () => mal(new Error('No se pudo hablar con Chromium.')); });
let n = 0; const espera = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && espera.has(d.id)) { espera.get(d.id)(d); espera.delete(d.id); } };
const cdp = (metodo, params = {}) => new Promise((ok, mal) => { const id = ++n; espera.set(id, (d) => (d.error ? mal(new Error(metodo + ': ' + d.error.message)) : ok(d.result))); ws.send(JSON.stringify({ id, method: metodo, params })); });
const evaluar = async (codigo) => { const r = await cdp('Runtime.evaluate', { expression: codigo, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('La página falló: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text)); return r.result.value; };

let ff = null;
try {
  await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 720, height: 1280, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url: 'file://' + pagina });
  for (let k = 0; k < 200; k++) { if (await evaluar('typeof window.cuadro === "function"').catch(() => false)) break; await dormir(100); }
  await evaluar('window.ajustarDurs(' + JSON.stringify(durs) + ',' + JSON.stringify(revelas) + '); window.total()');
  // Las letras y los emojis tienen que estar cargados antes del primer cuadro.
  await evaluar('document.fonts.ready.then(() => true)');

  // 4) ffmpeg recibe los cuadros por la entrada estándar y les suma el audio.
  mkdirSync(dirname(salida), { recursive: true });
  ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-i', join(tmp, 'audio.wav'), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-pix_fmt', 'yuv420p', '-r', String(fps), '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', salida], { stdio: ['pipe', 'ignore', 'pipe'] });
  let errores = ''; ff.stderr.on('data', (d) => { errores += d; });
  const fin = new Promise((ok) => ff.on('close', ok));
  const cuadros = Math.ceil(total * fps);
  for (let k = 0; k < cuadros; k++) {
    await evaluar('window.cuadro(' + (k / fps).toFixed(4) + ')');
    const { data } = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
    if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
    if (k % Math.max(1, Math.floor(cuadros / 50)) === 0) avance(5 + (k / cuadros) * 90, 'Cuadro ' + (k + 1) + ' de ' + cuadros);
  }
  ff.stdin.end();
  const codigo = await fin;
  if (codigo !== 0) throw new Error('ffmpeg terminó con ' + codigo + ': ' + errores.slice(-300));
  avance(100, 'Listo: ' + total.toFixed(0) + ' s');
  console.log('@@salida ' + salida + ' ' + total.toFixed(1));
} finally {
  try { ws.close(); } catch (_) {}
  navegador.kill('SIGKILL');
  if (ff && ff.exitCode === null) ff.kill('SIGKILL');
}
process.exit(0);
`;

const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** El guion de shell que deja listo el Debian (programas y fuentes) y corre el grabador. */
export function scriptGrabacion(o: { tmp: string }): string {
  return [
    'exec 2>&1 </dev/null',
    'export DEBIAN_FRONTEND=noninteractive',
    // Lo que hace falta: ffmpeg, Chromium, la fuente de emojis (sin ella salen cuadritos) y una normal con acentos.
    'NECESITO=""',
    'command -v ffmpeg >/dev/null || NECESITO="$NECESITO ffmpeg"',
    '[ -x /usr/bin/chromium ] || NECESITO="$NECESITO chromium"',
    'fc-list 2>/dev/null | grep -qi "noto color emoji" || NECESITO="$NECESITO fonts-noto-color-emoji"',
    'fc-list 2>/dev/null | grep -qi dejavu || NECESITO="$NECESITO fonts-dejavu-core"',
    'if [ -n "$NECESITO" ]; then echo "@@p 1 Instalando:$NECESITO"; apt-get update -qq && apt-get install -y -qq --no-install-recommends $NECESITO; fi',
    'command -v node >/dev/null || { echo "Falta Node.js: abre la terminal una vez para que se instale."; exit 1; }',
    'set -e',
    `node ${q(`${o.tmp}/grabar.mjs`)} ${q(`${o.tmp}/plan.json`)}`,
  ].join('\n');
}

/** «@@p 37 texto» → lo que se muestra en Transferencias. */
export function lineaDeAvance(linea: string): { percent: number | null; detail: string } | null {
  const m = /^@@p (\d{1,3}) ?(.*)$/.exec(linea.trim());
  if (!m) return linea.trim() ? { percent: null, detail: linea.trim().slice(0, 100) } : null;
  return { percent: Math.min(100, Number(m[1])), detail: (m[2] ?? '').slice(0, 100) };
}

/** El plan del grabador para un guion: qué audio lleva cada escena (si hay voz). Separado para poder probarlo. */
export function planDeEscenas(g: Guion, tmp: string, conVoz: boolean): PlanGrabacion['escenas'] {
  return g.escenas.map((e, i) => {
    const o: PlanGrabacion['escenas'][number] = { dur: e.dur };
    if (conVoz) o.voz = `${tmp}/v${i}.wav`;
    if (e.kind === 'tarjeta') {
      o.despues = { en: e.revela, ...(conVoz ? { voz: `${tmp}/w${i}.wav` } : {}) };
      o.pensar = PENSAR;
    }
    return o;
  });
}
