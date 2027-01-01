// Figura isométrica interactiva «La mesa de estudio de PyroHorns» (P094), hecha con la habilidad anatomy (MIT).
// Uso:  node docs/figuras/materia/build.mjs [--light]     (ANATOMY_DIR = carpeta de la habilidad; por defecto ~/.claude/skills/anatomy)
// Escribe materia-de-estudio.html (o -light.html) junto a este archivo. Todas las cifras salen de datos.json (copiado del código de la app).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { homedir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const ANATOMY = process.env.ANATOMY_DIR || join(homedir(), ".claude/skills/anatomy");
const k = await import(pathToFileURL(join(ANATOMY, "kit/iso-kit.mjs")).href);
const { kitScript } = await import(pathToFileURL(join(ANATOMY, "scripts/inline-kit.mjs")).href);
const DATA = JSON.parse(readFileSync(join(HERE, "datos.json"), "utf8"));
const theme = process.argv.includes("--light") ? "light" : "dark";

const WIDTH = 820;
const HEIGHT = 430;

// ---------- El mundo: una mesa larga con ocho estaciones (una por apartado de estudio) ----------
const PLATE = { x: -300, y: -150, w: 600, d: 300, r: 10 };
const PLATE_H = 12;
const FOOT_H = 5;
const COLS = [-225, -85, 55, 195];
const ROWS = [-62, 78];
const CELL = (c, r) => [COLS[c], ROWS[r]];

