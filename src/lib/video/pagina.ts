/**
 * P096: la página de un video didáctico (una sola, sin internet). Es el reproductor de la app («▶ Ver como video») y, con `modo: 'grabar'`,
 * la que el grabador recorre cuadro a cuadro para sacar el .mp4. Técnica tomada de los videos cortos que enganchan: gancho, un sujeto al
 * que cada paso le suma una capa con contador «n/N», titular, subtítulos que se leen al ritmo de la voz, una barra de luz (wipe) entre
 * versiones, «antes y después» e invitación final. Escenas: gancho, paso (con diagrama), diapositiva, tarjeta, resumen, pregunta, cierre.
 */
import { ESTILO_INICIAL, cssEstilo, type EstiloVideo } from './estilo';
import type { Diagrama, Guion } from './guion';

export type ModoPagina = 'app' | 'grabar' | 'vista';

export const CSS_VIDEO = String.raw`
*{box-sizing:border-box}html,body{margin:0;background:#0E0E10;color:#F4F4F6;font-family:var(--fuente)}
body{display:flex;flex-direction:column;align-items:center;min-height:100vh}
#marco{width:720px;height:1280px;transform-origin:top center;flex:none}
#escena{position:relative;width:720px;height:1280px;overflow:hidden;background:#0E0E10;border-radius:28px}
.fondo{position:absolute;inset:0;background:radial-gradient(90% 55% at 15% 8%,rgba(255,99,51,.34),transparent 60%),radial-gradient(80% 50% at 95% 95%,rgba(120,70,255,.30),transparent 60%),#0E0E10}
.cab{position:absolute;left:44px;right:44px;top:44px;display:flex;justify-content:space-between;align-items:center}
.tarj{display:flex;align-items:center;gap:16px;padding:14px 20px;border-radius:24px;background:rgba(255,255,255,.09);border:1px solid rgba(255,255,255,.14);max-width:470px}
.tarj .ic{width:56px;height:56px;border-radius:16px;background:var(--ac);display:grid;place-items:center;font-size:32px;flex:none}
.tarj b{display:block;font-size:28px;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:330px}.tarj small{display:block;font-size:19px;color:#9A9AA4;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:330px}
.pts2{display:flex;gap:6px;margin-top:8px}.pts2 i{width:10px;height:10px;border-radius:5px;background:rgba(255,255,255,.25)}.pts2 i.h{background:var(--ac)}
.cont{font-size:46px;color:var(--ac);letter-spacing:1px}.cont b{font-size:74px;color:#fff}
.titular{position:absolute;left:44px;right:44px;top:150px;font-size:72px;line-height:1.05;font-weight:800;letter-spacing:-1px;text-shadow:0 4px 24px rgba(0,0,0,.5)}.titular.m{font-size:58px}.titular.c{font-size:48px}
.gancho{position:absolute;left:44px;right:44px;top:130px;font-size:50px;line-height:1.14;font-weight:800;letter-spacing:-.5px}.gancho.c{font-size:42px}
.menor{position:absolute;left:44px;right:44px;top:1010px;font-size:32px;color:#B9B9C2}
.clave{color:var(--ac2)}
.diagrama{position:absolute;left:30px;right:30px;top:330px;height:540px}.diagrama.b{top:520px;height:460px}
.capa{position:absolute;inset:0;display:flex;align-items:center}
.luz{position:absolute;top:-10px;bottom:-10px;width:6px;margin-left:-3px;background:#fff;box-shadow:0 0 30px 10px rgba(255,255,255,.7),0 0 90px 30px rgba(255,160,90,.5);border-radius:3px}
.antes,.despues{position:absolute;left:0;top:-44px;font-size:26px;font-weight:800;letter-spacing:3px;color:var(--ac)}
.karaoke{position:absolute;left:44px;right:44px;top:890px;font-size:42px;line-height:1.24;font-weight:700;color:rgba(255,255,255,.32)}
.karaoke .on{color:#fff}.karaoke .k{display:inline-block;font-style:italic;font-family:Georgia,serif;color:var(--ac2);outline:3px solid var(--ac);outline-offset:2px;border-radius:6px;padding:0 6px;margin:0 2px}
.titular,.gancho{transform:translateY(calc((1 - var(--e,1)) * 70px));opacity:var(--o,1)}.diagrama,.filas{filter:blur(calc(var(--b,0) * 1px))}
.hud{position:absolute;left:44px;bottom:84px;font-size:28px;color:#9A9AA4}
.prog{position:absolute;left:44px;right:44px;bottom:44px;display:flex;gap:6px;height:8px}
.prog i{display:block;background:rgba(255,255,255,.15);border-radius:4px;overflow:hidden}.prog s{display:block;height:100%;background:linear-gradient(90deg,var(--ac),var(--ac2))}
.filas{position:absolute;left:0;right:0;top:-40px;bottom:0;display:flex;flex-direction:column;gap:22px;justify-content:center}
.fila{background:rgba(255,255,255,.08);border-radius:22px;padding:22px 28px;font-size:34px;line-height:1.3}.fila b{display:block;font-size:24px;color:var(--ac);margin-bottom:6px;letter-spacing:1px;text-transform:uppercase}
.pregunta{font-size:40px;font-weight:700;line-height:1.2;margin-bottom:22px}
.ops{display:flex;flex-direction:column;gap:12px}.op{border:2px solid rgba(255,255,255,.22);border-radius:18px;padding:14px 22px;font-size:30px}
.op.si{border-color:#3DDC97;background:rgba(61,220,151,.16)}.op.no{opacity:.4}
.porque{margin-top:18px;font-size:28px;color:#D4D4DA;line-height:1.3}
.ctl{display:flex;gap:6px;align-items:center;justify-content:center;padding:8px 6px;height:70px;width:100%}.ctl button{font-size:20px;padding:6px 12px;border-radius:12px;border:1px solid #444;background:#1A1A20;color:#fff;cursor:pointer}
#etq{font-size:11px;color:#9A9AA4;white-space:nowrap}

.grabar .ctl{display:none}.grabar #marco{margin:0 !important;transform:none !important}.grabar body,.grabar html{background:#0E0E10}
.ilus{position:absolute;left:0;right:0;top:0;width:100%;height:400px;object-fit:cover;border-radius:28px}
.abajo{position:absolute;left:44px;right:44px;top:870px}.pts{margin:0;padding-left:34px;font-size:38px;line-height:1.3;font-weight:650}.pts li{margin-bottom:14px}.pts li::marker{color:var(--ac)}
.solo{position:absolute;left:0;right:0;top:0}
.tarjeta{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;gap:30px;background:rgba(255,255,255,.08);border-radius:32px;padding:40px}
.tarjeta .q{font-size:46px;font-weight:800;line-height:1.18}.tarjeta .a{font-size:40px;line-height:1.28;color:#7BE8B4;font-weight:650}.tarjeta .cuenta{font-size:96px;font-weight:800;color:var(--ac);text-align:center}
`;

