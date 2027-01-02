// P120: chats del Taller con su propio agente que no se pisan (servidores compartidos y cola de Antigravity).
import { readFileSync } from 'node:fs';
import { check, done } from './helpers';

const agent = readFileSync('src/store/agent.ts', 'utf8');
const oc = readFileSync('src/lib/opencode-local.ts', 'utf8');

// Codex: una sola apertura del servidor compartida, y sin cerrarlo con otro turno en marcha.
check(agent.includes('let codexReady: Promise<void> | null = null;') && agent.includes('if (codexReady) await codexReady;'), 'Codex: el segundo chat espera a que el servidor termine de abrirse');
check(/r\.agent === 'codex'\)\) \{\s*throw new Error\('Otra conversación de Codex/.test(agent), 'Codex: no se cambia de cuenta con otro turno de Codex en marcha');
check(agent.indexOf("r.agent === 'codex'))") < agent.indexOf('agentStop(codex.id);\n      codex = null;'), 'Codex: la comprobación va antes de cerrar el servidor');
// OpenCode: lo mismo con su servidor.
check(oc.includes('turnosAbiertos - propios > 0') && oc.includes('Otra conversación de OpenCode'), 'OpenCode: no se cambia de cuenta con otro turno en marcha');
check(oc.includes('turnosAbiertos++') && oc.includes('turnosAbiertos--') && oc.includes('ensureOpenCodeServer(1)'), 'OpenCode: cada turno se cuenta y no se cuenta a sí mismo');
// Antigravity: el turno que espera su vez se puede detener.
check(agent.includes('running.set(path, { agent: \'agy\', abort: enCola });') && agent.includes('if (enCola.signal.aborted) {\n        release();'), 'Antigravity: «Detener» saca de la cola al turno que espera y suelta su turno');
// Todo lo demás del Taller va por proyecto.
check(['working', 'turnAccess', 'running', 'pathOfProcess', 'textKeys', 'reliefs', 'codexResume'].every((n) => new RegExp(`const ${n} = new Map<string,`).test(agent)), 'el estado vivo del Taller está indexado por proyecto');
done();
