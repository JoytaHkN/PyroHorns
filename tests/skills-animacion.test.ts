// P068: las 5 habilidades de animación y 3D (teardown, anatomy, factory, seecode, anima) en el Taller, y sus páginas en la app.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CATALOG, SOURCES, installScript, skillUrl } from '@/data/skill-catalog';
import { fitPage, paginaInteractiva, vistaEscritorio } from '@/lib/artifact-fit';
import { GUIA_TALLER, GUIA_VISTA_PREVIA } from '@/lib/bloques-chat';
import { check, done } from './helpers';

const leer = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const cat = CATALOG.find((c) => c.label === 'Animación, 3D y diagramas');
const nombres = cat?.skills.map((k) => k.name) ?? [];

check(nombres.join(',') === 'teardown,anatomy,factory,seecode,anima', 'las cinco del video, en su orden');
check(!!cat && cat.skills.every((k) => SOURCES[k.source].license === 'MIT' && /^[0-9a-f]{40}$/.test(SOURCES[k.source].commit)), 'todas MIT y fijadas a un commit');
check(SOURCES.teardown.repo === 'elvarofficial/teardown' && SOURCES.anatomy.repo === 'wheresryan22/anatomy' && SOURCES.factory.repo === 'AirsupHQ/factory-skill' && SOURCES.seecode.repo === 'Aryanutkarsh/SeeCode' && SOURCES.anima.repo === 'Garinmckayl/anima', 'los repositorios del video');
check(!!cat && cat.skills.every((k) => k.taller && !!k.ejemplo && k.ejemplo.includes(`habilidad ${k.name}`)), 'solo Taller, con un pedido de ejemplo que la nombra');

// La dirección del SKILL.md, también para las que son el repositorio entero.
const td = cat!.skills.find((k) => k.name === 'teardown')!;
const sc = cat!.skills.find((k) => k.name === 'seecode')!;
check(skillUrl(td) === `https://raw.githubusercontent.com/elvarofficial/teardown/${SOURCES.teardown.commit}/SKILL.md`, 'SKILL.md en la raíz, sin «/./»');
check(skillUrl(sc).endsWith('/skills/seecode/SKILL.md'), 'SeeCode en su carpeta');

// Instalar: el repositorio entero sin su .git, en las dos carpetas, y bash válido.
const inst = installScript(cat!.skills);
check(inst.includes('cp -rL "$d/." ~/.claude/skills/teardown') && inst.includes('rm -rf ~/.claude/skills/teardown/.git ~/.agents/skills/teardown/.git'), 'copia el repositorio y le quita el .git');
check(inst.includes('cp -rL "$d/skills/seecode" ~/.agents/skills/seecode'), 'SeeCode desde su carpeta, también para Codex y OpenCode');
check(inst.includes(`fetch -q --depth 1 https://github.com/Garinmckayl/anima.git ${SOURCES.anima.commit}`), 'baja solo el commit fijado');
let sintaxis = true;
try {
  execFileSync('bash', ['-n'], { input: inst });
} catch {
  sintaxis = false;
}
check(sintaxis, 'la instalación es bash válido');

// La pantalla: sin «Al chat» para estas y con «Copiar el pedido».
const hab = leer('src/app/habilidades.tsx');
check(hab.includes('{k.taller ? null : <Pill small primary') && hab.includes('label="Copiar el pedido"'), 'Habilidades: sin «Al chat» y con el pedido para copiar');

// Los agentes del Taller dejan la página para abrirla en la app.
check(GUIA_VISTA_PREVIA.includes('simulador 3D') && GUIA_VISTA_PREVIA.includes('un solo archivo .html que funcione sin internet') && GUIA_TALLER.includes(GUIA_VISTA_PREVIA), 'los agentes nombran la animación en un bloque vista-previa');

// La vista previa: las páginas interactivas, tal cual y como en un computador.
const tres = '<html><head><title>x</title></head><body><canvas id="c"></canvas><script>new THREE.WebGLRenderer()</script></body></html>';
check(paginaInteractiva(tres) && paginaInteractiva('x'.repeat(200_001)) && !paginaInteractiva('<html><body><h1>Maqueta</h1></body></html>'), 'reconoce una página 3D o grande y deja las maquetas');
const ancha = vistaEscritorio('<html><head><meta name="viewport" content="width=device-width"></head><body></body></html>');
check(ancha.includes('<meta name="viewport" content="width=1280, user-scalable=yes">') && !ancha.includes('device-width'), 'vista de escritorio: un solo viewport, de 1280');
check(vistaEscritorio('<p>hola</p>').startsWith('<meta name="viewport"'), 'también sin <head>');
check(fitPage(tres).includes('canvas{max-width:100%;height:auto}'), '(fitPage sí tocaría el lienzo: por eso no se usa con estas)');
const vp = leer('src/app/vista-previa.tsx');
check(vp.includes('ancha ? vistaEscritorio(html) : interactiva ? html : fitPage(html)') && vp.includes("'📱 Teléfono' : '🖥 Escritorio'") && vp.includes('setBuiltInZoomControls={ancha}'), 'interruptor Escritorio / Teléfono y zoom con dos dedos');
check(vp.includes('allowFileAccess={false}') && vp.includes('if (r.url.startsWith(BASE) || r.url === \'about:blank\') return true;'), 'sigue aislada: sin archivos y los enlaces fuera');

done();
