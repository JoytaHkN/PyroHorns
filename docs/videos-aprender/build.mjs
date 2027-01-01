// P096: prueba de concepto del «video de la lección». Toma el guion de `src/lib/aprender/video.ts` y lo reproduce como un video vertical (9:16)
// con la técnica de los videos cortos que enganchan: gancho, un solo sujeto al que cada paso le suma una capa («3/7»), una barra de luz
// (wipe) entre versiones, subtítulos palabra a palabra, «antes y después» y una invitación final. Una sola página, sin internet.
// Uso:  node docs/videos-aprender/build.mjs [curso/lección ...]      (por defecto so/interbloqueo diseno/expulsion redes/icmp)
// Captura de un instante (para ver cómo queda):  chromium --headless --screenshot=x.png --window-size=540,960 "file://…/ejemplo.html#t=12"
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const pedidas = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const quiero = pedidas.length ? pedidas : ['so/interbloqueo', 'diseno/expulsion', 'redes/icmp'];

// Se empaquetan los datos y el guion de la app (TypeScript) para usarlos desde aquí.
const tmp = mkdtempSync(join(tmpdir(), 'video-leccion-'));
writeFileSync(
  join(tmp, 'entrada.ts'),
  `export { COURSES } from '${ROOT}/src/data/aprender/index';\nexport { guionDeVideo, inicios } from '${ROOT}/src/lib/aprender/video';\nexport { stepState } from '${ROOT}/src/lib/aprender/leccion';\n`,
);
execFileSync('npx', ['esbuild', join(tmp, 'entrada.ts'), '--bundle', '--platform=node', '--format=esm', `--outfile=${join(tmp, 'salida.mjs')}`, '--alias:@=./src', '--log-level=error'], { cwd: ROOT, stdio: 'inherit' });
const { COURSES, guionDeVideo } = await import(pathToFileURL(join(tmp, 'salida.mjs')).href);

