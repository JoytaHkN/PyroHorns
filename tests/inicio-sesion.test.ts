// Inicio de sesión desde Ajustes: estado de GitHub, Claude y Codex, órdenes y lectura de lo que imprimen (salidas reales de gh, claude y codex).
import { loginScript, logoutScript, parseStatus, pending, plain, safeUrl, statusScript } from '@/lib/inicio-sesion';
import { check, done } from './helpers';

const st = parseStatus('GITHUB ok JoytaHkN\nCLAUDE no\nCODEX falta\nruido');
check(st.github.state === 'ok' && st.github.who === 'JoytaHkN' && st.claude.state === 'no' && st.codex.state === 'falta', 'estado de cada servicio');
check(parseStatus('').github.state === 'no' && parseStatus('GITHUB raro').github.state === 'no', 'sin respuesta: no conectado');
const s = statusScript();
check(s.includes('gh auth status') && s.includes('claude auth status --json') && s.includes('codex login status') && s.includes('command -v claude'), 'la orden de estado mira los tres');

// Salidas reales
const gh = '\n! First copy your one-time code: 8CA2-4EF6\nOpen this URL to continue in your web browser: https://github.com/login/device\n';
const p1 = pending(gh);
check(p1.code === '8CA2-4EF6' && p1.url === 'https://github.com/login/device' && !p1.needsCode, 'GitHub: código y página');
const codex = 'Welcome to Codex\n\n1. Open this link in your browser and sign in to your account\n   \u001b[94mhttps://auth.openai.com/codex/device\u001b[0m\n\n2. Enter this one-time code \u001b[90m(expires in 15 minutes)\u001b[0m\n   \u001b[94m1SNZ-8SP1F\u001b[0m\n';
const p2 = pending(codex);
check(p2.code === '1SNZ-8SP1F' && p2.url === 'https://auth.openai.com/codex/device', 'Codex: código y página, sin colores');
const claude = 'Opening browser to sign in…\nIf the browser didn\'t open, visit:\nhttps://claude.ai/oauth/authorize?z-rZu5BVf3-23v2bAnReCZimy8NeBLhkIKYZISlWbrVrM\nPaste code here if prompted > ';
const p3 = pending(claude);
check(p3.url?.startsWith('https://claude.ai/oauth/authorize?') === true && p3.needsCode && !p3.code, 'Claude: página y espera de código');
const soloDireccion = pending('Opening browser to sign in…\nIf the browser didn\'t open, visit:\nhttps://claude.ai/oauth/authorize?z-rZu5BVf3-23v2bAnReCZimy8NeBLhkIKYZISlWbrVrM\n');
check(soloDireccion.needsCode === true, 'Claude: la casilla del código sale con solo la dirección (el aviso final no llega: no acaba en salto de línea)');
check(!pending('Open https://github.com/login/device\nCode: 8CA2-4EF6\n').needsCode, 'otros servicios: sin casilla de código');
check(plain('\u001b[94mhola\u001b[0m') === 'hola', 'quita colores');

check(safeUrl('https://github.com/login/device') !== null && safeUrl('https://evil.com/login') === null && safeUrl('http://github.com/x') === null && safeUrl('https://github.com.evil.com/x') === null && safeUrl('javascript:alert(1)') === null, 'solo se abren páginas conocidas');
check(pending('visit https://evil.com/phish now').url === undefined, 'una dirección desconocida no se ofrece');

check(loginScript('github').includes('gh auth login --hostname github.com --git-protocol https --web') && loginScript('github').includes('gh auth setup-git'), 'orden de GitHub');
check(loginScript('claude').includes('claude auth login --claudeai') && !loginScript('claude').endsWith(' && claude') && loginScript('claude').includes('apt install -y claude-code'), 'orden de Claude (instala si falta, sin abrir la terminal de Claude)');
check(loginScript('codex').includes('codex login --device-auth') && loginScript('codex').includes('sha256sum -c'), 'orden de Codex (con huella fijada)');
check(logoutScript('github').includes('gh auth logout') && logoutScript('claude').includes('claude auth logout') && logoutScript('codex').includes('codex logout'), 'cerrar sesión');
done();
