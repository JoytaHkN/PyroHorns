// P44: cada descarga apunta a un modelo de la lista, con su huella.
import { DOWNLOADS, downloadUrl } from '@/data/downloads';
import { LOCAL_MODELS } from '@/data/models';
import { check, done } from './helpers';

const ids = Object.keys(DOWNLOADS);
check(ids.every((id) => LOCAL_MODELS.some((m) => m.id === id)), 'cada descarga es de un modelo de la lista');
check(ids.every((id) => /^[0-9a-f]{64}$/.test(DOWNLOADS[id]!.sha256)), 'huellas completas');
check(new Set(LOCAL_MODELS.map((m) => m.file)).size === LOCAL_MODELS.length, 'sin archivos repetidos');
check(new Set(LOCAL_MODELS.map((m) => m.bytes)).size === LOCAL_MODELS.length, 'tamaños distintos: al importar se reconoce por tamaño');
check(!DOWNLOADS['nemotron-bolt-e4b'], 'Bolt normal sin licencia declarada: no se descarga (opción B)');
const libres = LOCAL_MODELS.filter((m) => m.id.endsWith('-libre'));
check(libres.length === 7 && libres.every((m) => DOWNLOADS[m.id] && LOCAL_MODELS.some((b) => `${b.id}-libre` === m.id)), 'cada versión sin restricciones tiene base y descarga');
const bolt = DOWNLOADS['nemotron-bolt-uncensored']!;
check(downloadUrl(bolt, 'x.gguf').endsWith('-00001-of-00001.gguf') && downloadUrl(DOWNLOADS['lfm3-1.7b']!, 'LFM3-1.7B-Q4_K_M.gguf') === 'https://huggingface.co/bartowski/LFM3-1.7B-GGUF/resolve/main/LFM3-1.7B-Q4_K_M.gguf', 'direcciones');
done();
