// P065: «Probadores con IA» (mobile-agent-testers, MIT) en un repositorio aparte, con el APK de las Actions del proyecto.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  BAJAR_APK,
  BRIEF_PYROHORNS_TEXTO,
  MOTORES,
  PERSONAS,
  PERSONAS_POR_DEFECTO,
  SECRETO_SH,
  briefDe,
  estadoScript,
  hallazgosOrdenados,
  lanzamientoValido,
  lanzarScript,
  leerDeteccion,
  leerEstado,
  leerRecogida,
  leerRun,
  leerRunId,
  mensajeParaTaller,
  prepararScript,
  recogerScript,
  repoDeRemoto,
  rutaEnTelefono,
  runScript,
  secretoOpencodeScript,
} from '@/lib/probadores';
import { PANTALLAS_EXCLUIDAS } from '@/lib/herramientas';
import { tabIdFor } from '@/lib/tab-routing';
import { check, done } from './helpers';

const leer = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const sintaxis = (script: string) => {
  try {
    execFileSync('bash', ['-n'], { input: script });
    return true;
  } catch {
    return false;
  }
};

// --- Decisiones del usuario (2026-12-31) ---
check(PERSONAS_POR_DEFECTO.join(',') === 'grace,anna,lucia,malik,kenji,olga,mehmet', 'los 7 teléfonos elegidos por defecto');
check(!PERSONAS.some((p) => p.id === 'ravi'), 'sin «ravi» (Android 10 no traduce el APK arm64)');
check(MOTORES.map((m) => m.id).join(',') === 'claude,opencode,codex', 'tres motores: Claude, OpenCode y Codex');
check(MOTORES.find((m) => m.id === 'claude')!.secreto === 'CLAUDE_CODE_OAUTH_TOKEN' && MOTORES.find((m) => m.id === 'opencode')!.secreto === 'LLM_API_KEY' && MOTORES.find((m) => m.id === 'codex')!.secreto === 'OPENAI_API_KEY', 'cada motor con el secreto que pide la plantilla');
check(MOTORES.find((m) => m.id === 'opencode')!.modelos.every((x) => x.id.startsWith('opencode:opencode/')), 'OpenCode con modelos de Zen (la clave de opencode.ai)');

// --- Datos del proyecto ---
check(repoDeRemoto('https://github.com/JoytaHkN/PyroHorns.git') === 'JoytaHkN/PyroHorns' && repoDeRemoto('git@github.com:ana/mi-app.git') === 'ana/mi-app' && repoDeRemoto('https://gitlab.com/a/b') === null, 'repositorio desde el remoto');
const det = leerDeteccion('REMOTO:https://github.com/ana/app\nAPPID:\nGRADLE:com.ejemplo.app\n');
check(det.repo === 'ana/app' && det.appId === 'com.ejemplo.app', 'id de Android de Gradle si no hay app.json');
check(leerDeteccion('REMOTO:\nAPPID:io.github.joytahkn.pyrohorns\n').appId === 'io.github.joytahkn.pyrohorns', 'id de Android de app.json');
check(briefDe('JoytaHkN/PyroHorns') === 'briefs/pyrohorns.md' && briefDe('ana/otra') === 'AGENT_BRIEF.md', 'instrucciones de PyroHorns solo para PyroHorns');

// --- Lanzar: valida todo antes de construir la orden ---
const ok = { appRepo: 'JoytaHkN/PyroHorns', appId: 'io.github.joytahkn.pyrohorns', personas: ['grace', 'anna'], modelo: 'sonnet' };
check(lanzamientoValido(ok) === null, 'un lanzamiento válido');
check(!!lanzamientoValido({ ...ok, appRepo: 'a/b; rm -rf /' }) && !!lanzamientoValido({ ...ok, appId: "x'; id" }) && !!lanzamientoValido({ ...ok, personas: [] }) && !!lanzamientoValido({ ...ok, personas: ['nadie'] }) && !!lanzamientoValido({ ...ok, modelo: 'gpt; id' }), 'rechaza repo, id, teléfonos o modelo raros');
let lanzo = '';
try {
  lanzarScript({ ...ok, appId: 'mal id' });
} catch (e) {
  lanzo = String(e);
}
check(lanzo.includes('id de Android'), 'no construye la orden con datos inválidos');
const l = lanzarScript(ok);
check(l.includes("-f android_personas='grace,anna'") && l.includes("-f ios_personas='none'") && l.includes("-f android_build='bash pyrohorns/bajar-apk.sh JoytaHkN/PyroHorns'") && l.includes("-f apk_path='app-descargado.apk'") && l.includes("-f brief='briefs/pyrohorns.md'") && l.includes("-f model='sonnet'"), 'la orden del flujo con el APK de Actions, sin iOS');
check(l.includes("date -u -d '-60 sec'") && l.includes('RUN_ID:'), 'busca el run recién lanzado con margen de reloj');
check(leerRunId('…\nRUN_ID:52909285918\n') === 52909285918 && leerRunId('SIN_RUN') === null, 'lee el número del run');

