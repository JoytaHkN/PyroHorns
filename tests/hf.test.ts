// Explorar Hugging Face: direcciones, variantes, orden por velocidad y elección del archivo Q4_K_M.
import { CATEGORIES, collect, estimateGB, fileUrl, isFree, order, paramsText, pickFiles, searchUrls } from '@/lib/hf';
import { check, done } from './helpers';

check(CATEGORIES.map((c) => c.id).join() === 'chat,vision,imagen,audio', 'las cuatro categorías');
const urls = searchUrls('chat', 'libre', 'qwen', 30);
check(urls.length === 3 && urls.every((u) => u.includes('filter=gguf') && u.includes('pipeline_tag=text-generation') && u.includes('expand[]=gguf')) && urls[0]!.includes('search=qwen+abliterated'), 'sin restricciones: una búsqueda por palabra clave');
check(searchUrls('audio', 'original', '', 10).length === 3 && !searchUrls('chat', 'original', '', 10)[0]!.includes('search='), 'audio: tres tipos; sin texto, sin «search»');
check(isFree('mradermacher/Qwen3-1.7B-abliterated-GGUF') && isFree('x/y', ['uncensored']) && !isFree('Qwen/Qwen3-4B-GGUF'), 'reconoce los sin restricciones');

const rows = [
  { id: 'a/Big-8B-GGUF', downloads: 100, gguf: { total: 8e9 } },
  { id: 'b/Small-1B-GGUF', downloads: 5, gguf: { total: 1.2e9 } },
  { id: 'c/Small-1B-abliterated-GGUF', downloads: 50, gguf: { total: 1.2e9 } },
  { id: 'd/Mystery-GGUF', downloads: 999 },
  { id: 'a/Big-8B-GGUF', downloads: 100, gguf: { total: 8e9 } },
];
const original = collect([rows], 'original');
check(original.map((f) => f.id).join() === 'a/Big-8B-GGUF,b/Small-1B-GGUF,d/Mystery-GGUF', 'originales: sin repetir y sin las libres');
check(collect([rows], 'libre').map((f) => f.id).join() === 'c/Small-1B-abliterated-GGUF' && collect([rows], 'todos').length === 4 && collect([null, 'x'], 'todos').length === 0, 'libres, todos y respuestas rotas');
check(order(original, 'rapido').map((f) => f.id).join() === 'b/Small-1B-GGUF,a/Big-8B-GGUF,d/Mystery-GGUF', 'más rápido primero; los que no dicen su tamaño, al final');
check(order(original, 'lento')[0]!.id === 'a/Big-8B-GGUF' && order(original, 'populares')[0]!.id === 'd/Mystery-GGUF' && order(original, 'alfabetico')[0]!.id === 'a/Big-8B-GGUF', 'otros órdenes');
check(paramsText(1.7e9) === '1,7 B' && paramsText(350e6) === '350 M' && paramsText(0) === '—' && paramsText(70e9) === '70 B' && Math.abs(estimateGB(8e9) - 4.85) < 0.01, 'tamaños legibles');

const oid = 'a'.repeat(64);
const tree = [
  { type: 'file', path: 'README.md', size: 10 },
  { type: 'file', path: 'M-Q8_0.gguf', lfs: { oid, size: 8e9 } },
  { type: 'file', path: 'M-Q4_K_M.gguf', lfs: { oid, size: 4e9 } },
  { type: 'file', path: 'sub/M-Q4_K_M-imat.gguf', lfs: { oid, size: 3.5e9 } },
  { type: 'file', path: 'mmproj-M-f16.gguf', lfs: { oid, size: 1.2e9 } },
  { type: 'file', path: 'mmproj-M-Q8_0.gguf', lfs: { oid, size: 0.7e9 } },
  { type: 'directory', path: 'sub' },
];
const picked = pickFiles(tree, true)!;
check(picked.model.name === 'M-Q4_K_M-imat.gguf' || picked.model.name === 'M-Q4_K_M.gguf', 'elige un Q4_K_M');
check(pickFiles(tree, true)!.model.name === 'M-Q4_K_M.gguf' && picked.mmproj?.name === 'mmproj-M-Q8_0.gguf' && !picked.split && pickFiles(tree, false)!.mmproj === undefined, 'prefiere el normal al imatrix y el mmproj más liviano solo si es de visión');
check(pickFiles([{ type: 'file', path: 'M-Q8_0.gguf', lfs: { oid, size: 1 } }], false) === null && pickFiles('x', false) === null, 'sin Q4_K_M: nada');
const split = pickFiles([{ type: 'file', path: 'M-Q4_K_M-00001-of-00003.gguf', lfs: { oid, size: 1e9 } }], false)!;
check(split.split, 'un modelo partido se avisa');
check(pickFiles([{ type: 'file', path: 'M-Q4_K_M.gguf', lfs: { oid: 'corto', size: 1 } }], false) === null, 'sin huella válida no se ofrece');
check(fileUrl('a/b', 'sub dir/M Q4.gguf') === 'https://huggingface.co/a/b/resolve/main/sub%20dir/M%20Q4.gguf', 'dirección de descarga con rutas con espacios');
done();
