import { readFileSync } from 'node:fs';
import { hostPath } from '@/lib/attachments';
import { packSession, unpackSession } from '@/lib/opencode-local';
import { handoffMessage } from '@/lib/smo/agent-relief';
import { check, done } from './helpers';

// El 2026-12-27 Codex, OpenCode y Antigravity recibían la ruta que ve el teléfono (`/data/user/0/…/linux/workspace/…`) como
// carpeta de trabajo. Ellos corren DENTRO de Debian, donde esa ruta es otra carpeta (vacía, o con un solo APK): Codex contestó que
// «no había código fuente» y que «el video no existe aquí». Dentro de Debian el proyecto está en `/workspace/…`.

const store = readFileSync('src/store/agent.ts', 'utf8');
const taller = readFileSync('src/app/taller-chat.tsx', 'utf8');

// ---- Código: lo que corre dentro de Debian no usa `hostPath` ----
const lines = (src: string) => src.split('\n').map((text, i) => ({ n: i + 1, text }));
const insideDebian = /\bcwd\s*:|\bdirectory\s*:|\bagyPrepare\(|\bcliCommand\(|cd '\$\{|codexCall\(/;
const wrong = [...lines(store), ...lines(taller)].filter((l) => l.text.includes('hostPath(') && insideDebian.test(l.text));
check(wrong.length === 0, `ningún proceso de Debian recibe la ruta del teléfono${wrong.length ? ` (${wrong.map((l) => l.n).join(', ')})` : ''}`);

// Codex: la carpeta va al abrir el hilo, al retomarlo y en cada turno (un hilo viejo nació en la carpeta equivocada).
for (const call of ["codexCall('thread/start', { cwd: path", "codexCall('thread/resume', { threadId: hint, cwd: path", "input: [{ type: 'text', text: sent }], cwd: path"]) check(store.includes(call), `Codex lleva la carpeta de Debian: ${call.slice(0, 40)}…`);
// Los demás agentes de Debian.
check(store.includes('agyPrepare(path)') && /cwd: path \}\), share\)/.test(store), 'Antigravity trabaja en la carpeta de Debian');
check(/dshTurnScript\(\{[^\n]*cwd: path,/.test(store), 'DeepSeek Harness trabaja en la carpeta de Debian');
check(/directory: path,/.test(store), 'OpenCode trabaja en la carpeta de Debian');
check(taller.includes('cliCommand(agent, path, options.access)') && taller.includes("cd '${path.replace("), 'los botones de terminal entran a la carpeta de Debian');
// Lo que sí es del teléfono (archivos que lee o escribe la app) sigue con `hostPath`.
check(taller.includes("hostPath(path, linuxState('debian').workspace)") && hostPath('/workspace/repos/a', '/data/x/linux/workspace') === '/data/x/linux/workspace/repos/a', 'los archivos que maneja la app siguen con la ruta del teléfono');

// ---- OpenCode: una sesión guardada solo sirve en la carpeta con que se abrió ----
const packed = unpackSession(packSession('ses_abc', '/workspace/repos/App'));
check(packed.id === 'ses_abc' && packed.directory === '/workspace/repos/App', 'sesión: id y carpeta ida y vuelta');
check(unpackSession('ses_vieja').directory === '/workspace' && unpackSession('ses_vieja').id === 'ses_vieja', 'sesión antigua sin carpeta: se supone /workspace (no coincide con un proyecto, se abre otra)');
check(unpackSession(packSession('ses_x', '/sdcard/IA/Proyectos/Mi App')).directory === '/sdcard/IA/Proyectos/Mi App', 'sesión: la carpeta puede tener espacios');
const opencode = readFileSync('src/lib/opencode-local.ts', 'utf8');
check(opencode.includes('kept.directory === directory') && opencode.includes('packSession(id, directory)'), 'OpenCode solo retoma la sesión abierta en la misma carpeta');

// ---- El relevo dice dónde está el proyecto ----
const work = { steps: [], files: [], lastText: null };
const withProject = handoffMessage({ request: 'Arregla el chat', limited: ['Claude Code'], work, project: '/workspace/repos/App' });
check(withProject.includes('Carpeta del proyecto (dentro de Debian): /workspace/repos/App'), 'el traspaso dice la carpeta del proyecto');
check(!handoffMessage({ request: 'x', limited: ['Claude Code'], work }).includes('Carpeta del proyecto'), 'sin carpeta, el traspaso no inventa una');
check(store.includes('work: st.work, project: path }'), 'el relevo manda la carpeta del proyecto');

done();
