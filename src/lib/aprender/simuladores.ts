/**
 * La lógica de los simuladores de «Aprender informática». Pura y probada: cada pantalla solo dibuja lo que calcula esto.
 * Los números son chicos a propósito (primos de dos cifras, claves de juguete): sirven para ver la idea, no para proteger nada.
 */

// ——— Criptografía ———

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** César: corre cada letra `shift` lugares (las tildes y la ñ se quedan como están). */
export function caesar(text: string, shift: number): string {
  const k = ((shift % 26) + 26) % 26;
  return text.replace(/[A-Za-z]/g, (c) => {
    const upper = c === c.toUpperCase();
    const i = ABC.indexOf(c.toUpperCase());
    const out = ABC[(i + k) % 26]!;
    return upper ? out : out.toLowerCase();
  });
}

/** Frecuencia de cada letra en español (%), para romper el César sin la clave. */
const ES_FREQ: Record<string, number> = {
  A: 12.5, B: 1.4, C: 4.7, D: 5.9, E: 13.7, F: 0.7, G: 1.0, H: 0.7, I: 6.2, J: 0.4, K: 0.1, L: 5.0, M: 3.2,
  N: 6.7, O: 8.7, P: 2.5, Q: 0.9, R: 6.9, S: 8.0, T: 4.6, U: 3.9, V: 0.9, W: 0.1, X: 0.2, Y: 0.9, Z: 0.5,
};

/** Prueba los 26 desplazamientos y devuelve el que deja un texto más parecido al español (análisis de frecuencias). */
export function crackCaesar(cipher: string): { shift: number; text: string } {
  const letters = cipher.toUpperCase().replace(/[^A-Z]/g, '');
  let best = { shift: 0, score: Infinity };
  for (let s = 0; s < 26; s++) {
    const counts = new Map<string, number>();
    for (const c of letters) {
      const p = ABC[(ABC.indexOf(c) - s + 26) % 26]!;
      counts.set(p, (counts.get(p) ?? 0) + 1);
    }
    // Chi cuadrado: qué tan lejos están las letras de lo esperado en español.
    let score = 0;
    for (const l of ABC) {
      const expected = (ES_FREQ[l]! / 100) * letters.length;
      const got = counts.get(l) ?? 0;
      score += expected ? ((got - expected) ** 2) / expected : 0;
    }
    if (score < best.score) best = { shift: s, score };
  }
  return { shift: best.shift, text: caesar(cipher, -best.shift) };
}

/** Texto a bytes UTF-8 (sin depender de TextEncoder). */
export function utf8(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

const K256 = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

/** SHA-256 de un texto, en hexadecimal (el mismo resultado que `sha256sum`, sin el salto de línea final). */
export function sha256(text: string): string {
  const bytes = utf8(text);
  const total = Math.ceil((bytes.length + 9) / 64) * 64;
  const data = new Uint8Array(total);
  data.set(bytes);
  data[bytes.length] = 0x80;
  const view = new DataView(data.buffer);
  const bits = bytes.length * 8;
  view.setUint32(total - 8, Math.floor(bits / 0x100000000));
  view.setUint32(total - 4, bits >>> 0);
  const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const w = new Array<number>(64);
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h as [number, number, number, number, number, number, number, number];
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K256[i]! + w[i]!) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    const add = [a, b, c, d, e, f, g, hh];
    for (let i = 0; i < 8; i++) h[i] = (h[i]! + add[i]!) >>> 0;
  }
  return h.map((x) => x.toString(16).padStart(8, '0')).join('');
}

/** Cuántos bits cambian entre dos huellas (el «efecto avalancha»: con una letra distinta cambia más o menos la mitad). */
export function bitDiff(hexA: string, hexB: string): number {
  let n = 0;
  for (let i = 0; i < Math.min(hexA.length, hexB.length); i++) {
    let x = parseInt(hexA[i]!, 16) ^ parseInt(hexB[i]!, 16);
    while (x) {
      n += x & 1;
      x >>= 1;
    }
  }
  return n;
}

/** base^exp mod m con números chicos (m < 94 millones, para no pasar el límite exacto de los números de JavaScript). */
export function modPow(base: number, exp: number, mod: number): number {
  if (mod === 1) return 0;
  let result = 1;
  let b = ((base % mod) + mod) % mod;
  let e = exp;
  while (e > 0) {
    if (e & 1) result = (result * b) % mod;
    b = (b * b) % mod;
    e = Math.floor(e / 2);
  }
  return result;
}

