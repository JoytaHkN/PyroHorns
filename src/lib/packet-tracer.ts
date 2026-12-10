/**
 * Abrir archivos de Packet Tracer (.pkt y .pka) en el teléfono para estudiar con ellos. El procedimiento de descifrado es el que
 * documenta pka2xml (Copyright (c) 2020 Mirco De Zorzi, BSD-2-Clause, ver THIRD_PARTY_NOTICES.md); el código es propio: Twofish
 * en modo EAX y descompresión zlib. Solo se lee; nunca se modifica ni se vuelve a cifrar un archivo. Puro.
 */

// ── Twofish (bloque de 128 bits, clave de 128 bits). Solo cifrar: CTR y CMAC no necesitan descifrar. ──────────────────────────
function qbox(t: number[][]): Uint8Array {
  const out = new Uint8Array(256);
  for (let x = 0; x < 256; x++) {
    let a = x >> 4;
    let b = x & 15;
    for (let round = 0; round < 2; round++) {
      const a1 = a ^ b;
      const b1 = (a ^ ((b >> 1) | ((b & 1) << 3)) ^ (a << 3)) & 15;
      a = t[round * 2]![a1]!;
      b = t[round * 2 + 1]![b1]!;
    }
    out[x] = (b << 4) | a;
  }
  return out;
}
const hex = (s: string) => [...s].map((c) => parseInt(c, 16));
const Q0 = qbox([hex('817D6F320B59ECA4'), hex('ECB81235F4A6709D'), hex('BA5E6D90C8F32471'), hex('D7F4126E9B3085CA')]);
const Q1 = qbox([hex('28BDF76E31940AC5'), hex('1E2B4C376DA5F908'), hex('4C75169A0ED82B3F'), hex('B951C3DE647F208A')]);

function gfMul(a: number, b: number, poly: number): number {
  let out = 0;
  for (; b; b >>= 1) {
    if (b & 1) out ^= a;
    a <<= 1;
    if (a & 0x100) a ^= poly;
  }
  return out;
}
const MDS = [
  [0x01, 0xef, 0x5b, 0x5b],
  [0x5b, 0xef, 0xef, 0x01],
  [0xef, 0x5b, 0x01, 0xef],
  [0xef, 0x01, 0xef, 0x5b],
];
const RS = [
  [0x01, 0xa4, 0x55, 0x87, 0x5a, 0x58, 0xdb, 0x9e],
  [0xa4, 0x56, 0x82, 0xf3, 0x1e, 0xc6, 0x68, 0xe5],
  [0x02, 0xa1, 0xfc, 0xc1, 0x47, 0xae, 0x3d, 0x19],
  [0xa4, 0x55, 0x87, 0x5a, 0x58, 0xdb, 0x9e, 0x03],
];

/** La función h de la especificación para claves de 128 bits: `l` son las dos palabras de clave (como bytes). */
function h(x: number, l0: number[], l1: number[]): number {
  const y0 = Q0[Q0[x]! ^ l1[0]!]! ^ l0[0]!;
  const y1 = Q0[Q1[x]! ^ l1[1]!]! ^ l0[1]!;
  const y2 = Q1[Q0[x]! ^ l1[2]!]! ^ l0[2]!;
  const y3 = Q1[Q1[x]! ^ l1[3]!]! ^ l0[3]!;
  const y = [Q1[y0]!, Q0[y1]!, Q1[y2]!, Q0[y3]!];
  let z = 0;
  for (let i = 0; i < 4; i++) {
    let byte = 0;
    for (let j = 0; j < 4; j++) byte ^= gfMul(MDS[i]![j]!, y[j]!, 0x169);
    z |= byte << (8 * i);
  }
  return z >>> 0;
}

const rol = (v: number, n: number) => ((v << n) | (v >>> (32 - n))) >>> 0;
const ror = (v: number, n: number) => rol(v, 32 - n);