const JS = String.raw`
const G = __GUION__, L = __LECCION__, CURSO = __CURSO__;
const W = 720, H = 1280;
const starts = []; let acc = 0; for (const e of G.escenas) { starts.push(acc); acc += e.dur; }
const TOTAL = acc;
const $ = (id) => document.getElementById(id);
const marco = $('marco'), escena = $('escena');
const TONO = { ok: '#3DDC97', bad: '#FF5C5C', info: '#5CA8FF', secret: '#B78CFF' };
const CV = 320, CH = L.height || 190;
const nodeById = Object.fromEntries(L.nodes.map((n) => [n.id, n]));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* Lo que se ve del diagrama en un paso (mismas reglas que la lección: los textos chicos se acumulan). */
function estado(paso) {
  const out = {};
  for (const n of L.nodes) if (n.sub) out[n.id] = n.sub;
  for (let i = 0; i <= paso && i < L.steps.length; i++) Object.assign(out, L.steps[i].state || {});
  return out;
}
/* paso = -1: solo el decorado, todo apagado («antes»). */
function diagrama(paso, tiempo, opt = {}) {
  const st = paso >= 0 ? L.steps[paso] : null;
  const hide = new Set(st ? st.hide || [] : []);
  const foco = new Set(st ? st.focus || [] : []);
  const textos = paso >= 0 ? estado(paso) : {};
  const oscuro = opt.antes;
  let s = '<defs><marker id="p" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="#9A9AA4"/></marker></defs>';
  for (const k of L.links) {
    const a = nodeById[k.from], b = nodeById[k.to];
    if (hide.has(a.id) || hide.has(b.id)) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, r = 21;
    const x1 = a.x + (dx / d) * r, y1 = a.y + (dy / d) * r, x2 = b.x - (dx / d) * (r + 3), y2 = b.y - (dy / d) * (r + 3);
    s += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#5B5B66" stroke-width="1.4"' + (k.dashed ? ' stroke-dasharray="4 3"' : '') + ' marker-end="url(#p)" opacity="' + (oscuro ? 0.35 : 1) + '"/>';
    if (k.label) s += '<text x="' + (a.x + b.x) / 2 + '" y="' + ((a.y + b.y) / 2 - 3) + '" font-size="8" fill="#9A9AA4" text-anchor="middle">' + esc(k.label) + '</text>';
  }
  if (st) (st.flow || []).forEach((f, i) => {
    const a = nodeById[f.from], b = nodeById[f.to];
    const p = (((tiempo * 0.45 + i * 0.28) % 1) + 1) % 1;
    const x = a.x + (b.x - a.x) * p, y = a.y + (b.y - a.y) * p, c = TONO[f.tone || 'info'];
    s += '<circle cx="' + x + '" cy="' + y + '" r="5.5" fill="' + c + '"/><circle cx="' + x + '" cy="' + y + '" r="10" fill="' + c + '" opacity=".25"/>';
    if (f.label) s += '<text x="' + x + '" y="' + (y - 11) + '" font-size="8.5" font-weight="700" fill="' + c + '" text-anchor="middle">' + esc(f.label) + '</text>';
  });
  for (const n of L.nodes) {
    if (hide.has(n.id)) continue;
    const viva = foco.has(n.id), tenue = oscuro || (foco.size > 0 && !viva);
    s += '<g opacity="' + (tenue ? 0.38 : 1) + '"><circle cx="' + n.x + '" cy="' + n.y + '" r="19" fill="#1A1A20" stroke="' + (viva ? '#FF8A3D' : '#3A3A44') + '" stroke-width="' + (viva ? 2.4 : 1.2) + '"/>';
    s += '<text x="' + n.x + '" y="' + (n.y + 6) + '" font-size="17" text-anchor="middle">' + n.icon + '</text>';
    s += '<text x="' + n.x + '" y="' + (n.y + 32) + '" font-size="9.5" font-weight="700" fill="#F4F4F6" text-anchor="middle">' + esc(n.label) + '</text>';
    if (textos[n.id]) s += '<text x="' + n.x + '" y="' + (n.y + 43) + '" font-size="8.5" fill="#FFB27A" text-anchor="middle">' + esc(textos[n.id]) + '</text>';
    s += '</g>';
  }
  return '<svg viewBox="0 0 ' + CV + ' ' + (CH + 16) + '" width="100%" xmlns="http://www.w3.org/2000/svg">' + s + '</svg>';
}

/* Subtítulos que se leen al ritmo de la voz: cada palabra se enciende cuando le toca. */
function karaoke(texto, u, dur) {
  const ps = texto.split(' '), tope = Math.max(0.5, dur - 0.7);
  return ps.map((p, i) => '<span class="' + (u >= (i / ps.length) * tope ? 'on' : '') + '">' + esc(p) + '</span>').join(' ');
}
const suave = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

function cuadro(t) {
  t = Math.min(Math.max(0, t), TOTAL - 0.01);
  let i = starts.length - 1; while (starts[i] > t) i--;
  const e = G.escenas[i], u = t - starts[i];
  let cab = '', tit = '', sub = '', cuerpo = '', hud = '';
  const ultimo = L.steps.length - 1;
  if (e.kind === 'gancho') {
    tit = '<div class="gancho' + (e.pregunta.length > 90 ? ' c' : '') + '">' + esc(e.pregunta) + '</div>';
    sub = '<div class="menor">' + esc(e.titulo) + '</div>';
    cuerpo = '<div class="antes">ANTES</div>' + diagrama(-1, t, { antes: true });
    hud = 'Un minuto para entenderlo';
  } else if (e.kind === 'paso') {
    cab = '<div class="cont"><b>' + e.n + '</b>/' + e.de + '</div>';
    tit = '<div class="titular' + (e.titular.length > 26 ? ' c' : e.titular.length > 16 ? ' m' : '') + '">' + esc(e.titular) + '</div>';
    sub = '<div class="karaoke">' + karaoke(e.texto, u, e.dur) + '</div>';
    const p = suave(u / 0.6);
    const previa = e.paso > 0 ? diagrama(e.paso - 1, t) : diagrama(-1, t, { antes: true });
    cuerpo = '<div class="capa">' + previa + '</div><div class="capa" style="clip-path:inset(0 ' + (100 - p * 100) + '% 0 0)">' + diagrama(e.paso, t) + '</div>' + (p < 1 ? '<div class="luz" style="left:' + p * 100 + '%"></div>' : '');
    hud = '';
  } else if (e.kind === 'resumen') {
    cab = '<div class="cont">📌</div>';
    tit = '<div class="titular m">En pocas palabras</div>';
    cuerpo = '<div class="filas">' + e.filas.map((f, k) => '<div class="fila" style="opacity:' + suave((u - k * Math.min(2.2, e.dur / 3.5)) / 0.5) + '"><b>' + esc(f.titulo) + '</b>' + esc(f.texto) + '</div>').join('') + '</div>';
    hud = 'Lo que te llevas';
  } else if (e.kind === 'pregunta') {
    cab = '<div class="cont">🔮</div>';
    tit = '<div class="titular">Ahora tú</div>';
    const ver = u > Math.min(e.dur - 2, 3.5);
    cuerpo = '<div class="pregunta">' + esc(e.q) + '</div><div class="ops">' + e.opciones.map((o, k) => '<div class="op ' + (ver ? (k === e.respuesta ? 'si' : 'no') : '') + '">' + esc(o) + '</div>').join('') + '</div>' + (ver ? '<div class="porque">' + esc(e.porque) + '</div>' : '');
    hud = ver ? 'La respuesta' : 'Piénsalo un momento';
  } else {
    tit = '<div class="gancho">Pruébalo tú en la <span class="clave">' + esc(e.clave) + '</span></div>';
    sub = '<div class="menor">' + esc(e.texto) + '</div>';
    cuerpo = '<div class="despues">DESPUÉS</div>' + diagrama(ultimo, t);
    hud = 'PyroHorns · Aprender informática';
  }
  escena.innerHTML =
    '<div class="fondo"></div><div class="cab"><span class="chip">' + esc(CURSO) + '</span>' + cab + '</div>' + tit +
    '<div class="diagrama' + (e.kind === 'gancho' ? ' b' : '') + '">' + cuerpo + '</div>' + sub +
    '<div class="hud">' + esc(hud) + '</div><div class="prog">' + G.escenas.map((x, k) => '<i class="' + (k < i ? 'h' : k === i ? 'a' : '') + '" style="flex:' + x.dur + '"><s style="width:' + (k < i ? 100 : k === i ? (u / x.dur) * 100 : 0) + '%"></s></i>').join('') + '</div>';
  $('etq').textContent = (i + 1) + '/' + G.escenas.length + ' · ' + t.toFixed(1) + ' s de ' + TOTAL.toFixed(0) + ' s';
}

/* Reproductor */
let t = 0, jugando = false, ultimo = 0;
const congelado = /t=([\d.]+)/.exec(location.hash);
function ajustar() { const k = Math.min(innerWidth / W, (innerHeight - 70) / H); marco.style.transform = 'scale(' + k + ')'; marco.style.margin = '0 ' + ((W * k - W) / 2) + 'px ' + (H * k - H) + 'px'; }
addEventListener('resize', ajustar); ajustar();
function tic(now) { if (jugando) { t += Math.min(0.05, (now - ultimo) / 1000); if (t >= TOTAL) { t = 0; } cuadro(t); } ultimo = now; requestAnimationFrame(tic); }
const jugar = (v) => { jugando = v; $('jug').textContent = v ? '⏸' : '▶'; };
$('jug').onclick = () => jugar(!jugando);
$('ant').onclick = () => { let k = starts.findIndex((s, j) => s > t - 0.5 && j > 0) - 1; t = starts[Math.max(0, k)] || 0; cuadro(t); };
$('sig').onclick = () => { const k = starts.findIndex((s) => s > t); t = k < 0 ? 0 : starts[k]; cuadro(t); };
if (congelado) { t = parseFloat(congelado[1]); cuadro(t); } else { cuadro(0); jugar(true); }
requestAnimationFrame(tic);
`;