export const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));

/** El inverso de `a` módulo `m` (a·x ≡ 1), o null si no existe. */
export function modInverse(a: number, m: number): number | null {
  let [oldR, r] = [a, m];
  let [oldS, s] = [1, 0];
  while (r !== 0) {
    const q = Math.floor(oldR / r);
    [oldR, r] = [r, oldR - q * r];
    [oldS, s] = [s, oldS - q * s];
  }
  if (oldR !== 1) return null;
  return ((oldS % m) + m) % m;
}

export const SMALL_PRIMES = [11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97];
export const DH_PRIMES = [23, 47, 97, 353, 7919];

/** Diffie-Hellman con números chicos: lo que cada uno publica y el secreto al que llegan los dos sin enviarlo nunca. */
export function diffieHellman(p: number, g: number, a: number, b: number): { A: number; B: number; aliceSecret: number; bobSecret: number } {
  const A = modPow(g, a, p);
  const B = modPow(g, b, p);
  return { A, B, aliceSecret: modPow(B, a, p), bobSecret: modPow(A, b, p) };
}

export interface RsaKeys {
  p: number;
  q: number;
  n: number;
  phi: number;
  e: number;
  d: number;
}

/** Claves RSA de juguete con dos primos chicos distintos. null si no se puede (primos iguales). */
export function rsaKeys(p: number, q: number): RsaKeys | null {
  if (p === q) return null;
  const n = p * q;
  const phi = (p - 1) * (q - 1);
  const e = [3, 5, 7, 11, 13, 17, 19, 23, 29, 31].find((x) => x < phi && gcd(x, phi) === 1);
  if (!e) return null;
  const d = modInverse(e, phi);
  return d === null ? null : { p, q, n, phi, e, d };
}

export const rsaEncrypt = (m: number, k: Pick<RsaKeys, 'e' | 'n'>) => modPow(m, k.e, k.n);
export const rsaDecrypt = (c: number, k: Pick<RsaKeys, 'd' | 'n'>) => modPow(c, k.d, k.n);

const COMMON = ['123456', '12345678', '123456789', 'password', 'qwerty', 'contraseña', 'contrasena', 'admin', '111111', 'abc123', 'iloveyou', 'teamo', 'chile', 'colocolo', '000000', 'password1'];

/** Fuerza de una contraseña: bits de entropía y cuánto tardaría un ataque de fuerza bruta a 10 mil millones de intentos por segundo. */
export function passwordStrength(pw: string, guessesPerSecond = 1e10): { pool: number; bits: number; seconds: number; label: string; common: boolean } {
  let pool = 0;
  if (/[a-z]/.test(pw)) pool += 26;
  if (/[A-Z]/.test(pw)) pool += 26;
  if (/\d/.test(pw)) pool += 10;
  if (/[^A-Za-z\d]/.test(pw)) pool += 33;
  const common = COMMON.includes(pw.toLowerCase());
  const bits = common || !pw ? 0 : Math.round(pw.length * Math.log2(Math.max(pool, 1)));
  const seconds = common ? 0 : 2 ** bits / 2 / guessesPerSecond;
  const label = common ? 'Muy débil (es de las más usadas)' : bits < 36 ? 'Muy débil' : bits < 50 ? 'Débil' : bits < 65 ? 'Razonable' : bits < 90 ? 'Fuerte' : 'Muy fuerte';
  return { pool, bits, seconds, label, common };
}

/** Segundos a algo que se entienda («3 horas», «12 mil años»). */
export function humanTime(seconds: number): string {
  if (seconds < 1) return 'menos de un segundo';
  const units: [number, string, string][] = [
    [60, 'segundo', 'segundos'],
    [60, 'minuto', 'minutos'],
    [24, 'hora', 'horas'],
    [365, 'día', 'días'],
  ];
  let v = seconds;
  for (const [size, one, many] of units) {
    if (v < size) {
      const n = Math.floor(v);
      return `${n} ${n === 1 ? one : many}`;
    }
    v /= size;
  }
  if (v > 1.4e10) return 'más que la edad del universo';
  if (v >= 1e6) return `${Math.round(v / 1e6).toLocaleString('es-CL')} millones de años`;
  if (v >= 1e3) return `${Math.round(v / 1e3)} mil años`;
  const n = Math.floor(v);
  return `${n} ${n === 1 ? 'año' : 'años'}`;
}

