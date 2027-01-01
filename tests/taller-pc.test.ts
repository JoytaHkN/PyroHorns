// P101 (fase 3): el Taller en el PC lista, crea y clona proyectos por el núcleo (sin Debian) y trabaja con OpenCode.
import { readFileSync } from 'node:fs';
import { check, done } from './helpers';

const llamadas: { op: string; args: Record<string, unknown> }[] = [];
let instalado = true;
(globalThis as { pyrohornsDesktop?: unknown }).pyrohornsDesktop = {
  paths: { document: 'file:///d', cache: 'file:///c', bundle: 'file:///b' },
  storeGet: () => null,
  storeSet: () => {},
  fsSync: (op: string, args: Record<string, unknown>) => {
    llamadas.push({ op, args });
    if (op === 'opencode_info') return { version: 'v2.7.0', installed: instalado, os: 'linux', arch: 'x86_64', projects: 'file:///h/PyroHorns/proyectos', projectsPath: '/h/PyroHorns/proyectos' };
    if (op === 'proyectos_listar') return [{ name: 'uno', path: '/h/PyroHorns/proyectos/uno', uri: 'x' }];
    return null;
  },
  fsAsync: async (op: string, args: Record<string, unknown>) => {
    llamadas.push({ op, args });
    return { path: `/h/PyroHorns/proyectos/${String(args.name)}` };
  },
};

void (async () => {
  const pc = await import('../src/lib/taller-pc');
  check(pc.tallerEnPc(), 'en el PC el Taller va en modo computador');
  check(pc.tallerPcListo(), 'listo con OpenCode instalado');
  instalado = false;
  check(!pc.tallerPcListo(), 'sin OpenCode no está listo');
  check(JSON.stringify(pc.proyectosPc()) === JSON.stringify([{ name: 'uno', path: '/h/PyroHorns/proyectos/uno' }]), 'lista los proyectos del núcleo');
  const n = await pc.nuevoProyectoPc('mi-app');
  check(n.path.endsWith('/mi-app') && llamadas.some((l) => l.op === 'proyecto_nuevo' && l.args.name === 'mi-app'), 'crear llama a proyecto_nuevo');
  await pc.clonarProyectoPc('https://github.com/a/b', 'b');
  check(llamadas.some((l) => l.op === 'proyecto_clonar' && l.args.url === 'https://github.com/a/b' && l.args.name === 'b'), 'clonar llama a proyecto_clonar');

  // El Taller usa estos ayudantes y OpenCode por defecto en el PC, y el núcleo los despacha.
  const taller = readFileSync('src/app/taller.tsx', 'utf8');
  check(taller.includes("options.agent ?? (pc ? 'opencode' : 'claude')"), 'en el PC el agente por defecto es OpenCode');
  check(taller.includes('proyectosPc()') && taller.includes('clonarProyectoPc') && taller.includes('nuevoProyectoPc'), 'el Taller usa los proyectos del PC');
  check(/pc \? null : <Item icon="chat" title="Conectar GitHub"/.test(taller), 'sin «Conectar GitHub» ni repos con gh en el PC');
  const rs = readFileSync('desktop-tauri/src/archivos.rs', 'utf8');
  check(['proyectos_listar', 'proyecto_nuevo', 'proyecto_clonar'].every((o) => rs.includes(`"${o}"`)), 'archivos.rs despacha las tres operaciones');
  const oc = readFileSync('desktop-tauri/src/opencode.rs', 'utf8');
  check(oc.includes('fn nombre_proyecto') && oc.includes('git(&["clone", "--"'), 'el nombre se valida y git recibe «--» antes de la dirección');
  done();
})();