export function twofish(key: Uint8Array): (block: Uint8Array) => Uint8Array {
  const even = [[...key.slice(0, 4)], [...key.slice(8, 12)]];
  const odd = [[...key.slice(4, 8)], [...key.slice(12, 16)]];
  const rs = [0, 1].map((i) =>
    RS.map((row) => row.reduce((acc, v, j) => acc ^ gfMul(v, key[8 * i + j]!, 0x14d), 0)),
  );
  const sub = new Uint32Array(40);
  for (let i = 0; i < 20; i++) {
    const a = h(2 * i, even[0]!, even[1]!);
    const b = rol(h(2 * i + 1, odd[0]!, odd[1]!), 8);
    sub[2 * i] = (a + b) >>> 0;
    sub[2 * i + 1] = rol((a + 2 * b) >>> 0, 9);
  }
  // La función g con la clave ya aplicada, por byte de entrada: así cada bloque son solo consultas.
  const box = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  const [s1, s0] = [rs[1]!, rs[0]!];
  for (let x = 0; x < 256; x++) {
    const y = [
      Q1[Q0[Q0[x]! ^ s1[0]!]! ^ s0[0]!]!,
      Q0[Q0[Q1[x]! ^ s1[1]!]! ^ s0[1]!]!,
      Q1[Q1[Q0[x]! ^ s1[2]!]! ^ s0[2]!]!,
      Q0[Q1[Q1[x]! ^ s1[3]!]! ^ s0[3]!]!,
    ];
    for (let j = 0; j < 4; j++) {
      let z = 0;
      for (let i = 0; i < 4; i++) z |= gfMul(MDS[i]![j]!, y[j]!, 0x169) << (8 * i);
      box[j]![x] = z >>> 0;
    }
  }
  const g = (v: number) => (box[0]![v & 255]! ^ box[1]![(v >>> 8) & 255]! ^ box[2]![(v >>> 16) & 255]! ^ box[3]![v >>> 24]!) >>> 0;
  return (block) => {
    const view = new DataView(block.buffer, block.byteOffset, 16);
    let a = (view.getUint32(0, true) ^ sub[0]!) >>> 0;
    let b = (view.getUint32(4, true) ^ sub[1]!) >>> 0;
    let c = (view.getUint32(8, true) ^ sub[2]!) >>> 0;
    let d = (view.getUint32(12, true) ^ sub[3]!) >>> 0;
    for (let r = 0; r < 16; r++) {
      const t0 = g(a);
      const t1 = g(rol(b, 8));
      const f0 = (t0 + t1 + sub[8 + 2 * r]!) >>> 0;
      const f1 = (t0 + 2 * t1 + sub[9 + 2 * r]!) >>> 0;
      const nc = ror((c ^ f0) >>> 0, 1);
      const nd = (rol(d, 1) ^ f1) >>> 0;
      [c, d, a, b] = [a, b, nc, nd];
    }
    const out = new Uint8Array(16);
    const o = new DataView(out.buffer);
    o.setUint32(0, (c ^ sub[4]!) >>> 0, true);
    o.setUint32(4, (d ^ sub[5]!) >>> 0, true);
    o.setUint32(8, (a ^ sub[6]!) >>> 0, true);
    o.setUint32(12, (b ^ sub[7]!) >>> 0, true);
    return out;
  };
}

// ── EAX (cifrado autenticado): CTR + tres CMAC ───────────────────────────────────────────────────────────────────────────────
function double(block: Uint8Array): Uint8Array {
  const out = new Uint8Array(16);
  for (let i = 0; i < 16; i++) out[i] = ((block[i]! << 1) | ((block[i + 1] ?? 0) >> 7)) & 255;
  if (block[0]! & 0x80) out[15]! ^= 0x87;
  return out;
}