// ——— Números ———

/** Un número en binario (agrupado de a 4) y en hexadecimal. */
export function bases(n: number, width = 8): { binary: string; hex: string; width: number } {
  const v = Math.max(0, Math.floor(n));
  let w = width;
  while (v >= 2 ** w && w < 32) w *= 2;
  const raw = v.toString(2).padStart(w, '0');
  return { binary: raw.replace(/(.{4})(?=.)/g, '$1 '), hex: `0x${v.toString(16).toUpperCase()}`, width: w };
}

// ——— Sistemas operativos ———

export interface Proc {
  name: string;
  arrival: number;
  burst: number;
}
/** Un tramo del diagrama de Gantt; `name` vacío = la CPU sin nada que hacer. */
export interface Slice {
  name: string;
  start: number;
  end: number;
}
export type SchedAlgo = 'fcfs' | 'sjf' | 'rr';

export function schedule(procs: Proc[], algo: SchedAlgo, quantum = 2): { slices: Slice[]; waiting: Record<string, number>; avgWait: number; avgTurnaround: number } {
  const list = procs.map((p, i) => ({ ...p, i, left: p.burst })).sort((a, b) => a.arrival - b.arrival || a.i - b.i);
  const slices: Slice[] = [];
  const done: Record<string, number> = {};
  const push = (name: string, start: number, end: number) => {
    if (end <= start) return;
    const last = slices[slices.length - 1];
    if (last && last.name === name && last.end === start) last.end = end;
    else slices.push({ name, start, end });
  };
  let t = 0;
  if (algo === 'rr') {
    const queue: typeof list = [];
    let next = 0;
    const admit = (until: number) => {
      while (next < list.length && list[next]!.arrival <= until) queue.push(list[next++]!);
    };
    admit(t);
    while (queue.length || next < list.length) {
      if (!queue.length) {
        push('', t, list[next]!.arrival);
        t = list[next]!.arrival;
        admit(t);
        continue;
      }
      const p = queue.shift()!;
      const run = Math.min(quantum, p.left);
      push(p.name, t, t + run);
      t += run;
      p.left -= run;
      // Los que llegaron mientras corría entran a la cola antes que el que vuelve.
      admit(t);
      if (p.left > 0) queue.push(p);
      else done[p.name] = t;
    }
  } else {
    const pending = [...list];
    while (pending.length) {
      const ready = pending.filter((p) => p.arrival <= t);
      if (!ready.length) {
        const first = Math.min(...pending.map((p) => p.arrival));
        push('', t, first);
        t = first;
        continue;
      }
      const p = algo === 'sjf' ? ready.reduce((a, b) => (b.burst < a.burst ? b : a)) : ready[0]!;
      push(p.name, t, t + p.burst);
      t += p.burst;
      done[p.name] = t;
      pending.splice(pending.indexOf(p), 1);
    }
  }
  const waiting: Record<string, number> = {};
  let turn = 0;
  for (const p of list) {
    const ta = done[p.name]! - p.arrival;
    turn += ta;
    waiting[p.name] = ta - p.burst;
  }
  const n = list.length || 1;
  return { slices, waiting, avgWait: Object.values(waiting).reduce((a, b) => a + b, 0) / n, avgTurnaround: turn / n };
}

/** Traducir una dirección virtual con una tabla de páginas: página, desplazamiento y dirección física (o fallo de página). */
export function translate(address: number, pageSize: number, table: (number | null)[]): { page: number; offset: number; frame: number | null; physical: number | null; outOfRange: boolean } {
  const page = Math.floor(address / pageSize);
  const offset = address % pageSize;
  if (page >= table.length) return { page, offset, frame: null, physical: null, outOfRange: true };
  const frame = table[page] ?? null;
  return { page, offset, frame, physical: frame === null ? null : frame * pageSize + offset, outOfRange: false };
}

