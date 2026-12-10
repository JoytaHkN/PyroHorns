import { previewLine, previewPort, previewScript } from '@/lib/preview';
import { check, done } from './helpers';

check(previewPort('/workspace/a') === previewPort('/workspace/a') && previewPort('/workspace/a') !== previewPort('/workspace/b'), 'un puerto fijo por proyecto');
check([3000, 5173, 8000, 8080].every((p) => p !== previewPort('/workspace/a')) && previewPort('x') >= 8700 && previewPort('x') < 8790, 'fuera de los habituales');
const s = scriptFor("/workspace/l'a", false);
check(s.includes("cd '/workspace/l'\\''a'") && s.includes('--bind 127.0.0.1') && s.includes('has dev && app dev'), 'cita la ruta y solo escucha en el teléfono');
check(scriptFor('/w', true).includes('has dev && { echo @@encendido'), 'si ya hay servidor, no arranca otro');
const url = previewLine('  \u001b[32m➜\u001b[39m  Local:   \u001b[36mhttp://localhost:\u001b[1m5173\u001b[22m/\u001b[39m');
check(url?.kind === 'url' && url.url === 'http://localhost:5173/', `dirección de Vite ${JSON.stringify(url)}`);
check(previewLine('@@pagina universo.html')?.kind === 'page' && previewLine('@@instalando Python')?.kind === 'installing' && previewLine('hola') === null, 'marcas');
done();

function scriptFor(path: string, running: boolean) {
  return previewScript(path, running);
}
