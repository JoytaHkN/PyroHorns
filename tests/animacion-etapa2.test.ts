// P068, etapa 2: las habilidades de animación fuera del Taller (diagramas de seecode en el chat y los cuadernos, «Explicación animada»
// y simuladores 3D en «Aprender informática») y Chromium al instalar la categoría.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lessonById } from '@/data/aprender';
import { CATALOG, installScript } from '@/data/skill-catalog';
import {
  CARPETA_DIAGRAMAS,
  SIMULADORES_3D,
  carpetaSimulador,
  huella,
  leerHtml,
  ordenAgente,
  pedidoSimulador,
  rutaDiagrama,
  scriptAnimacion,
  scriptDiagrama,
  seecodeDeChat,
  seecodeDeCuaderno,
  slug,
  textoPedido,
} from '@/lib/animacion';
import { leerDiagrama } from '@/lib/bloques-visuales';
import { parseDiagram } from '@/lib/cuaderno-diagram';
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

// Diagramas de los cuadernos: cada forma a su tipo de seecode, en español y sin pedir letras a internet.
const flujo = seecodeDeCuaderno(parseDiagram('PASO: Pedir\nPASO: Revisar\nPASO: Entregar'), 'Pedidos')!;
check(flujo.type === 'process' && (flujo.steps as string[]).length === 3 && flujo.title === 'Pedidos', 'flujo corto → process');
check(flujo.lang === 'es' && flujo.fonts === 'system' && flujo.eyebrow === '', 'en español, letras del sistema, sin rótulo');
const largo = seecodeDeCuaderno(parseDiagram(Array.from({ length: 9 }, (_, i) => `PASO: Paso ${i + 1}`).join('\n')))!;
check(largo.type === 'flowchart' && (largo.edges as unknown[]).length === 8 && largo.title === 'Diagrama', 'flujo largo → flowchart encadenado, con título por defecto');
const vs = seecodeDeCuaderno(parseDiagram('VS: TCP | UDP\nA: Fiable\nB: Rápido'))!;
check(vs.type === 'tree' && JSON.stringify(vs.root).includes('TCP vs UDP'), 'comparación → árbol con las dos ramas');
check(seecodeDeCuaderno(parseDiagram('NIVEL: A\nNIVEL: B\nNIVEL: C'))!.type === 'pyramid', 'pirámide → pyramid');
check(seecodeDeCuaderno(parseDiagram('CICLO: A\nCICLO: B\nCICLO: C'))!.type === 'loop', 'ciclo → loop');
check(seecodeDeCuaderno(parseDiagram('nada')) === null, 'sin forma reconocible, nada');

// Diagramas del chat: un árbol con sangría → tree; flechas (con idas y vueltas o etiquetas) → flowchart sin filas fijas.
const arbol = seecodeDeChat(leerDiagrama('- Computador\n  - Hardware\n    - CPU\n  - Software')!);
check(arbol.type === 'tree' && (arbol.root as { label: string }).label === 'Computador', 'árbol → tree desde su raíz');
const flechas = seecodeDeChat(leerDiagrama('Navegador -> DNS: pregunta\nDNS -> Navegador: IP\nNavegador -> Servidor')!);
const nodos = flechas.nodes as { id: string; row?: number }[];
check(flechas.type === 'flowchart' && nodos.length === 3 && nodos.every((n) => n.row === undefined), 'flechas → flowchart que acomoda seecode');
check(JSON.stringify(flechas.edges).includes('"pregunta"'), 'las etiquetas de las flechas se conservan');

// Caché por contenido y guion de dibujo: lo del modelo va en base64, nunca suelto en el shell.
check(huella('abc') === huella('abc') && huella('abc') !== huella('abd') && /^[0-9a-f]{16}$/.test(huella('x')), 'huella estable de 16 cifras');
check(rutaDiagrama(flujo).startsWith(`${CARPETA_DIAGRAMAS}/`) && rutaDiagrama(flujo).endsWith('.html'), 'página en la carpeta de diagramas');
const malicioso = seecodeDeChat(leerDiagrama("A -> B: $(rm -rf ~)'; echo x")!);
const guion = scriptDiagrama(malicioso, Buffer.from(JSON.stringify(malicioso)).toString('base64'));
check(!guion.includes('rm -rf') && guion.includes('base64 -d') && guion.includes('@@SIN_SEECODE') && bashOk(guion), 'el texto del modelo no llega al shell');
check(leerHtml('x\n@@HTML:/workspace/animaciones/a b.html') === null && leerHtml('@@HTML:/workspace/animaciones/d/1.html\n') === '/workspace/animaciones/d/1.html', 'lee la ruta que avisa el guion');