/**
 * Dos hilos suman 1 a un contador `times` veces cada uno. Cada suma son tres pasos (leer, sumar, escribir) y el planificador puede
 * cambiar de hilo entre cualquiera de ellos. Sin candado se pierden sumas; con candado nunca.
 */
export function race(times: number, locked: boolean, random: () => number = Math.random): number {
  let counter = 0;
  const threads = [0, 1].map(() => ({ left: times, phase: 0, local: 0 }));
  let owner: number | null = null;
  while (threads.some((t) => t.left > 0)) {
    const alive = threads.map((t, i) => (t.left > 0 ? i : -1)).filter((i) => i >= 0);
    const i = alive[Math.floor(random() * alive.length)]!;
    const t = threads[i]!;
    if (locked && t.phase === 0) {
      if (owner !== null && owner !== i) continue;
      owner = i;
    }
    if (t.phase === 0) t.local = counter;
    else if (t.phase === 1) t.local += 1;
    else {
      counter = t.local;
      t.left--;
      if (locked) owner = null;
    }
    t.phase = (t.phase + 1) % 3;
  }
  return counter;
}

// ——— Redes ———

export const ipToInt = (ip: string): number | null => {
  const parts = ip.trim().split('.');
  if (parts.length !== 4 || parts.some((p) => !/^\d{1,3}$/.test(p) || Number(p) > 255)) return null;
  return parts.reduce((n, p) => n * 256 + Number(p), 0);
};
export const intToIp = (n: number): string => [24, 16, 8, 0].map((s) => (Math.floor(n / 2 ** s) % 256).toString()).join('.');

export interface SubnetInfo {
  ip: string;
  prefix: number;
  mask: string;
  network: string;
  broadcast: string;
  first: string;
  last: string;
  hosts: number;
  private: boolean;
  maskBinary: string;
}

/** «192.168.1.10/24» → red, máscara, difusión, rango de equipos y cuántos caben. null si no es válida. */
export function subnet(input: string): SubnetInfo | null {
  const m = input.trim().match(/^([\d.]+)\s*\/\s*(\d{1,2})$/);
  if (!m) return null;
  const ip = ipToInt(m[1]!);
  const prefix = Number(m[2]);
  if (ip === null || prefix > 32) return null;
  const size = 2 ** (32 - prefix);
  const network = Math.floor(ip / size) * size;
  const broadcast = network + size - 1;
  const maskInt = 2 ** 32 - size;
  const hosts = prefix >= 31 ? size : size - 2;
  const first = prefix >= 31 ? network : network + 1;
  const last = prefix >= 31 ? broadcast : broadcast - 1;
  const a = Math.floor(ip / 2 ** 24);
  const b = Math.floor(ip / 2 ** 16) % 256;
  const isPrivate = a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  const bin = maskInt.toString(2).padStart(32, '0');
  return {
    ip: intToIp(ip),
    prefix,
    mask: intToIp(maskInt),
    network: intToIp(network),
    broadcast: intToIp(broadcast),
    first: intToIp(first),
    last: intToIp(last),
    hosts,
    private: isPrivate,
    maskBinary: bin.replace(/(.{8})(?=.)/g, '$1.'),
  };
}

// ——— Inteligencia artificial ———

/**
 * Corta un texto en «tokens» como lo haría, más o menos, un tokenizador de verdad: palabras comunes enteras y las largas en trozos.
 * Es una aproximación para ver la idea (cada modelo tiene su propio vocabulario).
 */
export function tokenize(text: string): string[] {
  const pieces = text.match(/\s?[A-Za-zÀ-ÿñÑ]+|\s?\d{1,3}|\s?[^\sA-Za-zÀ-ÿñÑ\d]|\s+/g) ?? [];
  const out: string[] = [];
  for (const p of pieces) {
    const word = p.trim();
    if (word.length <= 6 || !/[A-Za-zÀ-ÿñÑ]/.test(word)) {
      out.push(p);
      continue;
    }
    // Una palabra larga: un primer trozo de 4 letras y el resto de a 3 (los sufijos frecuentes suelen ir aparte).
    const lead = p.startsWith(' ') ? ' ' : '';
    out.push(lead + word.slice(0, 4));
    for (let i = 4; i < word.length; i += 3) out.push(word.slice(i, i + 3));
  }
  return out;
}