function omac(encrypt: (b: Uint8Array) => Uint8Array, tweak: number, data: Uint8Array): Uint8Array {
  const k1 = double(encrypt(new Uint8Array(16)));
  const k2 = double(k1);
  const message = new Uint8Array(16 + data.length);
  message[15] = tweak;
  message.set(data, 16);
  const blocks = Math.ceil(message.length / 16);
  let state = new Uint8Array(16);
  for (let i = 0; i < blocks; i++) {
    const part = message.subarray(i * 16, i * 16 + 16);
    const block = new Uint8Array(16);
    block.set(part);
    if (i === blocks - 1) {
      if (part.length < 16) block[part.length] = 0x80;
      const k = part.length === 16 ? k1 : k2;
      for (let j = 0; j < 16; j++) block[j]! ^= k[j]!;
    }
    for (let j = 0; j < 16; j++) block[j]! ^= state[j]!;
    state = new Uint8Array(encrypt(block));
  }
  return state;
}

/** Descifra y comprueba la etiqueta (16 bytes al final); null si no cuadra. */
export function eaxDecrypt(key: Uint8Array, nonce: Uint8Array, data: Uint8Array): Uint8Array | null {
  if (data.length < 16) return null;
  const encrypt = twofish(key);
  const cipher = data.subarray(0, data.length - 16);
  const n = omac(encrypt, 0, nonce);
  const head = omac(encrypt, 1, new Uint8Array(0));
  const body = omac(encrypt, 2, cipher);
  for (let i = 0; i < 16; i++) if ((n[i]! ^ head[i]! ^ body[i]!) !== data[cipher.length + i]) return null;
  const out = new Uint8Array(cipher.length);
  const counter = new Uint8Array(n);
  for (let at = 0; at < cipher.length; at += 16) {
    const stream = encrypt(counter);
    for (let j = 0; j < 16 && at + j < cipher.length; j++) out[at + j] = cipher[at + j]! ^ stream[j]!;
    for (let i = 15; i >= 0; i--) {
      counter[i] = (counter[i]! + 1) & 255;
      if (counter[i]) break;
    }
  }
  return out;
}

// ── zlib (RFC 1950/1951), solo descomprimir ──────────────────────────────────────────────────────────────────────────────────
const LENGTH_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LENGTH_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const CODE_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

interface Huffman {
  count: number[];
  symbols: number[];
}
function huffman(lengths: number[]): Huffman {
  const count = new Array<number>(16).fill(0);
  for (const n of lengths) count[n]!++;
  count[0] = 0;
  const next = new Array<number>(16).fill(0);
  for (let i = 1; i < 16; i++) next[i] = next[i - 1]! + count[i - 1]!;
  const symbols: number[] = [];
  lengths.forEach((n, symbol) => {
    if (n) symbols[next[n]!++] = symbol;
  });
  return { count, symbols };
}