export const JS_VIDEO = String.raw`
const G = __GUION__, CURSO = __CURSO__, MODO = __MODO__, AC = __AC__, ICONO = __ICONO__, FUENTE = __FUENTE__;
const L = __LECCION__ || { nodes: [], links: [], steps: [], height: 190 };
const W = 720, H = 1280;
let starts = [], TOTAL = 0;
function recalcular() { starts = []; let acc = 0; for (const e of G.escenas) { starts.push(acc); acc += e.dur; } TOTAL = acc; }
recalcular();
window.ajustarDurs = (d, r) => { G.escenas.forEach((e, i) => { if (d[i] > 0) e.dur = d[i]; if (r && r[i] > 0) { e.revela = r[i]; if (e.despues) e.despues.en = r[i]; } }); recalcular(); };
const aviso = (m) => { const texto = JSON.stringify(m); try { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(texto); else if (window.parent && window.parent !== window) window.parent.postMessage(texto, '*'); } catch (_) {} };
const $ = (id) => document.getElementById(id);
const marco = $('marco'), escena = $('escena');
const TONO = { ok: '#3DDC97', bad: '#FF5C5C', info: '#5CA8FF', secret: '#B78CFF' };
const CV = 320;
let CH = L.height || 190;
const nodeById = Object.fromEntries(L.nodes.map((n) => [n.id, n]));
/* Cada nodo necesita sitio para su icono, su nombre y su texto chico: si los de una misma columna quedan más juntos que eso
   (en la lección caben porque son solo iconos), se estira el dibujo a lo alto para que nada se monte. */
let VB = '0 0 ' + CV + ' ' + (CH + 16);
(function () {
  const NECESITA = 74;
  let min = Infinity;
  for (const a of L.nodes) for (const b of L.nodes) if (a !== b && Math.abs(a.x - b.x) < 40 && b.y > a.y) min = Math.min(min, b.y - a.y);
  if (min < NECESITA && min > 0) {
    const f = Math.min(3, NECESITA / min);
    for (const n of L.nodes) n.y = n.y * f;
  }
  // Se enmarca solo lo que hay (nodos con sus nombres): así el dibujo crece hasta llenar el espacio en vez de quedar chico.
  if (L.nodes.length) {
    const xs = L.nodes.map((n) => n.x), ys = L.nodes.map((n) => n.y);
    const x0 = Math.min(...xs) - 58, x1 = Math.max(...xs) + 58, y0 = Math.min(...ys) - 30, y1 = Math.max(...ys) + 62;
    VB = x0 + ' ' + y0 + ' ' + (x1 - x0) + ' ' + (y1 - y0);
  }
})();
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
    if (k.label) s += '<text x="' + (a.x + b.x) / 2 + '" y="' + ((a.y + b.y) / 2 - 3) + '" font-size="9" fill="#9A9AA4" text-anchor="middle">' + esc(k.label) + '</text>';
  }
  if (st) (st.flow || []).forEach((f, i) => {
    const a = nodeById[f.from], b = nodeById[f.to];
    const p = (((tiempo * 0.45 + i * 0.28) % 1) + 1) % 1;
    const x = a.x + (b.x - a.x) * p, y = a.y + (b.y - a.y) * p, c = TONO[f.tone || 'info'];
    s += '<circle cx="' + x + '" cy="' + y + '" r="5.5" fill="' + c + '"/><circle cx="' + x + '" cy="' + y + '" r="10" fill="' + c + '" opacity=".25"/>';
    if (f.label) { const lado = Math.abs(b.x - a.x) < Math.abs(b.y - a.y); s += lado ? '<text x="' + (x + 12) + '" y="' + (y + 3) + '" font-size="9.5" font-weight="700" fill="' + c + '">' + esc(f.label) + '</text>' : '<text x="' + x + '" y="' + (y - 11) + '" font-size="9.5" font-weight="700" fill="' + c + '" text-anchor="middle">' + esc(f.label) + '</text>'; }
  });
  for (const n of L.nodes) {
    if (hide.has(n.id)) continue;
    const viva = foco.has(n.id), tenue = oscuro || (foco.size > 0 && !viva);
    s += '<g opacity="' + (tenue ? 0.38 : 1) + '"><circle cx="' + n.x + '" cy="' + n.y + '" r="19" fill="#1A1A20" stroke="' + (viva ? AC : '#3A3A44') + '" stroke-width="' + (viva ? 2.4 : 1.2) + '"/>';
    s += '<text x="' + n.x + '" y="' + (n.y + 6) + '" font-size="17" text-anchor="middle">' + n.icon + '</text>';
    s += '<text x="' + n.x + '" y="' + (n.y + 32) + '" font-size="11" font-weight="700" fill="#F4F4F6" stroke="#0E0E10" stroke-width="3.5" paint-order="stroke" text-anchor="middle">' + esc(n.label) + '</text>';
    if (textos[n.id]) s += '<text x="' + n.x + '" y="' + (n.y + 45) + '" font-size="9.5" fill="#FFB27A" stroke="#0E0E10" stroke-width="3.5" paint-order="stroke" text-anchor="middle">' + esc(textos[n.id]) + '</text>';
    s += '</g>';
  }
  return '<svg viewBox="' + VB + '" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">' + s + '</svg>';
}

/* Subtítulos que se leen al ritmo de la voz: cada palabra se enciende cuando le toca. */
function karaoke(texto, u, dur) {
  // La voz tarda más en las palabras largas y se detiene en las comas y los puntos: cada palabra pesa lo que mide (más una pausa).
  const ps = texto.split(' '), ini = 0.25, tope = Math.max(0.5, dur - 0.7 - ini);
  const peso = ps.map((p) => p.length + 1 + (/[,:;]$/.test(p) ? 2 : /[.?!]$/.test(p) ? 4 : 0));
  const suma = peso.reduce((a, b) => a + b, 0) || 1;
  // La palabra clave (la más larga, de 6 letras o más) sale enmarcada y en cursiva, con un pequeño rebote al encenderse.
  let clave = -1, mayor = 5;
  ps.forEach((p, i) => { const n = p.replace(/[^\p{L}\d]/gu, '').length; if (n > mayor) { mayor = n; clave = i; } });
  let acc = 0;
  return ps.map((p, i) => {
    const desde = acc; acc += peso[i];
    const llega = ini + (desde / suma) * tope, on = u >= llega;
    if (i === clave && on) return '<span class="on k" style="transform:scale(' + (1 + 0.3 * (1 - suave((u - llega) / 0.3))) + ')">' + esc(p) + '</span>';
    return '<span class="' + (on ? 'on' : '') + '">' + esc(p) + '</span>';
  }).join(' ');
}
const suave = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
/* Entrada con rebote (frena, se pasa un poco y se asienta), no lineal. */
const rebote = (x) => { x = Math.min(1, Math.max(0, x)); const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

let ultimaEscena = -1;
function pintar(t) {
  t = Math.min(Math.max(0, t), TOTAL - 0.01);
  let i = starts.length - 1; while (starts[i] > t) i--;
  const e = G.escenas[i], u = t - starts[i];
  if (i !== ultimaEscena) { ultimaEscena = i; aviso({ tipo: 'escena', i, narracion: e.narracion, despues: e.despues || null }); }
  let cab = '', tit = '', sub = '', cuerpo = '', hud = '';
  const ultimo = L.steps.length - 1;
  if (e.kind === 'gancho') {
    tit = '<div class="gancho' + (e.pregunta.length > 90 ? ' c' : '') + '">' + esc(e.pregunta) + '</div>';
    sub = '<div class="menor">' + esc(e.titulo) + '</div>';
    cuerpo = L.steps.length ? '<div class="antes">ANTES</div>' + diagrama(-1, t, { antes: true }) : '';
    hud = L.steps.length ? 'Un minuto para entenderlo' : '';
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
  } else if (e.kind === 'diapositiva') {
    cab = '<div class="cont"><b>' + e.n + '</b>/' + e.de + '</div>';
    tit = '<div class="titular' + (e.titulo.length > 26 ? ' c' : e.titulo.length > 16 ? ' m' : '') + '">' + esc(e.titulo) + '</div>';
    const vistos = Math.min(e.puntos.length, 1 + Math.floor((u / Math.max(1, e.dur - 0.8)) * e.puntos.length));
    const lista = '<ul class="pts">' + e.puntos.slice(0, vistos).map((p, k) => '<li style="opacity:' + suave((u - (k * Math.max(1, e.dur - 0.8)) / e.puntos.length) / 0.4) + '">' + esc(p) + '</li>').join('') + '</ul>';
    if (e.imagen) { cuerpo = '<img class="ilus" src="' + esc(e.imagen) + '" alt="">'; sub = '<div class="abajo">' + lista + '</div>'; }
    else cuerpo = '<div class="solo">' + lista + '</div>';
  } else if (e.kind === 'tarjeta') {
    cab = '<div class="cont"><b>' + e.n + '</b>/' + e.de + '</div>';
    const ver = u >= e.revela;
    tit = '<div class="titular m">' + (ver ? 'Respuesta' : 'Pregunta') + '</div>';
    const resto = Math.max(0, e.revela - u), total = Math.max(0.1, e.revela - Math.max(0, e.revela - 6));
    cuerpo = '<div class="tarjeta"><div class="q">' + esc(e.q) + '</div>' + (ver ? '<div class="a">' + esc(e.a) + '</div>' : '<div class="cuenta">' + (resto > 0 && u > e.revela - 6 ? Math.ceil(resto) : '🤔') + '</div>') + '</div>';
    hud = ver ? 'Compara con lo que pensaste' : 'Piénsalo antes de que aparezca';
  } else {
    cab = '<div class="cont">📌</div>';
    tit = '<div class="titular m">En resumen</div>';
    const pts = e.puntos && e.puntos.length ? e.puntos : [e.texto];
    cuerpo = '<div class="filas">' + pts.map((p, k) => '<div class="fila" style="opacity:' + suave((u - k * Math.min(1.6, e.dur / (pts.length + 1))) / 0.5) + '">' + esc(p) + '</div>').join('') + '</div>';
    sub = '<div class="menor">' + esc(e.texto) + '</div>';
    hud = 'PyroHorns';
  }
  const dots = (e.n && e.de && e.de <= 10) ? '<div class="pts2">' + Array.from({ length: e.de }, (_, k) => '<i class="' + (k < e.n ? 'h' : '') + '"></i>').join('') + '</div>' : '';
  escena.style.setProperty('--e', rebote(u / 0.55)); escena.style.setProperty('--o', suave(u / 0.3)); escena.style.setProperty('--b', (1 - suave(u / 0.4)) * 16);
  escena.innerHTML =
    '<div class="fondo"></div><div class="cab"><div class="tarj"><span class="ic">' + esc(ICONO) + '</span><span><b>' + esc(CURSO || 'PyroHorns') + '</b><small>' + esc(FUENTE) + '</small>' + dots + '</span></div>' + cab + '</div>' + tit +
    '<div class="diagrama' + (e.kind === 'gancho' ? ' b' : '') + '">' + cuerpo + '</div>' + sub +
    '<div class="hud">' + esc(hud) + '</div><div class="prog">' + G.escenas.map((x, k) => '<i class="' + (k < i ? 'h' : k === i ? 'a' : '') + '" style="flex:' + x.dur + '"><s style="width:' + (k < i ? 100 : k === i ? (u / x.dur) * 100 : 0) + '%"></s></i>').join('') + '</div>';
  $('etq').textContent = (i + 1) + '/' + G.escenas.length + ' · ' + t.toFixed(1) + ' s de ' + TOTAL.toFixed(0) + ' s';
}

/* Reproductor */
let t = 0, jugando = false, ultimoT = 0;
const congelado = /t=([\d.]+)/.exec(location.hash);
function ajustar() {
  // El visor del teléfono cambia de tamaño después de cargar (la hoja se abre con animación): se mide el de ahora, no el de la carga.
  const ancho = document.documentElement.clientWidth || innerWidth, alto = window.innerHeight || document.documentElement.clientHeight;
  if (!ancho || !alto) return;
  const k = Math.min(ancho / W, (alto - (MODO === 'grabar' ? 0 : 70)) / H);
  marco.style.transform = 'scale(' + k + ')'; marco.style.margin = '0 ' + ((W * k - W) / 2) + 'px ' + (H * k - H) + 'px';
}
addEventListener('resize', ajustar); addEventListener('orientationchange', ajustar);
if (window.visualViewport) visualViewport.addEventListener('resize', ajustar);
if (window.ResizeObserver) new ResizeObserver(ajustar).observe(document.documentElement);
ajustar(); [50, 200, 600, 1500].forEach((ms) => setTimeout(ajustar, ms));
function tic(now) { if (jugando) { t += Math.min(0.05, (now - ultimoT) / 1000); if (t >= TOTAL) { t = TOTAL - 0.01; pintar(t); jugar(false); aviso({ tipo: 'fin' }); } else pintar(t); } ultimoT = now; requestAnimationFrame(tic); }
const jugar = (v) => { jugando = v; if (v) ultimaEscena = -1; if ($('jug')) $('jug').textContent = v ? '⏸' : '▶'; aviso({ tipo: 'estado', jugando: v }); };
const ir = (x) => { t = Math.min(Math.max(0, x), TOTAL - 0.01); ultimaEscena = -1; pintar(t); };
window.cuadro = (x) => { t = x; pintar(x); };
window.jugar = jugar; window.ir = ir; window.total = () => TOTAL;
if ($('jug')) {
  $('jug').onclick = () => { if (!jugando && t >= TOTAL - 0.05) ir(0); jugar(!jugando); };
  $('ant').onclick = () => { const k = starts.findIndex((s) => s > t - 0.5); ir(starts[Math.max(0, k - 1)] || 0); };
  $('sig').onclick = () => { const k = starts.findIndex((s) => s > t); ir(k < 0 ? 0 : starts[k]); };
}
if (MODO === 'grabar') document.body.className = 'grabar';
if (congelado) { t = parseFloat(congelado[1]); pintar(t); } else { pintar(0); if (MODO === 'app') jugar(true); }
requestAnimationFrame(tic);
`;

