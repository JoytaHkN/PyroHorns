import {
  bases,
  bitDiff,
  cacheLatency,
  caesar,
  capacity,
  cosine,
  crackCaesar,
  diffieHellman,
  humanBytes,
  humanTime,
  modAssign,
  modInverse,
  modPow,
  moved,
  passwordStrength,
  percentile,
  race,
  REPL_SEQUENCES,
  replacement,
  ringAssign,
  rsaDecrypt,
  rsaEncrypt,
  rsaKeys,
  sample,
  schedule,
  sha256,
  softmax,
  subnet,
  tokenBucket,
  tokenize,
  translate,
  utf8,
} from '@/lib/aprender/simuladores';
import { check, done } from './helpers';

// Criptografía
check(caesar('Hola, Mundo', 3) === 'Krod, Pxqgr' && caesar(caesar('Ataque al alba', 7), -7) === 'Ataque al alba', 'César: ida y vuelta, conserva mayúsculas y signos');
const secret = caesar('El mensaje secreto llega mañana por la tarde a la estación de trenes del centro', 11);
check(crackCaesar(secret).shift === 11, `César se rompe por frecuencias (${crackCaesar(secret).shift})`);
check(sha256('') === 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'SHA-256 de vacío');
check(sha256('abc') === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'SHA-256 de «abc»');
check(sha256('a'.repeat(1000)) === '41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3', 'SHA-256 de varios bloques');
check(sha256('ñandú') === '43dbd6bf7148e6e6584eee6d8b61ab8e5dd76374c4587cdabd50a3274e11f9d3', 'SHA-256 con tildes (UTF-8)');
check(JSON.stringify(utf8('ñ€')) === '[195,177,226,130,172]', 'UTF-8 de ñ y €');
const diff = bitDiff(sha256('hola'), sha256('Hola'));
check(diff > 90 && diff < 170, `avalancha: una letra cambia cerca de la mitad de los 256 bits (${diff})`);
check(modPow(5, 6, 23) === 8 && modPow(2, 10, 1000) === 24, 'potencia modular');
check(modInverse(17, 3120) === 2753 && modInverse(6, 9) === null, 'inverso modular');
const dh = diffieHellman(23, 5, 6, 15);
check(dh.A === 8 && dh.B === 19 && dh.aliceSecret === 2 && dh.bobSecret === 2, 'Diffie-Hellman: los dos llegan al mismo secreto');
const k = rsaKeys(61, 53)!;
check(k.n === 3233 && k.phi === 3120 && (k.e * k.d) % k.phi === 1, 'RSA: claves con 61 y 53');
check(rsaDecrypt(rsaEncrypt(65, k), k) === 65 && rsaEncrypt(65, k) !== 65, 'RSA: cifrar y descifrar');
check(rsaKeys(11, 11) === null, 'RSA: primos iguales no sirven');
check(passwordStrength('123456').common && passwordStrength('123456').seconds === 0, 'contraseña de las más usadas');
check(passwordStrength('abcdef').bits === 28 && passwordStrength('Tr3s-Gatos-Azules!').bits > 100, 'bits de entropía');
check(humanTime(0.2) === 'menos de un segundo' && humanTime(7200) === '2 horas' && humanTime(86400 * 365 * 3) === '3 años' && humanTime(1e30) === 'más que la edad del universo', 'tiempos legibles');

// Números
check(bases(10).binary === '0000 1010' && bases(255).hex === '0xFF' && bases(256).width === 16, 'binario y hexadecimal');

// Sistemas operativos
const procs = [
  { name: 'A', arrival: 0, burst: 5 },
  { name: 'B', arrival: 1, burst: 3 },
  { name: 'C', arrival: 2, burst: 1 },
];
const fcfs = schedule(procs, 'fcfs');
check(fcfs.slices.map((s) => `${s.name}${s.start}-${s.end}`).join(' ') === 'A0-5 B5-8 C8-9' && fcfs.avgWait === (0 + 4 + 6) / 3, 'FCFS');
const sjf = schedule(procs, 'sjf');
check(sjf.slices.map((s) => s.name).join('') === 'ACB' && sjf.avgWait < fcfs.avgWait, 'SJF elige el más corto y espera menos');
const rr = schedule(procs, 'rr', 2);
check(rr.slices.map((s) => `${s.name}${s.start}-${s.end}`).join(' ') === 'A0-2 B2-4 C4-5 A5-7 B7-8 A8-9', `Round Robin con quantum 2 (${rr.slices.map((s) => `${s.name}${s.start}-${s.end}`).join(' ')})`);
const idle = schedule([{ name: 'X', arrival: 3, burst: 2 }], 'fcfs');
check(idle.slices[0]!.name === '' && idle.slices[0]!.end === 3, 'la CPU queda ociosa hasta que llega alguien');
const tr = translate(5000, 4096, [3, 7, null]);
check(tr.page === 1 && tr.offset === 904 && tr.physical === 7 * 4096 + 904, 'paginación: página 1 → marco 7');
check(translate(9000, 4096, [3, 7, null]).frame === null && translate(20000, 4096, [3, 7, null]).outOfRange, 'fallo de página y fuera de rango');
let seed = 7;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
check(race(500, false, rand) < 1000, 'sin candado se pierden sumas');
check(race(500, true, rand) === 1000, 'con candado no se pierde ninguna');