/** Descomprime un flujo zlib; `size` es el tamaño final (viene delante en los archivos de Packet Tracer). */
export function inflate(data: Uint8Array, size: number): Uint8Array {
  const out = new Uint8Array(size);
  let at = 2; // cabecera zlib
  let bit = 0;
  let n = 0;
  const bits = (need: number) => {
    let value = 0;
    for (let i = 0; i < need; i++) {
      if (at >= data.length) throw new Error('El archivo está cortado.');
      value |= ((data[at]! >> bit) & 1) << i;
      if (++bit === 8) {
        bit = 0;
        at++;
      }
    }
    return value;
  };
  const decode = (t: Huffman) => {
    let code = 0;
    let first = 0;
    let index = 0;
    for (let len = 1; len < 16; len++) {
      code |= bits(1);
      const count = t.count[len]!;
      if (code - first < count) return t.symbols[index + code - first]!;
      index += count;
      first = (first + count) << 1;
      code <<= 1;
    }
    throw new Error('El archivo está dañado.');
  };
  for (let last = 0; !last; ) {
    last = bits(1);
    const type = bits(2);
    if (type === 0) {
      if (bit) {
        bit = 0;
        at++;
      }
      const length = data[at]! | (data[at + 1]! << 8);
      at += 4;
      out.set(data.subarray(at, at + length), n);
      at += length;
      n += length;
      continue;
    }
    if (type === 3) throw new Error('El archivo está dañado.');
    let literals: number[];
    let distances: number[];
    if (type === 1) {
      literals = Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8));
      distances = new Array<number>(30).fill(5);
    } else {
      const nl = bits(5) + 257;
      const nd = bits(5) + 1;
      const nc = bits(4) + 4;
      const codes = new Array<number>(19).fill(0);
      for (let i = 0; i < nc; i++) codes[CODE_ORDER[i]!] = bits(3);
      const table = huffman(codes);
      const all: number[] = [];
      while (all.length < nl + nd) {
        const symbol = decode(table);
        if (symbol < 16) all.push(symbol);
        else {
          const previous = symbol === 16 ? all[all.length - 1]! : 0;
          const times = symbol === 16 ? 3 + bits(2) : symbol === 17 ? 3 + bits(3) : 11 + bits(7);
          for (let i = 0; i < times; i++) all.push(previous);
        }
      }
      literals = all.slice(0, nl);
      distances = all.slice(nl);
    }
    const lit = huffman(literals);
    const dist = huffman(distances);
    for (;;) {
      const symbol = decode(lit);
      if (symbol === 256) break;
      if (symbol < 256) {
        out[n++] = symbol;
        continue;
      }
      const length = LENGTH_BASE[symbol - 257]! + bits(LENGTH_EXTRA[symbol - 257]!);
      const d = decode(dist);
      const back = DIST_BASE[d]! + bits(DIST_EXTRA[d]!);
      if (back > n) throw new Error('El archivo está dañado.');
      for (let i = 0; i < length; i++, n++) out[n] = out[n - back]!;
    }
  }
  if (n !== size) throw new Error('El archivo está cortado.');
  return out;
}

// ── El archivo ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
const MAX_SIZE = 40_000_000;
const unpack = (data: Uint8Array) => {
  const size = ((data[0]! << 24) | (data[1]! << 16) | (data[2]! << 8) | data[3]!) >>> 0;
  if (!size || size > MAX_SIZE) throw new Error('No reconozco este archivo de Packet Tracer.');
  return inflate(data.subarray(4), size);
};

/** El XML que hay dentro de un .pkt o .pka. */
export function decodePacketTracer(file: Uint8Array): string {
  const n = file.length;
  if (n < 32) throw new Error('No es un archivo de Packet Tracer.');
  let data: Uint8Array;
  // Versiones antiguas (antes de la 5): solo un XOR sobre zlib.
  if (((file[4]! ^ (n - 4)) & 255) === 0x78 && ((file[5]! ^ (n - 5)) & 255) === 0x9c) {
    data = unpack(file.map((v, i) => v ^ (n - i)));
  } else {
    const first = new Uint8Array(n);
    for (let i = 0; i < n; i++) first[i] = file[n - 1 - i]! ^ (n - i * n);
    const plain = eaxDecrypt(new Uint8Array(16).fill(0x89), new Uint8Array(16).fill(0x10), first);
    if (!plain) throw new Error('No pude abrir este archivo: puede ser de una versión de Packet Tracer que todavía no entiendo.');
    const length = plain.length;
    data = unpack(plain.map((v, i) => v ^ (length - i)));
  }
  return utf8(data);
}

/** UTF-8 a texto (Hermes no trae TextDecoder en todas las versiones). */
export function utf8(data: Uint8Array): string {
  const parts: string[] = [];
  let chunk: number[] = [];
  for (let i = 0; i < data.length; ) {
    const a = data[i++]!;
    let code = a;
    if (a >= 0xf0) code = ((a & 7) << 18) | ((data[i++]! & 63) << 12) | ((data[i++]! & 63) << 6) | (data[i++]! & 63);
    else if (a >= 0xe0) code = ((a & 15) << 12) | ((data[i++]! & 63) << 6) | (data[i++]! & 63);
    else if (a >= 0xc0) code = ((a & 31) << 6) | (data[i++]! & 63);
    chunk.push(code);
    if (chunk.length > 8000) {
      parts.push(String.fromCodePoint(...chunk));
      chunk = [];
    }
  }
  parts.push(String.fromCodePoint(...chunk));
  return parts.join('');
}