const seguro = (o: unknown): string => JSON.stringify(o).replace(/</g, '\\u003c');
const escapar = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/** La página del video. `app`: reproduce sola y avisa a la app de cada escena (para leerla en voz alta); `grabar`: sin controles, la recorre el grabador; `vista`: reproductor suelto. */
export function paginaVideo(o: { guion: Guion; diagrama?: Diagrama | null; modo: ModoPagina; titulo: string; estilo?: EstiloVideo }): string {
  const estilo = o.estilo ?? ESTILO_INICIAL;
  const script = JS_VIDEO.replace('__GUION__', () => seguro(o.guion))
    .replace('__CURSO__', () => seguro(o.guion.rotulo ?? ''))
    .replace('__MODO__', () => seguro(o.modo))
    .replace('__AC__', () => seguro(estilo.acento))
    .replace('__ICONO__', () => seguro(estilo.icono))
    .replace('__FUENTE__', () => seguro(o.guion.fuente ?? 'PyroHorns'))
    .replace('__LECCION__', () => seguro(o.diagrama ?? null));
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapar(o.titulo)}</title><style>${cssEstilo(estilo)}${CSS_VIDEO}</style></head><body>
<div id="marco"><div id="escena" role="img" aria-label="${escapar(o.titulo)}"></div></div>
<div class="ctl"><button id="ant" aria-label="Escena anterior">⏮</button><button id="jug" aria-label="Reproducir o pausar">▶</button><button id="sig" aria-label="Escena siguiente">⏭</button><span id="etq"></span></div>
<script>${script}</script></body></html>`;
}
