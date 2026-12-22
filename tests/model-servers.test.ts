import { execFileSync } from 'node:child_process';
import { LLAMA, OLLAMA, debianModelPath, isModelName, llamaInstallScript, llamaServeScript, ollamaInstallScript, ollamaPullScript, ollamaServeScript, serverBase, serverLine } from '@/lib/model-servers';
import { check, done } from './helpers';

const valid = (script: string) => {
  try {
    execFileSync('sh', ['-n', '-c', script]);
    return true;
  } catch {
    return false;
  }
};
check(valid(llamaInstallScript()) && valid(ollamaInstallScript()) && valid(ollamaServeScript()) && valid(ollamaPullScript('qwen2.5:3b')), 'los scripts son shell válido');
check(llamaInstallScript().includes('llama-server" --version') && ollamaInstallScript().includes('ollama" --version'), 'prueba de humo de cada servidor');
check(llamaInstallScript().includes(LLAMA.sha256) && llamaInstallScript().includes('sha256sum -c') && ollamaInstallScript().includes(OLLAMA.sha256), 'descargas con huella');
const s = llamaServeScript({ model: "/sdcard/Models/it's.gguf", alias: 'qwen 3b;x', context: 999999, threads: 0 });
check(valid(s) && s.includes('--host 127.0.0.1') && s.includes(`--port ${LLAMA.port}`) && s.includes('-c 131072') && s.includes('-t 1'), 'llama-server solo en local, contexto y hilos acotados');
check(s.includes(`'/sdcard/Models/it'\\''s.gguf'`) && s.includes("--alias 'modelo'"), 'ruta entrecomillada y alias no válido sustituido');
check(ollamaServeScript().includes('OLLAMA_HOST=127.0.0.1:11434') && serverBase('llama') === `http://127.0.0.1:${LLAMA.port}/v1`, 'Ollama solo en local');
check(debianModelPath('/storage/emulated/0/Download/m.gguf') === '/sdcard/Download/m.gguf' && debianModelPath('/data/user/0/app/files/m.gguf') === null, 'ruta del modelo vista desde Debian');
check(isModelName('qwen2.5:3b') && !isModelName('a b') && !isModelName('x;rm'), 'nombres de modelo');
let threw = false;
try {
  ollamaPullScript('x; rm -rf /');
} catch {
  threw = true;
}
check(threw && serverLine('@@listo http://127.0.0.1:1/v1')?.ready === 'http://127.0.0.1:1/v1' && serverLine('hola') === null, 'pull seguro y marca de listo');
done();