const CSS = String.raw`
*{box-sizing:border-box}html,body{margin:0;background:#050506;color:#F4F4F6;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
body{display:flex;flex-direction:column;align-items:center;min-height:100vh}
#marco{width:720px;height:1280px;transform-origin:top center;flex:none}
#escena{position:relative;width:720px;height:1280px;overflow:hidden;background:#0E0E10;border-radius:28px}
.fondo{position:absolute;inset:0;background:radial-gradient(90% 55% at 15% 8%,rgba(255,99,51,.34),transparent 60%),radial-gradient(80% 50% at 95% 95%,rgba(120,70,255,.30),transparent 60%),#0E0E10}
.cab{position:absolute;left:44px;right:44px;top:44px;display:flex;justify-content:space-between;align-items:center}
.chip{font-size:24px;padding:8px 18px;border-radius:999px;background:rgba(255,255,255,.1);color:#E6E6EA}
.cont{font-size:46px;color:#FF8A3D;letter-spacing:1px}.cont b{font-size:74px;color:#fff}
.titular{position:absolute;left:44px;right:44px;top:150px;font-size:72px;line-height:1.05;font-weight:800;letter-spacing:-1px;text-shadow:0 4px 24px rgba(0,0,0,.5)}.titular.m{font-size:58px}.titular.c{font-size:48px}
.gancho{position:absolute;left:44px;right:44px;top:130px;font-size:50px;line-height:1.14;font-weight:800;letter-spacing:-.5px}.gancho.c{font-size:42px}
.menor{position:absolute;left:44px;right:44px;top:1010px;font-size:32px;color:#B9B9C2}
.clave{color:#FFD23F}
.diagrama{position:absolute;left:30px;right:30px;top:420px;height:440px}.diagrama.b{top:560px;height:420px}
.capa{position:absolute;inset:0;display:flex;align-items:center}
.luz{position:absolute;top:-10px;bottom:-10px;width:6px;margin-left:-3px;background:#fff;box-shadow:0 0 30px 10px rgba(255,255,255,.7),0 0 90px 30px rgba(255,160,90,.5);border-radius:3px}
.antes,.despues{position:absolute;left:0;top:-44px;font-size:26px;font-weight:800;letter-spacing:3px;color:#FF8A3D}
.karaoke{position:absolute;left:44px;right:44px;top:890px;font-size:42px;line-height:1.24;font-weight:700;color:rgba(255,255,255,.32)}
.karaoke .on{color:#fff}
.hud{position:absolute;left:44px;bottom:84px;font-size:28px;color:#9A9AA4}
.prog{position:absolute;left:44px;right:44px;bottom:44px;display:flex;gap:6px;height:8px}
.prog i{display:block;background:rgba(255,255,255,.15);border-radius:4px;overflow:hidden}.prog s{display:block;height:100%;background:linear-gradient(90deg,#FF6A33,#FFB347)}
.filas{position:absolute;left:0;right:0;top:-40px;bottom:0;display:flex;flex-direction:column;gap:22px;justify-content:center}
.fila{background:rgba(255,255,255,.08);border-radius:22px;padding:22px 28px;font-size:34px;line-height:1.3}.fila b{display:block;font-size:24px;color:#FF8A3D;margin-bottom:6px;letter-spacing:1px;text-transform:uppercase}
.pregunta{font-size:40px;font-weight:700;line-height:1.2;margin-bottom:22px}
.ops{display:flex;flex-direction:column;gap:12px}.op{border:2px solid rgba(255,255,255,.22);border-radius:18px;padding:14px 22px;font-size:30px}
.op.si{border-color:#3DDC97;background:rgba(61,220,151,.16)}.op.no{opacity:.4}
.porque{margin-top:18px;font-size:28px;color:#D4D4DA;line-height:1.3}
.ctl{display:flex;gap:10px;align-items:center;padding:10px}.ctl button{font-size:22px;padding:6px 16px;border-radius:12px;border:1px solid #444;background:#1A1A20;color:#fff;cursor:pointer}
#etq{font-size:14px;color:#9A9AA4}
`;

