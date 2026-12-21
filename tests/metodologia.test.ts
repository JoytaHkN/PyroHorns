import { toolsFor, gate, systemPrompt, runTool, type Shell } from '@/lib/cloud-agent';
import { GRAPHIFY_VERSION, graphifyInstallScript } from '@/lib/graphify';
import { METHOD_END, METHOD_START, UNDERSTAND, applyScript, graphQueryScript, methodBlock, proxyEnv, removeScript, understandInstallScript } from '@/lib/metodologia';
import { agentScript } from '@/lib/agent-chat';
import { check, done } from './helpers';

// El bloque: una sola fuente, con marcas, y solo lo que se activó.
const both = methodBlock({ map: true, understand: true });
check(both.startsWith(METHOD_START) && both.endsWith(METHOD_END), 'el bloque va entre marcas');
check(both.includes('graphify query') && both.includes('/understand-chat'), 'menciona mapa y entender');
const mapOnly = methodBlock({ map: true, understand: false });
check(mapOnly.includes('graphify query') && !mapOnly.includes('/understand'), 'sin entender no habla de /understand');
check(!methodBlock({ map: false, understand: true }).includes('graphify query'), 'sin mapa no habla de graphify');

// Aplicar: idempotente, no pisa lo del usuario, no ensucia los commits.
const apply = applyScript("/workspace/repos/mi proyecto's", { map: true, understand: false });
check(apply.includes("cd '/workspace/repos/mi proyecto'\\''s'"), 'la ruta se cita bien');
check(apply.includes(`sed '/^${METHOD_START}$/,/^${METHOD_END}$/d'`) && apply.includes("cat >> \"$f\" <<'PYROHORNS_EOF'"), 'quita el bloque viejo y escribe el nuevo');
check(apply.includes("grep -qs '@AGENTS.md' CLAUDE.md ||"), 'Claude importa AGENTS.md solo si falta');
check(apply.includes('graphify-out/') && apply.includes('.git/info/exclude'), 'el mapa no entra en los commits');
check(apply.includes('.gitattributes'), 'el .gitattributes que crea el hook de Graphify tampoco');
check(apply.includes('graphify hook install') && apply.includes('graphify claude install') && apply.includes('graphify update .'), 'hook, aviso de Claude y primer mapa');
check(apply.includes(`pipx install graphifyy==${GRAPHIFY_VERSION}`), 'Graphify en la versión fijada');
const noMap = applyScript('/p', { map: false, understand: true });
check(!noMap.includes('graphify hook') && !noMap.includes('pipx'), 'sin mapa no instala Graphify');
check(graphifyInstallScript().includes('command -v graphify >/dev/null ||'), 'no reinstala si ya está');

// Quitar.
const rm = removeScript('/p');
check(rm.includes('graphify claude uninstall') && rm.includes(METHOD_START), 'quita avisos y bloque');
check(rm.includes('[ -s "$f" ] || rm -f "$f"'), 'no deja un AGENTS.md vacío');

// Understand Anything fijado por commit y huella.
const ua = understandInstallScript();
check(ua.includes(UNDERSTAND.commit) && ua.includes(`${UNDERSTAND.installSha256}  `), 'commit y huella fijados');
check(ua.includes('sha256sum -c -') && ua.indexOf('sha256sum -c -') < ua.indexOf('bash "$t" codex'), 'verifica la huella antes de ejecutar');
check(/^[0-9a-f]{40}$/.test(UNDERSTAND.commit) && /^[0-9a-f]{64}$/.test(UNDERSTAND.installSha256), 'formatos válidos');

// Proxy: solo direcciones http(s), todo citado.
check(proxyEnv('', 'k') === '' && proxyEnv('ftp://x', 'k') === '' && proxyEnv("http://a'; rm -rf /", 'k') === '', 'rechaza direcciones raras');
check(proxyEnv('http://10.0.0.2:3001', '') === "export ANTHROPIC_BASE_URL='http://10.0.0.2:3001'; ", 'sin clave solo la dirección');
check(proxyEnv('http://10.0.0.2:3001', "a'b").includes("ANTHROPIC_AUTH_TOKEN='a'\\''b'"), 'la clave se cita');
const script = agentScript('/p', { access: 'edits' }, undefined, proxyEnv('http://h:1', 'k'));
check(script.startsWith('export ANTHROPIC_BASE_URL=') && script.includes("cd '/p' &&"), 'el proxy va antes de abrir Claude');
check(!agentScript('/p', { access: 'edits' }).includes('ANTHROPIC'), 'sin proxy no cambia nada');