// La página hecha por un agente: OpenCode o Claude Code, sin preguntas, una sola página sin internet.
const pedido = textoPedido({ tema: 'Neuronas', pedido: 'cómo viaja el impulso', fuentes: 'material', habilidad: 'anima' });
check(pedido.includes('«anima»') && pedido.includes('fuentes.md') && pedido.includes('sin depender de internet') && pedido.includes('No hagas preguntas'), 'el pedido nombra la habilidad y las reglas');
check(textoPedido({ tema: 'X', pedido: 'y' }).includes('teardown') && !textoPedido({ tema: 'X', pedido: 'y' }).includes('fuentes.md'), 'sin habilidad, el agente elige; sin material, no lo menciona');
const oc = ordenAgente('opencode-local:opencode/big-pickle', "di 'hola'")!;
check(oc.includes('opencode" run --auto --archived -m \'opencode/big-pickle\'') && oc.includes("'di '\\''hola'\\'''"), 'OpenCode sin preguntar, con el modelo y el pedido entre comillas');
check(ordenAgente('opencode-local:x; rm -rf /', 'a') === null, 'un modelo raro no se ejecuta');
const cc = ordenAgente('claude-code:sonnet', 'a')!;
check(cc.startsWith("claude -p 'a' --model sonnet --permission-mode acceptEdits") && cc.includes('Skill') && ordenAgente('claude-code:plan', 'a')!.indexOf('--model') < 0, 'Claude Code con la habilidad y sin preguntar');
check(ordenAgente('chat', 'a') === null && ordenAgente('gemini-2.5', 'a') === null, 'el modelo del chat no hace páginas');
const anim = scriptAnimacion({ carpeta: '/workspace/animaciones/neuronas-1', orden: oc, fuentes64: 'YQ==', instalar: 'true' });
check(bashOk(anim) && anim.includes('timeout 1500') && anim.includes('CHROMIUM=/usr/bin/chromium') && anim.includes('-newer .inicio') && anim.includes('@@SIN_HABILIDAD'), 'guion del agente: tope, Chromium, la página nueva y la instalación');
check(slug('Fotosíntesis: ¿cómo?') === 'fotosintesis-como' && slug('¡¡!!') === 'animacion', 'carpeta sin tildes ni signos');

// Simuladores 3D: solo lecciones reales con piezas físicas, con teardown y carpeta fija.
for (const clave of Object.keys(SIMULADORES_3D)) {
  const [curso, leccion] = clave.split('/');
  const l = lessonById(curso!, leccion!);
  check(!!l, `la lección ${clave} existe`);
  const p = pedidoSimulador(clave, l?.lesson.title ?? '', l?.lesson.summary ?? '')!;
  check(p.habilidad === 'teardown' && p.pedido.includes('3D'), `${clave}: simulador 3D con teardown`);
}
check(Object.keys(SIMULADORES_3D).length >= 5 && pedidoSimulador('ia/tokens', 'x', 'y') === null, 'solo las lecciones de hardware');
check(carpetaSimulador('so/memoria') === '/workspace/animaciones/aprender/so-memoria', 'carpeta fija por lección');

// Instalar la categoría trae Chromium, ffmpeg y las dependencias de teardown y anima; otras categorías no.
const cat = CATALOG.find((c) => c.label === 'Animación, 3D y diagramas')!;
const inst = installScript(cat.skills);
check(inst.includes('apt-get install -y -qq chromium ffmpeg') && inst.includes('PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install') && inst.includes('ln -sfn ~/.claude/skills/$dep/node_modules'), 'Chromium, ffmpeg y dependencias');
check(inst.indexOf('chromium') < inst.indexOf('echo "Listo:') && bashOk(inst), 'antes del «Listo», bash válido');
check(bashOk(installScript([cat.skills.find((k) => k.name === 'seecode')!])), 'con una sola habilidad, también válido (el bucle no corta la cadena)');
check(!installScript(CATALOG[0]!.skills).includes('chromium'), 'las demás categorías no instalan Chromium');

// Lo conectado en las pantallas.
const md = leer('src/components/markdown.tsx');
check(md.includes('<DiagramaAnimado spec={seecodeDeChat(d)} simple={<DiagramaBloque diagrama={d} />} />'), 'chat: seecode con el dibujo propio de respaldo');
const pa = leer('src/components/pagina-animada.tsx');
check(pa.includes('ESPERA_MS') && pa.includes('existe(ya)') && pa.includes('⛶ Ampliar') && pa.includes("allowFileAccess={false}"), 'visor: espera a que el texto se quede quieto, caché y ampliar');
const st = leer('src/components/studio.tsx');
check(st.includes('seecodeDeCuaderno(parseDiagram(it.text), it.title)') && !st.includes('🖼 Ilustrar') && st.includes('exportingPdf ? <Diagram'), 'cuadernos: diagrama animado en lugar de la ilustración; PDF con el dibujo propio');
check(st.includes("label: 'Explicación animada'") && st.includes('crearAnimacion(') && st.includes('<PaginaAnimada ruta={it.pagina}'), 'cuadernos: «🎞 Explicación animada»');
check(leer('src/lib/animacion-run.ts').includes('conEstudio(') && leer('src/lib/animacion-run.ts').includes('esAgente(t.modelId)'), 'el mismo «Estudia con…», solo con agentes');
check(leer('src/app/aprender-leccion.tsx').includes('<Simulador3D clave={key}'), 'lecciones: simulador 3D');
check(leer('src/store/aprender.ts').includes('simuladores: {}'), 'el simulador queda guardado');

done();
