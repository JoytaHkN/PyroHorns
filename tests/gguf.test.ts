import { readGgufInfo, userModel } from '@/lib/gguf';
import { treeUriToPath, modelSearchFolders, SHARED_MODELS_DIR } from '@/lib/model-files';
import { check, done } from './helpers';

// Un GGUF mínimo hecho aquí.
const parts: Buffer[] = [];
const u32 = (v: number) => { const b = Buffer.alloc(4); b.writeUInt32LE(v); return b; };
const u64 = (v: number) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(v)); return b; };
const str = (s: string) => Buffer.concat([u64(Buffer.byteLength(s)), Buffer.from(s)]);
const pair = (key: string, type: number, value: Buffer) => parts.push(str(key), u32(type), value);
pair('general.architecture', 8, str('qwen3'));
pair('general.name', 8, str('Mi Modelo ñ'));
pair('qwen3.block_count', 4, u32(28));
pair('qwen3.embedding_length', 4, u32(2048));
pair('qwen3.attention.head_count', 4, u32(16));
pair('qwen3.attention.head_count_kv', 4, u32(8));
pair('qwen3.attention.key_length', 4, u32(128));
pair('qwen3.attention.value_length', 4, u32(128));
pair('qwen3.context_length', 4, u32(32768));
const file = Buffer.concat([Buffer.from('GGUF'), u32(3), u64(0), u64(parts.length / 3 + 1), ...parts, str('tokenizer.ggml.tokens'), u32(9)]);
const info = readGgufInfo((o, n) => new Uint8Array(file.subarray(o, o + n)));
check(info.architecture === 'qwen3' && info.name === 'Mi Modelo ñ' && info.layers === 28 && info.contextLength === 32768 && info.kvKBPerToken === 112, 'lee la cabecera y calcula la memoria por token (112 KB, como Qwen3 1.7B)');
let bad = false;
try { readGgufInfo(() => new Uint8Array(65536)); } catch { bad = true; }
check(bad, 'rechaza lo que no es GGUF');

const model = userModel('mi-modelo-Q4_K_M.gguf', 1_000_000_000, info)!;
check(model.id === 'gguf:mi-modelo-Q4_K_M.gguf' && model.quant === 'Q4_K_M' && model.thinking && model.defaultCtx === 8192 && model.deepCtx === 16384, 'se ofrece como modelo de chat');
check(userModel('mmproj.gguf', 1, { ...info, type: 'mmproj' }) === null && userModel('e.gguf', 1, { ...info, architecture: 'bert' }) === null && userModel('sd.gguf', 1, { ...info, layers: 0 }) === null && userModel('x-00002-of-00003.gguf', 1, info) === null && userModel('x-00001-of-00003.gguf', 1, info) !== null, 'complementos, buscadores, imágenes y trozos sueltos no');

check(treeUriToPath('content://com.android.externalstorage.documents/tree/primary%3AIA%2FModelos%20GGUF') === '/storage/emulated/0/IA/Modelos GGUF', 'carpeta del teléfono');
check(treeUriToPath('content://com.android.externalstorage.documents/tree/1A2B-3C4D%3Agguf') === '/storage/1A2B-3C4D/gguf' && treeUriToPath('content://com.android.providers.downloads.documents/tree/downloads') === '/storage/emulated/0/Download' && treeUriToPath('content://com.google.android.apps.docs.storage/tree/x') === null, 'tarjeta, Descargas y la nube no');
check(modelSearchFolders('all', '/a', '/sdcard/Mis').join('|') === `/sdcard/Mis|${SHARED_MODELS_DIR}/GGUF|${SHARED_MODELS_DIR}|/a` && modelSearchFolders('app', '/a', '/sdcard/Mis').join() === '/a', 'orden de las carpetas');
done();