// ── Qué se saca para estudiar ───────────────────────────────────────────────────────────────────────────────────────────────
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const entities = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) =>
    e[0] === '#' ? String.fromCodePoint(Number(e[1]?.toLowerCase() === 'x' ? `0x${e.slice(2)}` : e.slice(1))) : (ENTITIES[e.toLowerCase()] ?? m),
  );

/** El enunciado (HTML hecho con Word) a texto, con las tablas en filas «a | b». */
export function htmlToText(html: string): string {
  const body = html
    .replace(/<!\[CDATA\[|\]\]>/g, '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/<h[1-6][^>]*>/gi, '\n\n### ')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/t[dh]>/gi, ' | ')
    .replace(/<\/(p|div|h[1-6]|tr|table|ul|ol|li)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  const lines = entities(body)
    .replace(/ /g, ' ')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim());
  // Dentro de las tablas cada celda venía en su párrafo: se juntan en la fila.
  return lines.join('\n').replace(/\n+ *\| */g, ' | ').replace(/( \|)+ *$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}

const all = (text: string, tag: string) => [...text.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => m[1]!);
const one = (text: string, tag: string) => all(text, tag)[0] ?? '';

/**
 * Texto de estudio de un .pkt o .pka: enunciado, equipos, cableado y configuración con la que empieza. En las actividades (.pka)
 * solo se lee la primera red: la que se abre en Packet Tracer. La red de respuesta con la que se corrige no se toca.
 */
export function describePacketTracer(xml: string, name: string): string {
  const pages = all(one(xml, 'INSTRUCTIONS'), 'PAGE');
  const statement = pages.map((p) => htmlToText(/^\s*&lt;/.test(p) ? entities(p) : p)).filter(Boolean).join('\n\n');
  const network = one(xml, 'PACKETTRACER5');
  if (!network) throw new Error('El archivo no trae ninguna red que pueda leer.');

  const names = new Map<string, string>();
  const devices: string[] = [];
  const configs: string[] = [];
  for (const device of all(network, 'DEVICE')) {
    const label = entities(one(device, 'NAME'));
    const type = one(device, 'TYPE');
    if (/Power Distribution/i.test(type)) continue;
    names.set(one(device, 'SAVE_REF_ID'), label);
    const masks = all(device, 'SUBNET').filter(Boolean);
    const ips = all(device, 'IP').filter(Boolean).slice(0, 8).map((ip, i) => (masks[i] ? `${ip} / ${masks[i]}` : ip));
    devices.push(`- ${label} (${type || 'equipo'})${ips.length ? `: ${ips.join(', ')}` : ''}`);
    const lines = all(one(device, 'RUNNINGCONFIG'), 'LINE').map(entities).filter((l) => l.trim() && l.trim() !== '!');
    if (lines.length) configs.push(`### ${label}\n\`\`\`\n${lines.join('\n')}\n\`\`\``);
  }
  const cables = all(network, 'LINK').flatMap((link) => {
    const from = names.get(one(link, 'FROM'));
    const to = names.get(one(link, 'TO'));
    const [a, b] = all(link, 'PORT');
    return from && to ? [`- ${from}${a ? ` ${a}` : ''} ↔ ${to}${b ? ` ${b}` : ''}`] : [];
  });

  const title = entities(one(one(xml, 'INSTRUCTIONS'), 'title') || name.replace(/\.(pka|pkt)$/i, ''));
  return [
    `# ${title.trim()}`,
    statement ? `## Enunciado\n${statement}` : '',
    devices.length ? `## Equipos\n${devices.join('\n')}` : '',
    cables.length ? `## Cableado\n${cables.join('\n')}` : '',
    configs.length ? `## Configuración inicial\n${configs.join('\n\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}
