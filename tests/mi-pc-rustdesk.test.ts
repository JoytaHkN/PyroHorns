// P064: ver y manejar la pantalla del PC con RustDesk (paso 5 de Mi PC y atajo en Explorar), sin empaquetar nada suyo (AGPL-3.0).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  PC_DISTROS,
  RUSTDESK_FDROID_URL,
  RUSTDESK_PACKAGE,
  RUSTDESK_PLAY_URL,
  RUSTDESK_PORT,
  pcHost,
  remoteHost,
  rustdeskCommands,
  rustdeskLink,
} from '@/data/my-pc';
import { HERRAMIENTAS, pressHerramienta } from '@/lib/herramientas';
import { tabIdFor } from '@/lib/tab-routing';
import { check, done } from './helpers';

const leer = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

// --- Dirección del PC: sin usuario y sin nada que rompa el enlace ---
check(pcHost('ana@100.64.0.10') === '100.64.0.10' && pcHost(' 100.101.102.103 ') === '100.101.102.103', 'toma la IP del usuario@IP del paso 3');
check(pcHost('ana@mi-pc.tail1234.ts.net') === 'mi-pc.tail1234.ts.net', 'acepta el nombre de MagicDNS');
check(pcHost('') === null && pcHost(undefined) === null && pcHost('100.64.0.10/x') === null && pcHost('a b') === null && pcHost('equipo?password=1') === null && pcHost('-x') === null, 'rechaza lo que no es una dirección');
check(remoteHost('', { tailscale: 'ana@100.64.0.10', lan: 'ana@192.168.1.5' }) === '100.64.0.10', 'por defecto, la de Tailscale del paso 3');
check(remoteHost('  ', { tailscale: '', lan: 'ana@192.168.1.5' }) === '192.168.1.5', 'sin Tailscale, la del wifi de casa');
check(remoteHost('100.70.1.2', { tailscale: 'ana@100.64.0.10', lan: '' }) === '100.70.1.2', 'la escrita a mano en el paso 5 manda');
check(remoteHost(undefined, undefined) === null, 'sin nada, no hay dirección');
check(rustdeskLink('100.64.0.10') === 'rustdesk://connection/new/100.64.0.10', 'el enlace que entiende RustDesk en Android');

// --- Instalación en cada sistema, con paquetes oficiales ---
check(RUSTDESK_PACKAGE === 'com.carriez.flutter_hbb' && RUSTDESK_FDROID_URL.includes('f-droid.org/packages/com.carriez.flutter_hbb') && RUSTDESK_PLAY_URL.includes('id=com.carriez.flutter_hbb'), 'F-Droid y Play Store apuntan a la app oficial');
check(rustdeskCommands('cachyos').install === 'sudo pacman -S --needed --noconfirm rustdesk' && rustdeskCommands('arch').install.endsWith(' rustdesk'), 'CachyOS y Arch: repositorio oficial');
for (const d of ['ubuntu', 'debian', 'fedora', 'opensuse'] as const)
  check(rustdeskCommands(d).install.includes('flatpak install --user -y flathub com.rustdesk.RustDesk'), `${d}: Flathub`);
check(rustdeskCommands('windows').install.endsWith('--id RustDesk.RustDesk'), 'Windows: winget');
for (const d of PC_DISTROS) {
  const c = rustdeskCommands(d.id);
  check(c.firewall.includes(String(RUSTDESK_PORT)) && (c.firewall.includes('tailscale0') || c.firewall.includes('100.64.0.0/10')), `${d.label}: el cortafuegos abre ${RUSTDESK_PORT} solo a Tailscale`);
}
check(RUSTDESK_PORT === 21118, 'el puerto del acceso directo por IP');

// --- Nada de RustDesk dentro del repo: solo enlaces ---
const pkg = JSON.parse(leer('package.json')) as { dependencies?: Record<string, string> };
check(!Object.keys(pkg.dependencies ?? {}).some((n) => /rustdesk/i.test(n)), 'sin dependencias de RustDesk (AGPL)');

// --- Paso 5 en Mi PC ---
const mipc = leer('src/app/mi-pc.tsx');
check(mipc.includes('const OPCIONALES = [4, 5];') && mipc.includes("'Ver y manejar la pantalla del PC'"), 'Mi PC tiene el paso 5, opcional');
check(['5-A', '5-B', '5-C'].every((id) => mipc.includes(`<SubPaso id="${id}"`)), 'con sus tres sub-pasos');
check(mipc.includes('RUSTDESK_FDROID_URL') && mipc.includes('RUSTDESK_PLAY_URL'), 'los dos botones de instalar en el teléfono');
check(mipc.includes('abrirPantallaPc()') && mipc.includes('Habilitar acceso directo por IP') && mipc.includes('contraseña permanente'), 'abre RustDesk y explica el acceso directo por IP');
check(mipc.includes("AppState.addEventListener('change'"), 'vuelve a mirar si está instalado al volver de la tienda');

// --- Atajo en Explorar ---
const atajo = HERRAMIENTAS.find((h) => h.id === 'pantalla-pc');
check(!!atajo && atajo.titulo === 'Ver la pantalla del PC' && atajo.categoria === 'conectividad' && atajo.plataforma === 'movil' && atajo.accionEspecial === 'pantalla-pc', 'atajo «Ver la pantalla del PC» en Conectividad');
check(!!atajo && tabIdFor(atajo.ruta) === 'explorar', 'su ruta de respaldo vive en Explorar');
let abierto = '';
const nav = { push: (r: string) => (abierto = r) };
pressHerramienta(atajo!, nav, { pantallaPc: () => (abierto = 'rustdesk') });
check(abierto === 'rustdesk', 'el atajo abre RustDesk');
pressHerramienta(atajo!, nav, {});
check(abierto === '/mi-pc', 'sin la acción, lleva a Mi PC');
const acciones = leer('src/lib/herramientas-acciones.ts');
check(acciones.includes('pantallaPc') && acciones.includes('openFiles'), 'una sola tabla de acciones');
for (const p of ['src/app/explorar.tsx', 'src/components/explorer-sidebar.tsx', 'src/components/favoritos.tsx'])
  check(leer(p).includes('pressHerramienta(h, router, accionesHerramienta)'), `${p} usa la tabla de acciones (también los favoritos)`);
const pantalla = leer('src/lib/pantalla-pc.ts');
check(pantalla.includes("router.push('/mi-pc')") && pantalla.includes('ofrecerInstalarRustdesk()') && pantalla.includes('rustdeskLink(host)'), 'sin dirección lleva a Mi PC; sin RustDesk ofrece instalarlo');

// --- Android deja preguntar si RustDesk está instalado ---
const manifest = leer('modules/pyrohorns-llama/android/src/main/AndroidManifest.xml');
check(/<queries>[\s\S]*android:scheme="rustdesk"[\s\S]*<\/queries>/.test(manifest), 'el esquema rustdesk va en <queries>');

done();