/** Probabilidades de las palabras candidatas con una «temperatura»: baja = casi siempre la favorita; alta = más variado. */
export function softmax(logits: number[], temperature: number): number[] {
  const t = Math.max(0.05, temperature);
  const scaled = logits.map((l) => l / t);
  const max = Math.max(...scaled);
  const exps = scaled.map((s) => Math.exp(s - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}

/** Elige un índice según las probabilidades (`r` entre 0 y 1). */
export function sample(probs: number[], r: number): number {
  let acc = 0;
  for (let i = 0; i < probs.length; i++) {
    acc += probs[i]!;
    if (r < acc) return i;
  }
  return probs.length - 1;
}

const STOP = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'de', 'del', 'a', 'al', 'en', 'y', 'o', 'que', 'es', 'por', 'para', 'con', 'se', 'mi', 'tu', 'su', 'me', 'te', 'lo', 'como', 'mas', 'muy', 'hay', 'son', 'esta', 'este', 'esto']);
export const words = (text: string): string[] =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9ñ]+/)
    .filter((w) => w.length > 1 && !STOP.has(w));

/**
 * Parecido entre dos textos con «bolsa de palabras» (coseno entre los conteos). Los embeddings de verdad entienden sinónimos;
 * esto solo cuenta palabras iguales, y justamente esa diferencia es la que enseña la lección.
 */
export function cosine(a: string, b: string): number {
  const ca = new Map<string, number>();
  const cb = new Map<string, number>();
  for (const w of words(a)) ca.set(w, (ca.get(w) ?? 0) + 1);
  for (const w of words(b)) cb.set(w, (cb.get(w) ?? 0) + 1);
  let dot = 0;
  for (const [w, n] of ca) dot += n * (cb.get(w) ?? 0);
  const norm = (m: Map<string, number>) => Math.sqrt([...m.values()].reduce((s, n) => s + n * n, 0));
  const d = norm(ca) * norm(cb);
  return d ? dot / d : 0;
}

// ——— Diseño de sistemas ———

/** Latencia media con una caché delante de la base de datos (se consulta la caché siempre; si falla, también la base). */
export function cacheLatency(hitRatio: number, cacheMs: number, dbMs: number): number {
  const h = Math.min(1, Math.max(0, hitRatio));
  return cacheMs + (1 - h) * dbMs;
}

/** FNV-1a de 32 bits: un hash simple y estable para repartir claves. */
export function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (const b of utf8(text)) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Mezcla final de MurmurHash3: FNV solo deja bien repartidos los bits altos y con nombres parecidos («servidor-A», «servidor-C») cae cerca. */
export function mix32(h: number): number {
  let x = h >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x85ebca6b) >>> 0;
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35) >>> 0;
  x ^= x >>> 16;
  return x >>> 0;
}

export const keyHash = (key: string): number => mix32(fnv1a(key));

/** Posición en el anillo (0–359 grados). */
export const ringPos = (key: string): number => keyHash(key) % 360;

/** Hash consistente: cada clave va al primer servidor que encuentra avanzando por el anillo. */
export function ringAssign(servers: string[], keys: string[]): Record<string, string> {
  const sorted = [...servers].map((s) => ({ s, p: ringPos(`servidor-${s}`) })).sort((a, b) => a.p - b.p);
  const out: Record<string, string> = {};
  for (const k of keys) {
    const p = ringPos(k);
    out[k] = (sorted.find((x) => x.p >= p) ?? sorted[0])?.s ?? '';
  }
  return out;
}

/** Reparto «ingenuo»: hash módulo la cantidad de servidores. Al cambiar la cantidad se mueve casi todo. */
export function modAssign(servers: string[], keys: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of keys) out[k] = servers.length ? servers[keyHash(k) % servers.length]! : '';
  return out;
}

export const moved = (before: Record<string, string>, after: Record<string, string>): number => Object.keys(after).filter((k) => before[k] !== after[k]).length;

/** Cubeta de fichas: cada petición gasta una; se rellenan solas a `refill` por segundo hasta `capacity`. */
export function tokenBucket(capacity: number, refill: number, arrivals: number[]): { t: number; ok: boolean; left: number }[] {
  let tokens = capacity;
  let last = 0;
  return [...arrivals]
    .sort((a, b) => a - b)
    .map((t) => {
      tokens = Math.min(capacity, tokens + (t - last) * refill);
      last = t;
      const ok = tokens >= 1;
      if (ok) tokens -= 1;
      return { t, ok, left: Math.floor(tokens * 10) / 10 };
    });
}