for (const id of quiero) {
  const [cid, lid] = id.split('/');
  const curso = COURSES.find((c) => c.id === cid);
  const leccion = curso?.lessons.find((l) => l.id === lid);
  if (!curso || !leccion) throw new Error(`No existe la lección ${id}`);
  const guion = guionDeVideo(leccion, curso.title);
  const datos = { nodes: leccion.nodes, links: leccion.links, steps: leccion.steps.map((s) => ({ hide: s.hide, focus: s.focus, flow: s.flow, state: s.state })), height: leccion.height };
  const seguro = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Video de la lección: ${leccion.title}</title><style>${CSS}</style></head><body>
<div id="marco"><div id="escena" role="img" aria-label="Video de la lección «${leccion.title}»"></div></div>
<div class="ctl"><button id="ant" aria-label="Escena anterior">⏮</button><button id="jug" aria-label="Reproducir o pausar">▶</button><button id="sig" aria-label="Escena siguiente">⏭</button><span id="etq"></span></div>
<script>${JS.replace('__GUION__', () => seguro(guion)).replace('__LECCION__', () => seguro(datos)).replace('__CURSO__', () => seguro(curso.title))}</script></body></html>`;
  const salida = join(HERE, `ejemplo-${cid}-${lid}.html`);
  writeFileSync(salida, html);
  console.log('escrito', salida, `· ${guion.escenas.length} escenas · ${guion.total} s`);
}