// Agente de Nube: graph_query solo con la metodología aplicada.
check(!toolsFor('edits').some((t) => t.function.name === 'graph_query'), 'sin mapa no hay graph_query');
check(toolsFor('plan', true)[0]?.function.name === 'graph_query' && gate('plan', 'graph_query') === 'auto', 'con mapa se ofrece y es de solo lectura');
check(systemPrompt('/p', 'edits', true).includes('graph_query') && !systemPrompt('/p', 'edits').includes('graph_query'), 'el aviso al modelo depende del mapa');
check(graphQueryScript('/p', 'qué usa X?').includes("graphify query 'qué usa X?'"), 'la pregunta se cita');
const calls: string[] = [];
const shell: Shell = async (s) => (calls.push(s), { code: 0, output: 'respuesta del mapa' });
const out = await runTool('graph_query', { question: 'cómo se conecta A con B' }, '/p', shell);
check(out === 'respuesta del mapa' && calls[0]?.includes('graphify query'), 'graph_query ejecuta graphify query');

// Pérdida de datos: AGENTS.md sin salto final y bloque sin marca de fin.
{
  const { execFileSync } = require('node:child_process');
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pyro-'));
  const f = path.join(dir, 'AGENTS.md');
  const sh = (cmd: string) => execFileSync('sh', ['-c', `cd '${dir}'; f=AGENTS.md; ${cmd}`]).toString();
  fs.writeFileSync(f, 'linea1\nultima sin salto');
  const strip = removeScript('/x').split('\n').find((l: string) => l.startsWith('[ -f')) as string;
  const nl = applyScript('/x', { map: false, understand: false }).split('\n').find((l: string) => l.startsWith('[ -s "$f" ] && [ -n')) as string;
  sh(`${nl}; printf '%s\\n' '${METHOD_START}' x '${METHOD_END}' >> AGENTS.md; ${strip}`);
  const out = fs.readFileSync(f, 'utf8');
  if (out !== 'linea1\nultima sin salto\n') throw new Error(`se perdió texto del usuario: ${JSON.stringify(out)}`);
  fs.writeFileSync(f, `a\n${METHOD_START}\nsin fin\nb\n`);
  sh(strip);
  if (fs.readFileSync(f, 'utf8') !== `a\n${METHOD_START}\nsin fin\nb\n`) throw new Error('sin marca de fin no debe borrar nada');
  console.log('ok    - AGENTS.md sin salto final y sin marca de fin no pierde texto');
}

check(apply.includes('exit 3') && apply.indexOf('exit 3') < apply.indexOf('cat >> "$f"'), 'sin Graphify instalado sale con error antes de tocar AGENTS.md');
check(apply.includes('warn=1') && apply.includes('con avisos'), 'los avisos cambian el mensaje final');
check(!noMap.includes('exit 3'), 'sin mapa no exige Graphify');

// «Quitar» deshace CLAUDE.md solo si lo creó la app.
{
  const { execFileSync } = require('node:child_process');
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const run = (claude: string) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pyro-'));
    fs.writeFileSync(path.join(dir, 'CLAUDE.md'), claude);
    const script = removeScript(dir).split('\n').filter((l: string) => !l.startsWith('command -v graphify')).join('\n');
    execFileSync('sh', ['-c', script]);
    return fs.existsSync(path.join(dir, 'CLAUDE.md')) ? fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8') : null;
  };
  if (run('\n@AGENTS.md\n') !== null) throw new Error('Quitar debía borrar el CLAUDE.md creado por la app');
  if (run('# mío\n@AGENTS.md\n') !== '# mío\n@AGENTS.md\n') throw new Error('Quitar no debe tocar un CLAUDE.md con contenido del usuario');
  console.log('ok    - Quitar borra solo el CLAUDE.md que creó la app');
}

// Estado del proyecto: el guion se ejecuta sobre una carpeta temporal.
{
  const { execFileSync } = require('node:child_process');
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { parseStatus, statusScript } = require('@/lib/metodologia');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pyro-'));
  const read = () => parseStatus(execFileSync('sh', ['-c', statusScript(dir)]).toString());
  const vacio = read();
  if (vacio.block || vacio.claude || vacio.hook || vacio.graph !== 0) throw new Error('proyecto vacío: nada aplicado');
  fs.writeFileSync(path.join(dir, 'AGENTS.md'), `${METHOD_START}\nx\n${METHOD_END}\n`);
  fs.writeFileSync(path.join(dir, 'CLAUDE.md'), '@AGENTS.md\n');
  fs.mkdirSync(path.join(dir, 'graphify-out'));
  fs.writeFileSync(path.join(dir, 'graphify-out', 'graph.json'), '{}');
  const lleno = read();
  if (!lleno.block || !lleno.claude || lleno.graph <= 0) throw new Error('el estado no detecta lo aplicado');
  console.log('ok    - el estado del proyecto lee bloque, CLAUDE.md y mapa');
}
done();
