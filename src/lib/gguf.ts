/**
 * La cabecera de un archivo GGUF: qué modelo es y cuánta memoria pide por token, sin leer los pesos. Sirve para los modelos que
 * el usuario deja en su carpeta y que la app no conoce. Puro: recibe una función que lee un tramo del archivo.
 */
import type { LocalModel } from '@/data/models';

/** Los modelos del usuario llevan este comienzo en su identificador. */
export const PREFIX = 'gguf:';

export interface GgufInfo {
  architecture: string;
  /** `general.type`: «model», «adapter», «mmproj»… */
  type: string;
  name: string;
  layers: number;
  contextLength: number;
  /** Memoria de la caché por token en KB (f16), como en `LocalModel`. */
  kvKBPerToken: number;
}

type Value = number | string | number[] | null;

const CHUNK = 65536;
const SIZE: Record<number, number> = { 0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4, 6: 4, 7: 1, 10: 8, 11: 8, 12: 8 };

export function readGgufInfo(read: (offset: number, length: number) => Uint8Array): GgufInfo {
  let window = new Uint8Array(0);
  let base = 0;
  let at = 0;
  const need = (n: number): DataView => {
    if (at < base || at + n > base + window.length) {
      base = at;
      window = read(at, Math.max(CHUNK, n)) as Uint8Array<ArrayBuffer>;
      if (window.length < n) throw new Error('El archivo está incompleto.');
    }
    return new DataView(window.buffer, window.byteOffset + at - base, n);
  };
  const u32 = () => {
    const v = need(4).getUint32(0, true);
    at += 4;
    return v;
  };
  const u64 = () => {
    const view = need(8);
    const v = view.getUint32(0, true) + view.getUint32(4, true) * 4294967296;
    at += 8;
    return v;
  };
  const text = () => {
    const length = u64();
    if (length > 65535) {
      // Textos enormes (plantillas) que no hacen falta: se saltan.
      at += length;
      return '';
    }
    need(length);
    const bytes = window.subarray(at - base, at - base + length);
    at += length;
    let out = '';
    for (const b of bytes) out += String.fromCharCode(b);
    try {
      return decodeURIComponent(escape(out));
    } catch {
      return out;
    }
  };
  const scalar = (type: number): number => {
    const view = need(SIZE[type]!);
    at += SIZE[type]!;
    if (type === 0 || type === 7) return view.getUint8(0);
    if (type === 1) return view.getInt8(0);
    if (type === 2) return view.getUint16(0, true);
    if (type === 3) return view.getInt16(0, true);
    if (type === 4) return view.getUint32(0, true);
    if (type === 5) return view.getInt32(0, true);
    if (type === 6) return view.getFloat32(0, true);
    if (type === 12) return view.getFloat64(0, true);
    return view.getUint32(0, true) + view.getUint32(4, true) * 4294967296;
  };

  const magic = need(4);
  if (magic.getUint32(0, true) !== 0x46554747) throw new Error('No es un archivo GGUF.');
  at = 4;
  u32(); // versión
  u64(); // tensores
  const pairs = u64();
  const meta = new Map<string, Value>();
  for (let i = 0; i < pairs; i++) {
    const key = text();
    // Desde aquí vienen listas de cientos de miles de elementos y ya está todo lo que se usa.
    if (key.startsWith('tokenizer.')) break;
    const type = u32();
    let value: Value = null;
    if (type === 8) value = text();
    else if (type === 9) {
      const inner = u32();
      const count = u64();
      if (inner === 8) for (let j = 0; j < count; j++) text();
      else if (count <= 4096) value = Array.from({ length: count }, () => scalar(inner));
      else at += count * SIZE[inner]!;
    } else value = scalar(type);
    meta.set(key, value);
  }

  const str = (k: string) => (typeof meta.get(k) === 'string' ? (meta.get(k) as string) : '');
  const architecture = str('general.architecture');
  const num = (k: string) => {
    const v = meta.get(`${architecture}.${k}`);
    return typeof v === 'number' ? v : Array.isArray(v) ? Math.max(0, ...v) : 0;
  };
  const layers = num('block_count');
  const heads = num('attention.head_count') || 1;
  const perHead = num('embedding_length') / heads;
  const key = num('attention.key_length') || perHead;
  const value = num('attention.value_length') || perHead;
  const kv = meta.get(`${architecture}.attention.head_count_kv`);
  // Algunos modelos mezclan capas sin atención: la lista dice cuántas cabezas guarda cada capa.
  const kvHeads = Array.isArray(kv) ? kv.reduce((a, b) => a + b, 0) : layers * (typeof kv === 'number' ? kv : heads);
  return {
    architecture,
    type: str('general.type'),
    name: str('general.name'),
    layers,
    contextLength: num('context_length'),
    kvKBPerToken: Math.round((kvHeads * (key + value) * 2) / 1024),
  };
}

/** Solo los que sirven para conversar: fuera complementos, adaptadores, buscadores, imágenes y trozos sueltos. */
export function userModel(name: string, size: number, info: GgufInfo): LocalModel | null {
  if (info.layers <= 0 || info.type === 'adapter' || info.type === 'mmproj' || /^(clip|bert|nomic-bert|t5encoder)$/.test(info.architecture)) return null;
  if (/-(?!00001)\d{5}-of-\d{5}\.gguf$/i.test(name)) return null;
  const quant = /(?:^|[-_.])((?:IQ|Q)\d[A-Z0-9_]*|F16|F32|BF16)(?=[-_.]|$)/i.exec(name)?.[1]?.toUpperCase() ?? '';
  const context = info.contextLength || 8192;
  return {
    id: `${PREFIX}${name}`,
    name: info.name && !/^[0-9a-f]{12,}$/i.test(info.name) ? info.name : name.replace(/\.gguf$/i, ''),
    file: name,
    quant,
    bytes: size,
    role: 'De tu carpeta',
    thinking: /qwen3|lfm3|lfm2\.5|nemotron|smollm3|deepseek|gpt-oss|r1\b|think|reason/i.test(`${info.architecture} ${name}`),
    tools: false,
    defaultCtx: Math.min(8192, context),
    deepCtx: Math.min(16384, context),
    kvKBPerToken: info.kvKBPerToken || 128,
  };
}
