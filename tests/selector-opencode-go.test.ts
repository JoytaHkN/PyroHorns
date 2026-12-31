// P069: el selector de modelos ordenado, las ventanas que no se desplazaban y la llave de pago de OpenCode (plan Go) que OpenCode 2 ya
// no leía de auth.json.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { llaveDeAuth, opencodeAuthFile, opencodeDataDir, opencodeKeyScript, registrarLlaveScript } from '@/lib/cuentas-dobles';
import { mejorOpenCode } from '@/lib/estudio-modelo';
import { check, done } from './helpers';

const leer = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const bashOk = (s: string) => {
  try {
    execFileSync('bash', ['-n'], { input: s });
    return true;
  } catch {
    return false;
  }
};

// La llave se conecta como integración (Go y Zen), sin pasar por la línea de órdenes, con un servidor aparte que se cierra.
const reg = registrarLlaveScript('app');
check(bashOk(reg), 'el guion de la llave es bash válido');
check(reg.includes('/api/integration/$I/connect/key') && reg.includes('for I in opencode-go opencode'), 'conecta OpenCode Go y Zen');
check(reg.indexOf('-o /dev/null http://127.0.0.1:$P/api/integration &&') < reg.indexOf('connect/key'), 'pide el catálogo antes de conectar (si no, «Integration not found»)');
check(reg.includes('--data @$T') && reg.includes('rm -f $T') && !/--data '\{/.test(reg), 'la llave va en un archivo temporal que se borra');
check(reg.includes('kill $S') && reg.includes('XDG_DATA_HOME=/root/.local/share'), 'servidor aparte con la carpeta de la cuenta, y se cierra');
check(registrarLlaveScript('terminal').includes(`XDG_DATA_HOME=${opencodeDataDir('terminal')}`), 'la Cuenta 2 con su carpeta');
const guardar = opencodeKeyScript('app', 'llave-de-ejemplo-1234');
check(bashOk(guardar) && guardar.includes('auth.json') && guardar.includes('for I in opencode-go opencode'), 'guardar la llave también la conecta');
check(opencodeAuthFile('app') === '/root/.local/share/opencode/auth.json', 'auth.json de la Cuenta 1');

// La app la conecta sola si ya estaba guardada (una vez por cuenta y sesión).
const oc = leer('src/lib/opencode-local.ts');
check(oc.includes('await conectarLlaveGuardada(server)') && oc.includes("INTEGRACIONES_PAGO = ['opencode-go', 'opencode']"), 'al pedir los modelos conecta la llave guardada');
check(/async function conectarClave[\s\S]*request\(server, 'api\/integration'\);[\s\S]*connect\/key/.test(oc), '«Conectar un proveedor» también pide el catálogo antes (daba 404)');
check(llaveDeAuth('0\n{"opencode":{"type":"api","key":"sk-ejemplo_1234"}}') === 'sk-ejemplo_1234' && llaveDeAuth('') === null, 'lee la llave de auth.json');
check(leer('src/app/inicio-sesion.tsx').includes('olvidarLlavePago();'), 'al guardar una llave nueva se vuelven a pedir los modelos');

// «Estudia con…» prefiere el plan Go (uno grande) a Zen.
const m = (providerId: string, modelId: string) => ({ id: `opencode-local:${providerId}/${modelId}`, name: modelId, providerId, modelId });
const lista = [m('opencode', 'big-pickle'), m('opencode-go', 'glm-5.3-flash'), m('opencode-go', 'kimi-k3.1-pro')];
check(mejorOpenCode(lista, [])?.modelId === 'kimi-k3.1-pro', 'el plan Go primero, uno «pro»');
check(mejorOpenCode([m('opencode', 'big-pickle')], [])?.modelId === 'big-pickle', 'sin Go, como antes');

// El selector: ordenado y sin botones partidos.
const ap = leer('src/components/agent-picker.tsx');
check(ap.includes('label="⚙️ Selector automático"') && ap.includes('label="＋ Conectar proveedor"') && !ap.includes('<Button.Label>Conectar un proveedor</Button.Label>'), 'las acciones como fichas, no en el pie');
check(ap.includes('Elegido ahora') && ap.includes('title="Rueda de todos los modelos"'), 'arriba lo elegido; la rueda plegada dentro de la lista');
check(ap.indexOf("{show('claude') ? (") < ap.indexOf("{show('opencode') ? (") && ap.indexOf("{show('agy') ? (") < ap.indexOf("{show('cloud') ? (") && ap.indexOf("{show('cloud') ? (") < ap.indexOf("{show('phone') ? ("), 'suscripciones primero, luego nube y teléfono');
check(ap.includes("tu plan` : group.name") && ap.includes("'oc-opencode-go'"), 'OpenCode Go destacado y abierto');
check(!ap.includes('runtimeLabel') && ap.includes('soft={runtime !== r.id}'), 'el entorno como filtro en fichas');

// Las ventanas con mucho contenido se desplazan y sus botones quedan a la vista.
const qm = leer('src/components/question-modal.tsx');
check((qm.match(/<ScrollView style=\{\{ maxHeight: alto \}\}/g) ?? []).length === 2, 'las dos ventanas se desplazan');
check(qm.indexOf('</ScrollView>\n\n            <View style={{ flexDirection: \'row\', gap: 8, justifyContent: \'flex-end\' }}>') > 0, '«Guardar» fuera de lo que se desplaza');

done();