const P = k.fitProjection([...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [-225, -62, 86], [-85, 78, 70], [55, -62, 66], [195, -62, 52]], WIDTH, HEIGHT, { pad: 18, azimuth: 36 });
const at = (p) => k.iso(p, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const seg = (a, b) => k.segment(a, b, P);
const slab = (plan, z, h, steps = 3, bevel = 0.5) => k.slabOf(plan, z, h, P, steps, bevel);
const box = (x, y, w, d, z, h, style, steps = 2, bevel = 0.4) => S(slab({ x, y, w, d, r: 1 }, z, h, steps, bevel), style);
const mv = (name, i, inner) => `<g data-mv="${name}" data-i="${i}">${inner}</g>`;
const station = (i, inner) => `<g data-station="${i}">${inner}</g>`;
const screws = (pts, z) => D(pts.map(([x, y]) => at([x, y, z])), { size: 0.42 });

// ---------- La mesa ----------
function table() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  const feet = [...k.corners(PLATE, 22)].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
  for (const [x, y] of feet) {
    out.push(S(k.cylinder(x, y, 8, -PLATE_H - FOOT_H, 1.8, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 6.2, -PLATE_H - FOOT_H + 1.8, FOOT_H - 1.8, P, 28), { tone: "mid" }));
  }
  out.push(S(slab(PLATE, -PLATE_H, PLATE_H, 8, 1.6), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: "lo" }));
  const sc = k.corners(PLATE, 11);
  out.push(L(sc.map(([x, y]) => k.ring(x, y, 2.3, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(screws(sc, 0));
  // Regla a lo largo del borde delantero (cada marca, 10 unidades; una mayor cada 50).
  const strip = { x: PLATE.x + 20, y: PLATE.y + PLATE.d - 17, w: PLATE.w - 40, d: 8, r: 1 };
  out.push(S(slab(strip, 0, 0.6, 3, 0), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(strip.x + 4, strip.x + strip.w - 4, 10, 5, strip.y + 0.8, 0.6, [2, 3.8], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(D([at([strip.x + 2, strip.y + 4, 0.6]), at([strip.x + strip.w - 2, strip.y + 4, 0.6])], { size: 0.45 }));
  // Placa con tres líneas.
  const plate = { x: PLATE.x + PLATE.w - 64, y: PLATE.y + 12, w: 44, d: 13, r: 2 };
  out.push(S(slab(plate, 0, 1.2, 3, 0.3), { tone: "lo", crease: "none" }));
  for (const dy of [3.2, 6.5, 9.8]) out.push(L(k.lineOnTop([plate.x + 5, plate.y + dy], [plate.x + plate.w - (dy > 9 ? 16 : 6), plate.y + dy], 1.2, P), { tone: "faint", free: true }));
  // Las ocho marcas de estación grabadas en el tablero: cada una se enciende con su estación.
  for (let i = 0; i < 8; i++) {
    const [cx, cy] = CELL(i % 4, Math.floor(i / 4));
    const pad = { x: cx - 62, y: cy - 50, w: 124, d: 100, r: 5 };
    out.push(`<path data-pad="${i}" class="iso-line" data-tone="faint" d="${k.planOutline(pad, 0.1, P, 4)}"/>`);
  }
  return out.join("");
}

// ---------- 1 · Cuadernos: una carpeta de anillas con cuatro pestañas ----------
function cuadernos() {
  const [cx, cy] = CELL(0, 0);
  const out = [];
  out.push(box(cx - 48, cy - 38, 96, 76, 0, 5, { tone: "mid" }, 4, 0.8));
  out.push(L(k.planOutline(k.insetPlan({ x: cx - 48, y: cy - 38, w: 96, d: 76, r: 1 }, 4), 5, P, 3), { tone: "faint" }));
  out.push(box(cx - 42, cy - 32, 86, 64, 5, 5, { tone: "mid" }, 3, 0.7)); // tapa trasera
  // Hojas (el bloque de papel) con las líneas de escritura.
  out.push(S(slab({ x: cx - 38, y: cy - 28, w: 78, d: 56, r: 1.5 }, 10, 10, 3, 0.5), { tone: "hi", className: "acc" }));
  for (let r = 0; r < 7; r++) out.push(L(k.lineOnTop([cx - 22, cy - 22 + r * 7], [cx + 30 - (r % 3) * 6, cy - 22 + r * 7], 20, P), { tone: "faint", free: true }));
  // Las tres anillas a lo largo del lomo.
  for (const dy of [-19, 0, 19]) {
    out.push(S(k.cylinder(cx - 40, cy + dy, 2.7, 5, 17, P, 20), { tone: "lo", crease: "none" }));
    out.push(S(k.cylinder(cx - 40, cy + dy, 3.2, 22, 1.4, P, 20), { tone: "mid" }));
  }
  // Las cuatro pestañas de la app: Fuentes, Chat, Notas y Estudio, escalonadas en el borde.
  DATA.cuadernos.pestanas.forEach((_, i) => {
    out.push(mv("tab", i, S(slab({ x: cx + 37, y: cy - 26 + i * 14, w: 12, d: 11, r: 1.6 }, 12.2, 2.2, 3, 0.3), { tone: "hi" }) + L(k.lineOnTop([cx + 41, cy - 22 + i * 14], [cx + 47, cy - 22 + i * 14], 14.4, P), { tone: "lo", free: true })));
  });
  out.push(screws([[cx - 37, cy - 29], [cx + 40, cy - 29], [cx - 37, cy + 29], [cx + 40, cy + 29]], 10));
  return station(0, out.join(""));
}

// ---------- 2 · Herramientas de estudio: un tablero con una tarjeta por herramienta (16) ----------
function estudio() {
  const [cx, cy] = CELL(1, 0);
  const out = [];
  out.push(box(cx - 50, cy - 12, 100, 24, 0, 4, { tone: "mid" }, 3, 0.7));
  out.push(box(cx - 47, cy - 4, 94, 5, 4, 58, { tone: "mid" }, 2, 0.6));
  out.push(L(k.planOutline(k.insetPlan({ x: cx - 47, y: cy - 4, w: 94, d: 5, r: 1 }, 1), 62, P, 2), { tone: "faint" }));
  const tools = DATA.estudio.length; // 16: una columna de 4 × 4
  const cols = 4, rows = 4;
  const gx = (c) => cx - 33 + c * 22;
  const gz = (r) => 48 - r * 13;
  const pegs = [], cards = [];
  for (let n = 0; n < tools; n++) {
    const c = n % cols, r = Math.floor(n / cols);
    pegs.push([gx(c), cy + 1, gz(r) + 7]);
  }
  // Agujeros del tablero (una rejilla fina) y clavijas.
  const holes = [];
  for (let c = 0; c < 9; c++) for (let r = 0; r < 5; r++) holes.push(at([cx - 43 + c * 10.75, cy + 1, 8 + r * 13]));
  out.push(D(holes, { size: 0.32, tone: "lo" }));
  for (let n = 0; n < tools; n++) {
    const [x, y, z] = pegs[n];
    out.push(box(x - 1, y, 2, 6, z - 1, 2, { tone: "lo", crease: "none" }, 1, 0));
    cards.push(mv("card", n, S(slab({ x: x - 8, y: y + 6, w: 16, d: 2, r: 0.7 }, z - 10, 11, 2, 0.3), { tone: "hi", className: "acc" }) + L(k.segment([x - 5, y + 8, z - 3], [x + 5, y + 8, z - 3], P), { tone: "lo", free: true }) + L(k.segment([x - 5, y + 8, z - 6], [x + 2, y + 8, z - 6], P), { tone: "faint", free: true })));
  }
  out.push(...cards);
  return station(1, out.join(""));
}

// ---------- 3 · Mis documentos: un fichero con cajones (las bibliotecas) ----------
function documentos() {
  const [cx, cy] = CELL(2, 0);
  const out = [];
  out.push(box(cx - 44, cy - 27, 88, 54, 0, 58, { tone: "mid" }, 3, 0.9));
  out.push(box(cx - 46, cy - 29, 92, 58, 58, 4, { tone: "mid" }, 3, 0.7));
  const front = cy + 27;
  const drawers = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
    const x = cx - 40 + c * 27, z = 3 + r * 13.6, n = r * 3 + c;
    const fr = S(slab({ x, y: front, w: 25, d: 1.8, r: 0.7 }, z, 11.6, 2, 0.3), { tone: "hi", className: "acc" });
    const grip = L(seg([x + 8, front + 1.8, z + 6.2], [x + 17, front + 1.8, z + 6.2]), { tone: "mid" }) + D([at([x + 8, front + 1.8, z + 6.2]), at([x + 17, front + 1.8, z + 6.2])], { size: 0.5, tone: "mid" });
    const tag = L(k.segment([x + 6, front + 1.8, z + 9.6], [x + 19, front + 1.8, z + 9.6], P) + k.segment([x + 6, front + 1.8, z + 8.2], [x + 19, front + 1.8, z + 8.2], P), { tone: "faint", free: true });
    drawers.push(mv("drawer", n, fr + grip + tag));
  }
  out.push(...drawers);
  // La cara derecha: dos columnas de cajones fijos (solo su frente, sin moverse) y el portaetiquetas de cada uno.
  const side = cx + 44;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) {
    const y = cy - 24 + c * 25, z = 3 + r * 13.6;
    out.push(S(slab({ x: side, y, w: 1.8, d: 23, r: 0.7 }, z, 11.6, 2, 0.3), { tone: "hi" }));
    out.push(L(seg([side + 1.8, y + 6, z + 6.2], [side + 1.8, y + 17, z + 6.2]), { tone: "mid" }));
    out.push(D([at([side + 1.8, y + 6, z + 6.2]), at([side + 1.8, y + 17, z + 6.2])], { size: 0.5, tone: "mid" }));
    out.push(L(seg([side + 1.8, y + 5, z + 9.6], [side + 1.8, y + 18, z + 9.6]), { tone: "faint", free: true }));
  }
  out.push(L(k.planOutline(k.insetPlan({ x: cx - 44, y: cy - 27, w: 88, d: 54, r: 1 }, 3), 62, P, 3), { tone: "faint" }));
  return station(2, out.join(""));
}

// ---------- 4 · Material abierto: una repisa con sus cuatro volúmenes ----------
function material() {
  const [cx, cy] = CELL(3, 0);
  const out = [];
  out.push(box(cx - 42, cy - 15, 84, 30, 0, 4, { tone: "mid" }, 3, 0.7));
  out.push(box(cx - 42, cy - 15, 84, 3.5, 4, 42, { tone: "lo" }, 2, 0.4));
  out.push(box(cx - 42, cy - 15, 4.5, 30, 4, 42, { tone: "mid" }, 2, 0.5));
  out.push(box(cx + 37.5, cy - 15, 4.5, 30, 4, 42, { tone: "mid" }, 2, 0.5));
  out.push(box(cx - 42, cy - 15, 84, 30, 46, 3.5, { tone: "mid" }, 3, 0.6));
  const widths = [14, 17, 15, 13], heights = [33, 37, 30, 35], gaps = 5;
  let x = cx - 33;
  widths.forEach((w, i) => {
    const h = heights[i];
    out.push(mv("book", i, S(slab({ x, y: cy - 8, w, d: 19, r: 1 }, 4, h, 3, 0.5), { tone: "hi", className: "acc" }) +
      L(seg([x + 2, cy + 11, 4 + h - 6], [x + w - 2, cy + 11, 4 + h - 6]) + seg([x + 2, cy + 11, 4 + h - 9], [x + w - 2, cy + 11, 4 + h - 9]) + seg([x + 2, cy + 11, 10], [x + w - 2, cy + 11, 10]), { tone: "lo", free: true })));
    x += w + gaps;
  });
  out.push(screws([[cx - 39, cy - 12], [cx + 39, cy - 12]], 49.5));
  return station(3, out.join(""));
}

// ---------- 5 · Materia desde Drive: una bandeja con carpetas y un candado (solo lectura) ----------
function drive() {
  const [cx, cy] = CELL(0, 1);
  const out = [];
  out.push(box(cx - 50, cy - 34, 100, 68, 0, 7, { tone: "mid" }, 5, 0.9));
  out.push(L(k.planOutline(k.insetPlan({ x: cx - 50, y: cy - 34, w: 100, d: 68, r: 1 }, 5), 7, P, 4), { tone: "faint" }));
  [0, 1, 2].forEach((i) => {
    const plan = { x: cx - 40 + i * 2, y: cy - 24 + i * 3, w: 56, d: 42, r: 2 };
    out.push(mv("folder", i, S(slab(plan, 7 + i * 3.2, 3, 3, 0.4), { tone: "hi", className: i === 2 ? "acc" : undefined }) +
      S(slab({ x: plan.x + 6 + i * 12, y: plan.y - 5, w: 15, d: 5, r: 1.2 }, 7 + i * 3.2, 3, 2, 0.2), { tone: "hi" })));
  });
  // El candado, cerrado: el material de Drive solo se lee. Primero el cuerpo y encima el arco.
  const lx = cx + 24, ly = cy + 4;
  out.push(S(slab({ x: lx - 12, y: ly - 3, w: 24, d: 18, r: 3.5 }, 7, 16, 4, 0.7), { tone: "hi", className: "acc" }));
  out.push(S(k.cylinder(lx - 6, ly + 6, 2.1, 23, 9, P, 16), { tone: "mid", crease: "none" }));
  out.push(S(k.cylinder(lx + 6, ly + 6, 2.1, 23, 9, P, 16), { tone: "mid", crease: "none" }));
  out.push(S(slab({ x: lx - 8.4, y: ly + 3.9, w: 16.8, d: 4.2, r: 2.1 }, 32, 3.2, 3, 0.3), { tone: "mid" }));
  out.push(D([at([lx, ly + 6, 23])], { size: 0.9, tone: "lo" }));
  out.push(L(k.segment([lx, ly + 15, 14], [lx, ly + 15, 19], P), { tone: "lo", free: true }));
  return station(4, out.join(""));
}

// ---------- 6 · Ciberseguridad: la malla (20 bimestres) y la caja de tarjetas de repaso ----------
function ciber() {
  const [cx0, cy] = CELL(1, 1);
  const cx = cx0 - 16;
  const out = [];
  const cols = 5, rows = 4;
  const cw = 15, ch = 11.6, wall = 2;
  const W = cols * cw + (cols + 1) * wall, H = rows * ch + (rows + 1) * wall, dd = 24;
  const x0 = cx - W / 2, y0 = cy - dd / 2;
  out.push(box(x0, y0, W, 4, 0, H, { tone: "lo" }, 2, 0.4));
  for (let r = 0; r <= rows; r++) out.push(box(x0, y0, W, dd, r * (ch + wall), wall, { tone: "mid" }, 2, 0.3));
  // Una ficha por bimestre; los puntos de cada ficha son sus asignaturas (49 en total).
  const cards = [];
  for (let b = 0; b < cols * rows; b++) {
    const c = b % cols, r = rows - 1 - Math.floor(b / cols);
    const x = x0 + wall + c * (cw + wall) + 2.2, z = wall + r * (ch + wall) + (ch - 0.0) * 0;
    const n = DATA.ciber.bimestres[b];
    cards.push(mv("bim", b, S(slab({ x, y: y0 + 6, w: cw - 4.4, d: 2.2, r: 0.6 }, z, ch - 2.6, 2, 0.25), { tone: "hi", className: "acc" }) +
      D(Array.from({ length: n }, (_, j) => at([x + 2 + j * 3.2, y0 + 8.2, z + ch - 5.4])), { size: 0.42, tone: "lo" })));
  }
  for (let c = 0; c <= cols; c++) out.push(box(x0 + c * (cw + wall), y0, wall, dd, 0, H, { tone: "mid" }, 2, 0.3));
  out.push(...cards);
  // La caja de tarjetas de repaso: tres mazos (14, 8 y 6 = 28).
  const bx = cx0 + 42, by = cy - 17;
  out.push(box(bx, by, 34, 34, 0, 13, { tone: "mid" }, 3, 0.6));
  out.push(L(k.planOutline(k.insetPlan({ x: bx, y: by, w: 34, d: 34, r: 1 }, 3), 13, P, 3), { tone: "faint" }));
  const decks = Object.values(DATA.ciber.mazos);
  decks.forEach((n, i) => {
    out.push(mv("deck", i, S(slab({ x: bx + 4 + i * 9.5, y: by + 4, w: 8, d: 26, r: 0.8 }, 13, 0.55 * n, 2, 0.2), { tone: "hi", className: i === 0 ? "acc" : undefined })));
  });
  return station(5, out.join(""));
}

// ---------- 7 · Aprender informática: seis cursos (60 lecciones; cada marca del lomo es una lección) ----------
function aprender() {
  const [cx, cy] = CELL(2, 1);
  const out = [];
  out.push(box(cx - 46, cy - 14, 92, 30, 0, 4, { tone: "mid" }, 3, 0.7));
  out.push(box(cx - 46, cy - 14, 92, 3.5, 4, 52, { tone: "lo" }, 2, 0.4));
  out.push(box(cx - 46, cy - 14, 4.5, 30, 4, 52, { tone: "mid" }, 2, 0.5));
  out.push(box(cx + 41.5, cy - 14, 4.5, 30, 4, 52, { tone: "mid" }, 2, 0.5));
  DATA.aprender.forEach((c, i) => {
    // Un libro más alto cuantas más lecciones tiene (cada marca del lomo es una lección).
    const w = 10.4, x = cx - 39 + i * 13.2, h = 10 + c.lecciones * 2.6;
    const ticks = Array.from({ length: c.lecciones }, (_, j) => seg([x + 1.6, cy + 13.2, 8 + j * ((h - 10) / c.lecciones)], [x + w - 1.6, cy + 13.2, 8 + j * ((h - 10) / c.lecciones)])).join("");
    out.push(mv("curso", i, S(slab({ x, y: cy - 8, w, d: 21, r: 0.9 }, 4, h, 3, 0.4), { tone: "hi", className: "acc" }) + L(ticks, { tone: "lo", free: true })));
  });
  return station(6, out.join(""));
}

// ---------- 8 · Bandit: un dial de combinación con 34 marcas (niveles 0 a 33) ----------
const DIAL = (() => { const [cx, cy] = CELL(3, 1); return { x: cx + 4, y: cy + 8, r: 31, z: 9, h: 8 }; })();
const bandit = () => {
  const [cx, cy] = CELL(3, 1);
  const out = [];
  const n = DATA.bandit.niveles;
  out.push(box(cx - 50, cy - 40, 100, 86, 0, 9, { tone: "mid" }, 5, 0.9));
  out.push(L(k.planOutline(k.insetPlan({ x: cx - 50, y: cy - 40, w: 100, d: 86, r: 1 }, 5), 9, P, 4), { tone: "faint" }));
  // La pantalla de terminal, de pie detrás del dial: líneas de texto y el cursor.
  out.push(box(cx - 40, cy - 36, 80, 7, 9, 34, { tone: "mid" }, 2, 0.5));
  out.push(box(cx - 36, cy - 29, 72, 1.2, 12, 26, { tone: "lo", crease: "none" }, 1, 0));
  for (let r = 0; r < 4; r++) out.push(L(seg([cx - 32, cy - 27.6, 32 - r * 6], [cx - 32 + [38, 52, 26, 44][r], cy - 27.6, 32 - r * 6]), { tone: "faint", free: true }));
  out.push(S(slab({ x: cx - 32, y: cy - 29.2, w: 4, d: 1, r: 0.3 }, 14.5, 3, 1, 0), { tone: "hi", className: "acc" }));
  // El dial.
  out.push(S(k.cylinder(DIAL.x, DIAL.y, DIAL.r, DIAL.z, DIAL.h, P, 72, 0.8), { tone: "hi", crease: "lo" }));
  out.push(L(k.knurl(DIAL.x, DIAL.y, DIAL.r, DIAL.z + DIAL.h - 3.6, DIAL.z + DIAL.h, 96, P, 0.3), { tone: "lo" }));
  out.push(L(k.sideArc(DIAL.x, DIAL.y, DIAL.r, DIAL.z + DIAL.h - 3.6, P, 40), { tone: "faint" }));
  out.push(L(k.ring(DIAL.x, DIAL.y, DIAL.r - 2.4, DIAL.z + DIAL.h, P, 72), { tone: "lo" }));
  const ticks = k.radialTicks(DIAL.x, DIAL.y, DIAL.r - 3, n, 5, DIAL.z + DIAL.h, [1.4, 3], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(S(k.cylinder(DIAL.x, DIAL.y, 4.6, DIAL.z + DIAL.h, 3, P, 24, 0.4), { tone: "mid", className: "acc" }));
  out.push(`<path data-needle class="iso-line" data-tone="lit" data-free="start" d="${needleAt(0)}" style="stroke-width:1.2"/>`);
  return station(7, out.join(""));
};
function needleAt(level) {
  const a = (level / DATA.bandit.niveles) * Math.PI * 2;
  const top = DIAL.z + DIAL.h + 3;
  const { x, y, r } = DIAL;
  return k.lineOnTop([x - Math.sin(a) * 2, y + Math.cos(a) * 2], [x + Math.sin(a) * (r - 6), y - Math.cos(a) * (r - 6)], top + 0.2, P);
}

// ---------- Orden de pintado: del fondo al frente ----------
const built = [cuadernos(), estudio(), documentos(), material(), drive(), ciber(), aprender(), bandit()];
const centres = [CELL(0, 0), CELL(1, 0), CELL(2, 0), CELL(3, 0), CELL(0, 1), CELL(1, 1), CELL(2, 1), CELL(3, 1)];
const order = built.map((_, i) => i).sort((a, b) => k.depthOf([...centres[a], 0], P) - k.depthOf([...centres[b], 0], P));

const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label:
    "Una mesa de estudio con ocho estaciones, una por cada apartado de estudio de PyroHorns: una carpeta de anillas con cuatro pestañas (Cuadernos), un tablero con dieciséis tarjetas (herramientas de estudio), un fichero con cajones (Mis documentos), una repisa con cuatro libros (Material abierto), una bandeja con candado (Materia desde Drive), una malla de veinte casillas con una caja de tarjetas (Ciberseguridad), seis libros con sesenta lecciones en total (Aprender informática) y un dial de treinta y cuatro marcas (Bandit).",
  body: [table(), ...order.map((i) => built[i])],
});

// ---------- Lo que se mueve ----------
const NAMES = ["Cuadernos", "Herramientas de estudio", "Mis documentos", "Material abierto", "Materia desde Drive", "Ciberseguridad", "Aprender informática", "Bandit"];
const live = `
const P = ${JSON.stringify(P)};
const DATA = ${JSON.stringify(DATA)};
const NAMES = ${JSON.stringify(NAMES)};
const DIAL = ${JSON.stringify(DIAL)};
const CENTRES = ${JSON.stringify(centres)};
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const readout = document.querySelector("[data-readout]");
const detailEl = document.querySelector("[data-detail]");
const chips = [...document.querySelectorAll("[data-chip]")];
const still = matchMedia("(prefers-reduced-motion: reduce)");
const groups = [...svg.querySelectorAll("[data-station]")].sort((a, b) => a.dataset.station - b.dataset.station);
const pads = [...svg.querySelectorAll("[data-pad]")].sort((a, b) => a.dataset.pad - b.dataset.pad);
const needle = svg.querySelector("[data-needle]");
const part = (name) => [...svg.querySelectorAll('[data-mv="' + name + '"]')].sort((a, b) => a.dataset.i - b.dataset.i);
const MV = { tab: part("tab"), card: part("card"), drawer: part("drawer"), book: part("book"), folder: part("folder"), bim: part("bim"), deck: part("deck"), curso: part("curso") };
const needleAt = ${needleAt.toString().replace(/k\.lineOnTop/g, "lineOnTop")};
const vals = {};
const ease = (key, target, dt, tau = 0.16) => { const v = vals[key] ?? 0; const next = still.matches ? target : v + (target - v) * (1 - Math.exp(-dt / tau)); vals[key] = Math.abs(target - next) < 0.002 ? target : next; return vals[key]; };
let sel = 0, clock = 0, touring = !still.matches, frame = 0, last = 0, visible = false, idleTimer = 0, level = 0, text = "";
const stepBy = (t, every, n) => Math.floor(t / every) % n;
function info(i, t) {
  if (i === 0) { const n = stepBy(t, 1.1, 4); return ["Cuadernos · " + DATA.cuadernos.pestanas[n], "4 pestañas: Fuentes, Chat, Notas y Estudio. Pregunta a tus fuentes y estudia con ellas.", n]; }
  if (i === 1) { const n = stepBy(t, 0.6, 16); return ["Estudio · " + (n + 1) + " de 16", DATA.estudio[n].label + ": una de las 16 herramientas que el cuaderno arma con tus fuentes.", n]; }
  if (i === 2) { const n = stepBy(t, 1.3, 12); return ["Mis documentos", "Tus bibliotecas se indexan página a página y se buscan al preguntar; la cita dice la página.", n]; }
  if (i === 3) { const n = stepBy(t, 1.4, 4); return ["Material abierto · " + (n + 1) + " de 4", DATA.materialAbierto[n] + ". Cursos y guías libres para tus cuadernos.", n]; }
  if (i === 4) return ["Materia desde Drive", "Tu carpeta de Google Drive, en solo lectura, y el material extra aparte.", stepBy(t, 1, 3)];
  if (i === 5) { const n = stepBy(t, 0.5, 20); return ["Ciberseguridad · bimestre " + (n + 1), DATA.ciber.bimestres[n] + " asignaturas este bimestre; " + DATA.ciber.asignaturas + " en 20 bimestres, con modo estudio y 28 tarjetas de repaso.", n]; }
  if (i === 6) { const n = stepBy(t, 1.3, 6); const c = DATA.aprender[n]; return ["Aprender · curso " + (n + 1) + " de 6", c.titulo + ": " + c.lecciones + " lecciones con diagramas y simuladores (" + DATA.aprender.reduce((s, x) => s + x.lecciones, 0) + " en total).", n]; }
  const n = stepBy(t, 0.32, DATA.bandit.niveles); return ["Bandit · nivel " + (DATA.bandit.primero + n), "Juego gratis de OverTheWire para aprender la terminal: " + DATA.bandit.niveles + " niveles, del " + DATA.bandit.primero + " al " + DATA.bandit.ultimo + ".", n];
}
function draw(dt) {
  const [message, detail, n] = info(sel, clock);
  groups.forEach((g, i) => {
    const on = sel === i ? 1 : 0;
    const lift = ease("lift" + i, on, dt, 0.18);
    g.setAttribute("transform", translateAlong(P, [0, 0, lift * 7]));
    g.querySelectorAll(".acc").forEach((el) => (on && lift > 0.4 ? el.setAttribute("data-lit", "") : el.removeAttribute("data-lit")));
    pads[i].setAttribute("data-tone", on ? "lit" : "faint");
    g.style.opacity = String(0.68 + 0.32 * lift);
  });
  const open = (i) => (sel === i ? 1 : 0);
  MV.tab.forEach((el, j) => el.setAttribute("transform", translateAlong(P, [7 * ease("tab" + j, open(0) && n === j ? 1 : 0, dt, 0.14), 0, 0])));
  MV.card.forEach((el, j) => el.setAttribute("transform", translateAlong(P, [0, 6 * ease("card" + j, open(1) && n === j ? 1 : 0, dt, 0.12), 6 * ease("cardz" + j, open(1) && n === j ? 1 : 0, dt, 0.12)])));
  MV.drawer.forEach((el, j) => el.setAttribute("transform", translateAlong(P, [0, 13 * ease("dr" + j, open(2) && (n === j || (n + 5) % 12 === j) ? 1 : 0, dt, 0.16), 0])));
  MV.book.forEach((el, j) => el.setAttribute("transform", translateAlong(P, [0, 11 * ease("bk" + j, open(3) && n === j ? 1 : 0, dt, 0.16), 0])));
  MV.folder.forEach((el, j) => el.setAttribute("transform", translateAlong(P, [8 * j * ease("fo" + j, open(4), dt, 0.22), 0, 0])));
  MV.bim.forEach((el, j) => el.setAttribute("transform", translateAlong(P, [0, 0, 5 * ease("bi" + j, open(5) && n === j ? 1 : 0, dt, 0.14)])));
  MV.deck.forEach((el, j) => el.setAttribute("transform", translateAlong(P, [0, 0, 6 * ease("dk" + j, open(5) && n % 3 === j ? 1 : 0, dt, 0.2)])));
  MV.curso.forEach((el, j) => el.setAttribute("transform", translateAlong(P, [0, 12 * ease("cu" + j, open(6) && n === j ? 1 : 0, dt, 0.18), 0])));
  level = sel === 7 ? n : level;
  needle.setAttribute("d", needleAt(ease("needle", level, dt, 0.08)));
  if (readout.textContent !== message) readout.textContent = message;
  if (detailEl.textContent !== detail) detailEl.textContent = detail;
  chips.forEach((c, i) => c.setAttribute("aria-pressed", String(i === sel)));
  const say = NAMES[sel] + ": " + detail;
  if (text !== say) { text = say; stage.setAttribute("aria-valuetext", say); }
}
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  clock += dt;
  if (touring && clock > 5.6) { select((sel + 1) % 8, true); }
  draw(dt);
  frame = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
function select(i, fromTour) {
  if (i !== sel) { sel = i; clock = 0; }
  if (!fromTour) { touring = false; clearTimeout(idleTimer); idleTimer = setTimeout(() => { touring = !still.matches; clock = 0; run(); }, 6000); }
  stage.setAttribute("aria-valuenow", String(sel + 1));
  run();
}
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
stage.addEventListener("pointermove", (e) => { const g = e.target.closest && e.target.closest("[data-station]"); if (g) select(Number(g.dataset.station)); });
stage.addEventListener("click", (e) => { const g = e.target.closest && e.target.closest("[data-station]"); if (g) select(Number(g.dataset.station)); });
chips.forEach((c, i) => c.addEventListener("click", () => select(i)));
stage.addEventListener("keydown", (e) => {
  let to = null;
  if (e.key === "ArrowRight" || e.key === "ArrowDown") to = (sel + 1) % 8;
  if (e.key === "ArrowLeft" || e.key === "ArrowUp") to = (sel + 7) % 8;
  if (e.key === "Home") to = 0;
  if (e.key === "End") to = 7;
  if (to === null) return;
  e.preventDefault();
  select(to);
});
if (still.matches) touring = false;
stage.setAttribute("aria-valuenow", "1");
draw(1 / 60);
`;

const chips = NAMES.map((n, i) => `<button type="button" data-chip class="mat-chip" aria-pressed="${i === 0}">${n}</button>`).join("");
const style = `<style>
.mat-chips{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0 0}
.mat-chip{font:inherit;font-size:12px;padding:6px 11px;border-radius:999px;border:1px solid var(--anatomy-lo);background:transparent;color:var(--anatomy-mid);cursor:pointer;min-height:32px}
.mat-chip:hover{color:var(--anatomy-hi);border-color:var(--anatomy-mid)}
.mat-chip[aria-pressed="true"]{color:var(--anatomy-lit);border-color:var(--anatomy-lit)}
.mat-chip:focus-visible{outline:1px solid var(--anatomy-mid);outline-offset:3px}
.iso-stage{touch-action:pan-y}
.mat-detail{margin:12px 0 0;font-size:13px;line-height:1.45;color:var(--anatomy-hi);min-height:2.9em}
</style>`;

const body = k.plateHtml({
  fig: "Fig 1",
  title: "La mesa de estudio",
  hint: "Toca o pasa por una estación",
  readout: "Cuadernos · Fuentes",
  keys: [
    { mark: "lit", label: "La estación elegida: se levanta y se enciende" },
    { mark: "raised", label: "Cada pieza es algo que la app tiene de verdad" },
  ],
  caption:
    "Ocho estaciones, una por apartado de estudio: Cuadernos (4 pestañas), las 16 herramientas de Estudio, Mis documentos, Material abierto (4 fuentes), Materia desde Drive, Ciberseguridad (20 bimestres, 49 asignaturas, 28 tarjetas), Aprender informática (6 cursos y 60 lecciones) y Bandit (34 niveles). Las cifras salen del código de la app.",
  body: `${style}<div class="iso-stage" tabindex="0" role="slider" aria-label="Mesa de estudio: flechas para pasar de una estación a otra" aria-valuemin="1" aria-valuemax="8" aria-valuenow="1">${svg}</div><div class="mat-chips" role="group" aria-label="Estaciones">${chips}</div><p class="mat-detail" data-detail aria-hidden="true">4 pestañas: Fuentes, Chat, Notas y Estudio. Pregunta a tus fuentes y estudia con ellas.</p>`,
});

const out = join(HERE, theme === "light" ? "materia-de-estudio-light.html" : "materia-de-estudio.html");
writeFileSync(out, k.pageHtml({ title: "La mesa de estudio de PyroHorns", theme, body, script: kitScript() + live }));
console.log("escrito", out);