// --- Guiones: sintaxis de bash válida ---
for (const [n, s] of [
  ['preparar', prepararScript()],
  ['estado', estadoScript()],
  ['lanzar', l],
  ['run', runScript(1)],
  ['recoger', recogerScript(1)],
  ['opencode', secretoOpencodeScript()],
  ['bajar-apk', BAJAR_APK],
  ['secreto.sh', SECRETO_SH],
] as const)
  check(sintaxis(s), `${n}: bash -n sin errores`);

// --- Preparar: lo que exige la plantilla y nada privado en el repositorio ---
const prep = prepararScript();
check(prep.includes('--template pierridotite/mobile-agent-testers') && prep.includes('--public'), 'crea el repositorio público desde la plantilla');
check(prep.includes('openssl genpkey -algorithm RSA') && prep.includes('chmod 600 "$PRIV"') && prep.includes('-pubout -out results_public.pem'), 'clave propia: la privada con permisos 600, solo la pública al repositorio');
check(!/git add[^\n]*\.pem"?\s*$/m.test(prep.replace('results_public.pem', '')) && !prep.includes('git add -A') && !prep.includes('git add .'), 'solo añade archivos con nombre (nunca la clave privada)');
check(prep.includes('openssl rand -hex 32 | gh secret set ARTIFACT_PASSPHRASE'), 'ARTIFACT_PASSPHRASE sin pasar por la orden');
check(prep.includes('gh workflow disable') && prep.includes('.path!=".github/workflows/agent-testers.yml"'), 'solo queda encendido el flujo de probadores');
check(prep.includes('GH_TOKEN: ${{ secrets.APK_TOKEN || github.token }}'), 'el paso del APK recibe un token para leer las Actions');

// El parche del flujo, sobre un trozo con la forma del original (y sin duplicarse la segunda vez).
const dir = mkdtempSync(join(tmpdir(), 'probadores-'));
mkdirSync(join(dir, '.github/workflows'), { recursive: true });
const flujo = '      - name: Build APK\n        env:\n          APP_DIR: x\n          BUILD_COMMAND: ${{ inputs.android_build }}\n          BUILD_ARGS: ${{ inputs.build_args }}\n';
writeFileSync(join(dir, '.github/workflows/agent-testers.yml'), flujo);
const parche = /python3 - <<'PH_PY'\n([\s\S]*?)PH_PY/.exec(prep)![1]!;
execFileSync('python3', ['-I', '-c', parche], { cwd: dir });
execFileSync('python3', ['-I', '-c', parche], { cwd: dir });
const parcheado = readFileSync(join(dir, '.github/workflows/agent-testers.yml'), 'utf8');
check((parcheado.match(/GH_TOKEN: \$\{\{ secrets\.APK_TOKEN \|\| github\.token \}\}/g) ?? []).length === 1 && parcheado.includes('BUILD_COMMAND: ${{ inputs.android_build }}\n          GH_TOKEN:'), 'el parche entra una vez, justo después de BUILD_COMMAND');

// --- Bajar el APK: comprueba el repositorio y no sale de su carpeta ---
check(BAJAR_APK.includes('*[!A-Za-z0-9._/-]*|*..*') && BAJAR_APK.includes('select(.expired | not)') && BAJAR_APK.includes('head_branch == "main"'), 'solo APK vigentes de main y repositorio comprobado');
check(BAJAR_APK.includes('not n.startswith(("/", ".."))'), 'no extrae rutas que se salgan de la carpeta');

// --- Llaves: nunca en la orden ni en el disco ---
check(SECRETO_SH.includes('read -rsp') && SECRETO_SH.includes("printf '%s' \"$V\" | gh secret set") && SECRETO_SH.includes('unset V'), 'la llave se pega oculta y va por tubería a GitHub');
check(SECRETO_SH.includes('claude setup-token') && SECRETO_SH.includes('platform.openai.com/api-keys') && SECRETO_SH.includes('Public repositories (read-only)'), 'cada llave con su explicación');
const oc = secretoOpencodeScript();
check(oc.includes('| gh secret set LLM_API_KEY') && !/gh secret set LLM_API_KEY[^\n]*--body/.test(oc), 'la clave de OpenCode sale de su auth.json por tubería');

// --- Instrucciones de PyroHorns ---
check(BRIEF_PYROHORNS_TEXTO.includes('Read AGENT_BRIEF.md first') && BRIEF_PYROHORNS_TEXTO.includes('only in Spanish') && BRIEF_PYROHORNS_TEXTO.includes('in Spanish'), 'se suma al brief general, app en español e informes en español');
check(/download AI models/.test(BRIEF_PYROHORNS_TEXTO) && /sign in to any account/.test(BRIEF_PYROHORNS_TEXTO) && /all files access/.test(BRIEF_PYROHORNS_TEXTO), 'fuera de alcance: modelos, cuentas y acceso a todos los archivos');

// --- Estado del run y de la recogida ---
check(leerEstado('REPO:ana/pyrohorns-probadores\nCLAVE:si\nSECRETOS:ARTIFACT_PASSPHRASE CLAUDE_CODE_OAUTH_TOKEN \n').secretos.includes('CLAUDE_CODE_OAUTH_TOKEN'), 'lee los secretos guardados');
check(!leerEstado('SIN_PREPARAR\n').preparado, 'sin preparar');
const run = leerRun('RUN_JSON:{"status":"in_progress","conclusion":"","url":"https://github.com/x","jobs":[{"name":"plan","status":"completed","conclusion":"success"},{"name":"build-android","status":"completed","conclusion":"success"},{"name":"ios","status":"completed","conclusion":"skipped"},{"name":"android (grace, light, en-US)","status":"in_progress","conclusion":null},{"name":"android (anna, light, en-GB)","status":"completed","conclusion":"success"}]}');
check(!!run && run.estado === 'en-curso' && run.telefonos.length === 3 && run.telefonos.filter((t) => t.terminado).length === 2 && !run.fallaApk, 'cuenta los teléfonos y no el plan ni el APK');
check(leerRun('RUN_JSON:{"status":"completed","conclusion":"failure","url":"u","jobs":[{"name":"build-android","status":"completed","conclusion":"failure"}]}')!.fallaApk, 'avisa si falló el paso del APK');
const rec = recogerScript(52909285918);
check(rec.includes('bash scripts/collect.sh 52909285918 "" /workspace/probadores/52909285918'), 'descifra en /workspace/probadores/<run> con la clave privada del teléfono');
// El resumen de verdad (python del guion) sobre resultados inventados: uno sin llave y otro con hallazgos y capturas.
const res = mkdtempSync(join(tmpdir(), 'probadores-res-'));
mkdirSync(join(res, 'grace/results/grace'), { recursive: true });
writeFileSync(join(res, 'grace/results/grace/facts.json'), JSON.stringify({ agent: { status: 'auth', ended: 'model api', costUsd: 0 }, screens: { taken: 0 }, app: { crashes: 0 } }));
mkdirSync(join(res, 'anna/results/anna'), { recursive: true });
writeFileSync(join(res, 'anna/results/anna/facts.json'), JSON.stringify({ agent: { status: 'success', costUsd: 0.21 }, screens: { taken: 18 }, app: { crashes: 1, notResponding: 1 } }));
writeFileSync(join(res, 'anna/results/anna/findings.json'), JSON.stringify({ score: 6, issues: [{ title: 'Texto de ejemplo cortado', severity: 'major', screen: 'Taller', screens: ['05', '../x'] }] }));
writeFileSync(join(res, 'anna/results/anna/05.png'), 'x');
writeFileSync(join(res, 'anna/results/anna/report.md'), '# Informe de ejemplo');
const py = /<<'PH_PY'\n([\s\S]*?)PH_PY/.exec(rec)![1]!;
const salidaPy = execFileSync('python3', ['-I', '-', res], { input: py }).toString();
const real = leerRecogida(salidaPy);
const g = real?.personas.find((p) => p.persona === 'grace');
const a = real?.personas.find((p) => p.persona === 'anna');
check(!!g && g.hallazgos.length === 0 && g.error === 'no pudo entrar al modelo (falta la llave o caducó)', 'sin informe: dice por qué (aquí, sin llave)');
check(!!a && a.nota === 6 && a.costo === 0.21 && a.capturas === 18 && a.cierres === 2 && !a.error && a.informe!.endsWith('anna/report.md'), 'con informe: nota, costo, capturas y cierres de la app');
check(!!a && a.hallazgos[0]!.capturas.length === 1 && a.hallazgos[0]!.capturas[0]!.endsWith('anna/results/anna/05.png'), 'la captura del hallazgo, sin seguir rutas raras («../x»)');

const r = leerRecogida('PROBADORES_JSON:' + JSON.stringify({ resumen: null, personas: [
  { persona: 'anna', nota: 6, informe: '/workspace/probadores/1/x/results/anna/report.md', hallazgos: [{ titulo: 'Etiqueta cortada', gravedad: 'minor', pantalla: 'Taller', capturas: [] }] },
  { persona: 'grace', nota: 4, informe: null, hallazgos: [{ titulo: 'Botón tapado por el teclado', gravedad: 'blocker', pantalla: 'Nuevo proyecto', capturas: ['/workspace/probadores/1/x/results/grace/05.png'] }] },
] }));
const lista = r ? hallazgosOrdenados(r) : [];
check(lista.length === 2 && lista[0]!.gravedad === 'blocker' && lista[0]!.persona === 'grace', 'los hallazgos, del más grave al menos');
check(rutaEnTelefono('/workspace/probadores/1/a.png', '/data/user/0/app/files/linux/workspace') === '/data/user/0/app/files/linux/workspace/probadores/1/a.png' && rutaEnTelefono('/root/x.png', '/w') === null && rutaEnTelefono('/workspace/../root/x', '/w') === null, 'las capturas se ven desde la app solo si están en /workspace');
const msg = mensajeParaTaller(lista[0]!);
check(msg.includes('Grace') && msg.includes('«Botón tapado por el teclado»') && msg.includes('bloquea') && msg.includes('/workspace/probadores/1/x/results/grace/05.png'), 'el mensaje al Taller con el fallo, quién lo vio y sus capturas');

// --- Pantalla, menú y registro ---
const pantalla = leer('src/app/probadores.tsx');
check(pantalla.includes('🛠 Al Taller') && pantalla.includes("pathname: '/taller-chat'") && pantalla.includes('prefill: mensajeParaTaller(h)'), '«Al Taller» deja el mensaje escrito en el chat del proyecto');
check(pantalla.includes('setInterval(mira, 60_000)'), 'sigue la prueba cada minuto mientras la pantalla está abierta');
check(leer('src/app/taller.tsx').includes("{ text: '🧪 Probadores con IA', onPress: () => router.push({ pathname: '/probadores'"), 'en el menú «⋮» de cada proyecto');
const chat = leer('src/app/taller-chat.tsx');
check(chat.includes('prefill?: string') && chat.includes('if (prefill) setText(prefill);'), 'el chat del Taller acepta un mensaje ya escrito');
check(!!PANTALLAS_EXCLUIDAS.probadores && tabIdFor('/probadores') === 'projects', 'registrada y dentro de Proyectos');

done();

// P080: 12 especialistas por zona de la app, sumados a personas.json.
import { ESPECIALISTAS, ESPECIALISTAS_TODOS, PARCHE_LIMITES, PARCHE_PERSONAS, personaDe } from '../src/lib/probadores';
check(ESPECIALISTAS.length === 14 && ESPECIALISTAS_TODOS.length === 13, '13 especialistas y el implacable aparte');
check(new Set([...PERSONAS.map((p) => p.id), ...ESPECIALISTAS_TODOS]).size === PERSONAS.length + 13, 'ningún id repetido');
check(ESPECIALISTAS.every((e) => e.goal.length > 300 && /^[a-z-]+$/.test(e.id) && e.id.startsWith('ph-')), 'cada uno trae un objetivo detallado');
check(ESPECIALISTAS.every((e) => ['pixel_3a', 'pixel_4', 'pixel_5', 'pixel_6', 'pixel_7', 'pixel_8', 'pixel_tablet'].includes(e.device.profile) && [30, 31, 33, 34, 35].includes(e.device.android_api)), 'solo dispositivos que el flujo ya usa');
check(personaDe('ph-pablo')?.nombre === 'Pablo', 'personaDe encuentra a los especialistas');
check(!ESPECIALISTAS.some((e) => /\b\d{4}\s?\d{4}\b/.test(e.goal) && !/4321/.test(e.goal)), 'solo datos inventados');
check(prepararScript().includes("PH_PER") && prepararScript().includes('personas.json'), 'preparar sube personas.json');
// El parche corre de verdad y es repetible.
{
  const d = mkdtempSync(join(tmpdir(), 'ph-per-'));
  writeFileSync(join(d, 'personas.json'), JSON.stringify([{ id: 'anna', platform: 'android' }]));
  const run = () => require('node:child_process').execFileSync('python3', ['-I', '-c', PARCHE_PERSONAS], { cwd: d, encoding: 'utf8' });
  run();
  const out = run();
  const j = JSON.parse(readFileSync(join(d, 'personas.json'), 'utf8'));
  check(j.length === 15 && out.includes('Personas: 15'), 'el parche añade los 14 y repetirlo no duplica');
  check(j.find((x: { id: string }) => x.id === 'ph-nemesis').goal.includes('coverage.md'), 'Némesis trae su mapa de cobertura');
  check(j.find((x: { id: string }) => x.id === 'ph-camila').goal.includes('"Tarjeta de ejemplo"'), 'las comillas del objetivo llegan intactas');
}
check(BRIEF_PYROHORNS_TEXTO.includes('specialist'), 'las instrucciones explican a los especialistas');
check(BRIEF_PYROHORNS_TEXTO.includes('Depth rules') && BRIEF_PYROHORNS_TEXTO.includes('coverage.md') && BRIEF_PYROHORNS_TEXTO.includes('replace the "about 30 actions"'), 'el brief quita el tope de 30 acciones y pide cobertura');
check(!BRIEF_PYROHORNS_TEXTO.includes('`'), 'el brief no rompe la plantilla con comillas invertidas');
check(ESPECIALISTAS.every((e) => e.device.android_api !== 30 && e.device.android_api !== 33), 'ningún teléfono en las versiones que nunca arrancaron (30 y 33)');
// P123: el parche de límites corre de verdad sobre copias de los archivos de la plantilla y es repetible.
{
  const d = mkdtempSync(join(tmpdir(), 'ph-lim-'));
  const cp = require('node:child_process');
  cp.execFileSync('mkdir', ['-p', join(d, 'scripts/android'), join(d, '.github/workflows')]);
  writeFileSync(join(d, 'scripts/android/run_agent.sh'), '  *)\n    : > "$LOG"\n    agent_run "${MODEL:-sonnet}" 400 "Read $BRIEF and personas.json"\n    CODE=$?\n');
  writeFileSync(join(d, '.github/workflows/agent-testers.yml'), 'jobs:\n  android:\n    needs: [plan, build-android]\n    runs-on: ubuntu-latest\n    timeout-minutes: 120\n  ios:\n    timeout-minutes: 90\n');
  const run = () => cp.execFileSync('python3', ['-I', '-c', PARCHE_LIMITES], { cwd: d, encoding: 'utf8' });
  run();
  const out2 = run();
  const sh = readFileSync(join(d, 'scripts/android/run_agent.sh'), 'utf8');
  const yml = readFileSync(join(d, '.github/workflows/agent-testers.yml'), 'utf8');
  check(sh.includes('ph-nemesis) AGENT_TURNS=800') && sh.includes('"$AGENT_TURNS" "Read') && !sh.includes('}" 400 "Read') && sh.split('AGENT_TURNS=800').length === 2, 'las acciones por persona: 800, 450 y 400, una sola vez');
  check(yml.includes('timeout-minutes: 170') && yml.includes('timeout-minutes: 90') && out2.includes('Límites'), 'más tiempo solo al trabajo de Android');
  check(cp.spawnSync('bash', ['-n', join(d, 'scripts/android/run_agent.sh')]).status === 0, 'el guion de bash sigue siendo válido');
}