// ——— Arquitectura ———

/** Percentil por rango más cercano (p50 = la mediana). */
export function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx]!;
}

export interface Capacity {
  avgQps: number;
  peakQps: number;
  writesPerDay: number;
  bytesPerDay: number;
  bytesPerYear: number;
}

/** Cálculo «a ojo»: usuarios al día y peticiones por usuario → consultas por segundo y cuánto disco se llena. */
export function capacity(dau: number, perUser: number, peakFactor: number, writeShare: number, bytesPerWrite: number): Capacity {
  const perDay = dau * perUser;
  const avgQps = perDay / 86_400;
  const writesPerDay = perDay * writeShare;
  return { avgQps, peakQps: avgQps * peakFactor, writesPerDay, bytesPerDay: writesPerDay * bytesPerWrite, bytesPerYear: writesPerDay * bytesPerWrite * 365 };
}

export function humanBytes(n: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let v = n;
  let i = 0;
  while (v >= 1000 && i < units.length - 1) {
    v /= 1000;
    i++;
  }
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

export const round = (n: number, digits = 1): string => (Math.abs(n) >= 100 ? Math.round(n).toLocaleString('es-CL') : n.toFixed(digits).replace('.', ','));

/* ---------- Reemplazo: qué se expulsa cuando la RAM (o la caché) se llena ---------- */

export type ReplPolicy = 'fifo' | 'lru' | 'lfu' | 'opt';

export interface ReplStep {
  ref: number;
  hit: boolean;
  /** El elemento que salió para hacer sitio, o null. */
  evicted: number | null;
  /** Los huecos después de este acceso (null = vacío), en posiciones fijas. */
  slots: (number | null)[];
}

/**
 * Recorre una secuencia de accesos con `capacity` huecos. FIFO expulsa al más antiguo, LRU al menos reciente, LFU al menos usado
 * (a igual uso, al menos reciente) y OPT al que tardará más en volver a usarse (el óptimo: necesita conocer el futuro, solo sirve de vara).
 * Sirve para las páginas de memoria de un sistema operativo y para una caché: es el mismo problema.
 */
export function replacement(refs: number[], capacity: number, policy: ReplPolicy): { steps: ReplStep[]; faults: number; hits: number } {
  const slots: (number | null)[] = Array.from({ length: Math.max(1, capacity) }, () => null);
  const loaded = new Map<number, number>();
  const last = new Map<number, number>();
  const uses = new Map<number, number>();
  const steps: ReplStep[] = [];
  let faults = 0;
  refs.forEach((ref, i) => {
    const at = slots.indexOf(ref);
    const hit = at >= 0;
    let evicted: number | null = null;
    if (!hit) {
      faults++;
      let where = slots.indexOf(null);
      if (where < 0) {
        const resident = slots as number[];
        const next = (page: number) => {
          const j = refs.indexOf(page, i + 1);
          return j < 0 ? Infinity : j;
        };
        const victim = resident.reduce((best, page) => {
          const a = policy === 'fifo' ? loaded.get(page)! - loaded.get(best)! : policy === 'lru' ? last.get(page)! - last.get(best)! : policy === 'lfu' ? uses.get(page)! - uses.get(best)! || last.get(page)! - last.get(best)! : next(best) - next(page);
          return a < 0 ? page : best;
        });
        where = slots.indexOf(victim);
        evicted = victim;
        loaded.delete(victim);
        last.delete(victim);
        uses.delete(victim);
      }
      slots[where] = ref;
      loaded.set(ref, i);
    }
    last.set(ref, i);
    uses.set(ref, (uses.get(ref) ?? 0) + 1);
    steps.push({ ref, hit, evicted, slots: [...slots] });
  });
  return { steps, faults, hits: refs.length - faults };
}

/** Secuencias de ejemplo: la clásica de los libros, la de la anomalía de Belady y un barrido más largo que la memoria. */
export const REPL_SEQUENCES = {
  clasica: [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1],
  belady: [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5],
  barrido: [1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6],
} as const;