// Redes
const s = subnet('192.168.1.130/26')!;
check(s.network === '192.168.1.128' && s.broadcast === '192.168.1.191' && s.mask === '255.255.255.192' && s.hosts === 62 && s.private, 'subred /26');
check(s.first === '192.168.1.129' && s.last === '192.168.1.190' && s.maskBinary === '11111111.11111111.11111111.11000000', 'rango y máscara en binario');
check(subnet('8.8.8.8/32')!.hosts === 1 && !subnet('8.8.8.8/32')!.private && subnet('10.0.0.1/8')!.hosts === 16777214, '/32 y /8');
check(subnet('300.1.1.1/24') === null && subnet('1.2.3.4') === null && subnet('1.2.3.4/33') === null, 'entradas no válidas');

// IA
const toks = tokenize('La criptografía protege tus mensajes.');
check(toks.join('') === 'La criptografía protege tus mensajes.' && toks.length > 5, `tokens: se pegan de vuelta al texto (${toks.length})`);
const p = softmax([3, 1, 0], 1);
check(Math.abs(p.reduce((a, b) => a + b, 0) - 1) < 1e-9 && p[0]! > p[1]! && softmax([3, 1, 0], 0.1)[0]! > 0.99 && softmax([3, 1, 0], 5)[0]! < 0.5, 'temperatura');
check(sample([0.5, 0.3, 0.2], 0.1) === 0 && sample([0.5, 0.3, 0.2], 0.6) === 1 && sample([0.5, 0.3, 0.2], 0.99) === 2, 'muestreo');
check(cosine('el gato duerme en el sofá', 'un gato duerme') > cosine('el gato duerme en el sofá', 'la bolsa sube hoy') && cosine('auto rojo', 'coche rojo') < 1, 'similitud por palabras (sin sinónimos)');

// Diseño de sistemas
check(Math.abs(cacheLatency(0.9, 1, 50) - 6) < 1e-9 && cacheLatency(0, 1, 50) === 51, 'latencia con caché');
const keys = Array.from({ length: 200 }, (_, i) => `clave-${i}`);
const r3 = ringAssign(['A', 'B', 'C'], keys);
const r4 = ringAssign(['A', 'B', 'C', 'D'], keys);
const m3 = modAssign(['A', 'B', 'C'], keys);
const m4 = modAssign(['A', 'B', 'C', 'D'], keys);
check(moved(r3, r4) > 0 && moved(r3, r4) < moved(m3, m4) && Object.keys(r4).every((x) => r4[x] === r3[x] || r4[x] === 'D'), `hash consistente mueve menos (${moved(r3, r4)} vs ${moved(m3, m4)}) y solo hacia el nuevo`);
const tb = tokenBucket(3, 1, [0, 0, 0, 0, 0.5, 2]);
check(tb.map((x) => (x.ok ? 1 : 0)).join('') === '111001', `cubeta de fichas (${tb.map((x) => (x.ok ? 1 : 0)).join('')})`);

// Arquitectura
const lat = [10, 12, 11, 13, 9, 10, 12, 11, 300, 14];
check(percentile(lat, 50) === 11 && percentile(lat, 90) === 14 && percentile(lat, 99) === 300, 'percentiles: la cola la marcan los lentos');
const c = capacity(1_000_000, 10, 3, 0.1, 500);
check(Math.round(c.avgQps) === 116 && Math.round(c.peakQps) === 347 && c.bytesPerDay === 500_000_000, 'cálculo a ojo');
check(humanBytes(500_000_000) === '500 MB' && humanBytes(1_500) === '1.5 KB', 'bytes legibles');

// Reemplazo (P095): los resultados de los libros de texto (Silberschatz) y la anomalía de Belady.
const clasica = [...REPL_SEQUENCES.clasica];
check(replacement(clasica, 3, 'fifo').faults === 15, 'FIFO con 3 marcos en la secuencia clásica: 15 fallos');
check(replacement(clasica, 3, 'lru').faults === 12, 'LRU con 3 marcos: 12 fallos');
check(replacement(clasica, 3, 'opt').faults === 9, 'el óptimo con 3 marcos: 9 fallos');
const belady = [...REPL_SEQUENCES.belady];
check(replacement(belady, 3, 'fifo').faults === 9 && replacement(belady, 4, 'fifo').faults === 10, 'anomalía de Belady: FIFO da MÁS fallos con 4 marcos (9 → 10)');
check(replacement(belady, 3, 'lru').faults === 10 && replacement(belady, 4, 'lru').faults === 8, 'LRU no la tiene: con más marcos, menos fallos (10 → 8)');
check(replacement([...REPL_SEQUENCES.barrido], 5, 'lru').hits === 0 && replacement([...REPL_SEQUENCES.barrido], 5, 'fifo').hits === 0, 'un barrido más largo que la memoria no acierta nunca, ni con LRU ni con FIFO');
const lfu = replacement([1, 1, 1, 2, 3, 2], 2, 'lfu');
check(lfu.steps[4]?.evicted === 2 && lfu.steps[4]?.slots.includes(1), 'LFU conserva el popular y expulsa el poco usado');
check(replacement([1, 2, 1], 2, 'lru').steps.every((st) => st.slots.length === 2) && replacement([], 3, 'lru').faults === 0, 'los huecos siempre son los pedidos y una secuencia vacía no falla');

done();
