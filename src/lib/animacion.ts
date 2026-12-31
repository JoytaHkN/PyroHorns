/**
 * P068, etapa 2: las habilidades de animación (anima, anatomy, teardown, factory y seecode) fuera del Taller. Puro (sin nada nativo):
 * - los diagramas del chat y de los cuadernos pasan a una especificación de seecode, que los dibuja animados sin modelo y siempre igual;
 * - la «Explicación animada» de un cuaderno y el simulador 3D de una lección los hace un agente (OpenCode o Claude Code) con la
 *   habilidad, en una carpeta propia de `/workspace/animaciones`, y deja una sola página .html.
 */
import type { DiagramData } from './cuaderno-diagram';
import type { Diagrama } from './bloques-visuales';

/** Donde quedan las páginas (en Debian; la app las lee desde su carpeta de Linux con `hostPath`). */
export const CARPETA_ANIMACIONES = '/workspace/animaciones';
export const CARPETA_DIAGRAMAS = `${CARPETA_ANIMACIONES}/diagramas`;
export const SEECODE = '$HOME/.claude/skills/seecode/scripts/seecode.mjs';
export const HABILIDADES_ANIMACION = ['anima', 'anatomy', 'teardown', 'factory', 'seecode'] as const;
export type HabilidadAnimacion = (typeof HABILIDADES_ANIMACION)[number];

const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
const corto = (s: string, n = 48) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/* ---------- seecode ---------- */

export type SpecSeecode = Record<string, unknown> & { type: string };

/** Lo común: en español, con las letras del sistema (sin pedir nada a internet) y sin el rótulo de arriba. */
const base = (titulo: string | undefined) => ({ title: corto(titulo?.trim() || 'Diagrama', 70), eyebrow: '', lang: 'es', fonts: 'system', motion: 'auto' });

/** El diagrama de un cuaderno (flujo, comparación, pirámide o ciclo) como especificación de seecode; null si no hay nada que dibujar. */
export function seecodeDeCuaderno(d: DiagramData, titulo?: string): SpecSeecode | null {
  switch (d.kind) {
    case 'flujo':
      if (d.steps.length <= 7) return { type: 'process', ...base(titulo), steps: d.steps.map((s) => corto(s)) };
      return {
        type: 'flowchart',
        ...base(titulo),
        budget: 'off',
        nodes: d.steps.map((s, i) => ({ id: `p${i}`, label: corto(s), row: i, col: 0, ...(i === 0 || i === d.steps.length - 1 ? { shape: 'terminal' } : {}) })),
        edges: d.steps.slice(1).map((_, i) => [`p${i}`, `p${i + 1}`]),
      };
    case 'comparacion': {
      const rama = (label: string, puntos: string[]) => ({ label: corto(label, 30), children: puntos.slice(0, 6).map((p) => ({ label: corto(p) })) });
      return { type: 'tree', ...base(titulo), root: { label: `${corto(d.a, 24)} vs ${corto(d.b, 24)}`, children: [rama(d.a, d.pointsA), rama(d.b, d.pointsB)] } };
    }
    case 'piramide':
      return { type: 'pyramid', ...base(titulo), levels: d.levels.slice(0, 7).map((l) => ({ label: corto(l) })) };
    case 'ciclo':
      return { type: 'loop', ...base(titulo), steps: d.stages.slice(0, 8).map((s) => corto(s)) };
    default:
      return null;
  }
}

/** ¿Cada elemento tiene como mucho un padre y hay una sola raíz? Entonces es un árbol (se dibuja como `tree`). */
function esArbol(d: Diagrama): boolean {
  const padres = new Map<number, number>();
  for (const e of d.aristas) {
    if (padres.has(e.a)) return false;
    padres.set(e.a, e.de);
  }
  return d.nodos.filter((n) => !padres.has(n.id)).length === 1 && !d.aristas.some((e) => e.etiqueta);
}

/** El bloque ```diagrama del chat (flechas o árbol con sangría) como especificación de seecode. */
export function seecodeDeChat(d: Diagrama, titulo?: string): SpecSeecode {
  if (esArbol(d)) {
    const hijos = (id: number): Record<string, unknown> => {
      const n = d.nodos[id]!;
      const ch = d.aristas.filter((e) => e.de === id).map((e) => hijos(e.a));
      return { label: corto(n.texto), ...(ch.length ? { children: ch.slice(0, 6) } : {}) };
    };
    const raiz = d.nodos.find((n) => !d.aristas.some((e) => e.a === n.id))!;
    return { type: 'tree', ...base(titulo), budget: 'off', root: hijos(raiz.id) };
  }
  return {
    type: 'flowchart',
    ...base(titulo),
    budget: 'off',
    // Sin filas ni columnas: seecode los acomoda solo (mejor que las capas propias, sobre todo con idas y vueltas).
    nodes: d.nodos.map((n) => ({ id: `n${n.id}`, label: corto(n.texto) })),
    edges: d.aristas.map((e) => (e.etiqueta ? [`n${e.de}`, `n${e.a}`, corto(e.etiqueta, 24)] : [`n${e.de}`, `n${e.a}`])),
  };
}

/** Huella corta y estable de un texto (nombre del archivo en la caché de diagramas). */
export function huella(texto: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

/** Ruta (en Debian) de la página de un diagrama ya dibujado. */
export const rutaDiagrama = (spec: SpecSeecode): string => `${CARPETA_DIAGRAMAS}/${huella(JSON.stringify(spec))}.html`;

/**
 * Dibuja un diagrama con seecode (sin modelo): escribe la especificación junto a la página y la dibuja. Si seecode no está instalado
 * sale «@@SIN_SEECODE»; si lo dibujó, «@@HTML:<ruta>». La especificación va en base64 (nada de lo que escribió el modelo llega al shell).
 */
export function scriptDiagrama(spec: SpecSeecode, base64: string): string {
  const html = rutaDiagrama(spec);
  const json = html.replace(/\.html$/, '.json');
  return [
    `[ -f "${SEECODE}" ] || { echo @@SIN_SEECODE; exit 0; }`,
    `mkdir -p ${CARPETA_DIAGRAMAS}`,
    `[ -s ${html} ] && { echo "@@HTML:${html}"; exit 0; }`,
    `printf %s ${q(base64)} | base64 -d > ${json}`,
    `node "${SEECODE}" render ${json} --out ${html} >/dev/null 2>&1 || node "${SEECODE}" render ${json} 2>&1 | tail -c 400`,
    `[ -s ${html} ] && echo "@@HTML:${html}"`,
  ].join('\n');
}

/** La ruta de la página que dejó un guion («@@HTML:<ruta>»), o null. */
export function leerHtml(salida: string): string | null {
  const m = /@@HTML:(\/\S+\.html)/.exec(salida);
  return m ? m[1]! : null;
}

/* ---------- Páginas hechas por un agente ---------- */

/** Nombre de carpeta a partir del tema: sin tildes ni signos, corto. */
export const slug = (t: string): string =>
  t
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'animacion';

export interface PedidoAnimacion {
  /** De qué trata (el cuaderno, la lección). */
  tema: string;
  /** Qué explicar o qué objeto armar. */
  pedido: string;
  /** Material de base (fragmentos del cuaderno o el texto de la lección); va en `fuentes.md`, no en el pedido. */
  fuentes?: string;
  /** Una habilidad concreta; sin ella el agente elige la que mejor cuadra. */
  habilidad?: HabilidadAnimacion;
}

/** El pedido para el agente, en español: la habilidad, una sola página .html sin internet en esta carpeta y nada de preguntas. */
export function textoPedido(p: PedidoAnimacion): string {
  const cual = p.habilidad
    ? `Usa la habilidad «${p.habilidad}» (está en ~/.claude/skills/${p.habilidad} y ~/.agents/skills/${p.habilidad}; lee su SKILL.md).`
    : 'Elige la habilidad que mejor cuadre (están en ~/.claude/skills y ~/.agents/skills; lee su SKILL.md): «anima» para biología y procesos naturales con fuentes, «anatomy» para un sistema o máquina en plano isométrico animado, «teardown» para un objeto en 3D que se desarma, «factory» para un proceso de producción con simulación y «seecode» para un diagrama animado.';
  return [
    `Haz una explicación animada para estudiar «${p.tema}»: ${p.pedido}`,
    cual,
    p.fuentes ? 'El material de estudio está en ./fuentes.md: básate en él y no inventes datos.' : '',
    'Escribe todos los textos visibles en español.',
    'El resultado es UNA sola página .html autónoma en esta carpeta (sin depender de internet: nada de fuentes ni scripts remotos), que se verá en un teléfono.',
    'Si la habilidad la fabrica en otra carpeta, cópiala aquí. Chromium está en /usr/bin/chromium (variable CHROMIUM) por si quieres revisarla.',
    'No hagas preguntas: decide tú lo que falte. Al terminar, di solo la ruta de la página.',
  ]
    .filter(Boolean)
    .join(' ');
}

/** Cómo se llama cada agente en la terminal. `id` es el del selector de «Estudia con…» (`opencode-local:…`, `claude-code:…`). */
export function ordenAgente(id: string, pedido: string): string | null {
  if (id.startsWith('opencode-local:')) {
    const modelo = id.slice('opencode-local:'.length);
    if (!/^[\w.:/@-]+$/.test(modelo)) return null;
    return `"$HOME/.opencode/bin/opencode" run --auto --archived -m ${q(modelo)} ${q(pedido)}`;
  }
  if (id.startsWith('claude-code:')) {
    const variante = id.slice('claude-code:'.length);
    const modelo = /^(sonnet|opus|haiku)$/.test(variante) ? ` --model ${variante}` : '';
    return `claude -p ${q(pedido)}${modelo} --permission-mode acceptEdits --allowedTools Bash Read Write Edit Glob Grep Skill`;
  }
  return null;
}

/**
 * El guion completo: carpeta propia, `fuentes.md` (en base64), instala las habilidades si faltan, corre el agente (con tope de 25 min)
 * y avisa con «@@HTML:<ruta>» de la página más nueva que dejó. Sin la habilidad ni la forma de instalarla: «@@SIN_HABILIDAD».
 */
export function scriptAnimacion(o: { carpeta: string; orden: string; fuentes64?: string; instalar: string }): string {
  return [
    `[ -d "$HOME/.claude/skills/seecode" ] && [ -d "$HOME/.claude/skills/teardown" ] || { echo "Instalando las habilidades de animación…"; ${o.instalar} || { echo @@SIN_HABILIDAD; exit 4; }; }`,
    `mkdir -p ${q(o.carpeta)} && cd ${q(o.carpeta)} || exit 5`,
    o.fuentes64 ? `printf %s ${q(o.fuentes64)} | base64 -d > fuentes.md` : '',
    'touch .inicio',
    'export CHROMIUM=/usr/bin/chromium PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1',
    `timeout 1500 ${o.orden} 2>&1 | tail -n 30`,
    `f=$(find . -name '*.html' -newer .inicio -not -path '*/node_modules/*' -printf '%T@ %p\\n' 2>/dev/null | sort -n | tail -n 1 | cut -d' ' -f2-)`,
    `[ -n "$f" ] && echo "@@HTML:$(cd "$(dirname "$f")" && pwd)/$(basename "$f")"`,
  ]
    .filter(Boolean)
    .join('\n');
}

/* ---------- Simuladores 3D de «Aprender informática» ---------- */

/** Las lecciones con piezas físicas y qué objeto arma teardown para cada una (clave: `curso/lección`). */
export const SIMULADORES_3D: Record<string, string> = {
  'so/planificacion': 'un procesador de varios núcleos por dentro (núcleos, caché L1/L2/L3, controlador de memoria), que se desarma capa por capa y muestra cómo se reparte el trabajo entre núcleos',
  'so/memoria': 'un módulo de RAM DDR junto al procesador con su MMU y su caché, desarmable, mostrando cómo una dirección virtual llega a una celda física',
  'so/interrupciones': 'un teclado, el controlador de interrupciones y el procesador, desarmables, con la señal viajando desde la tecla hasta la CPU',
  'so/archivos': 'un disco duro (platos, cabezal, brazo, motor) al lado de un SSD (controlador y chips NAND), desarmables',
  'so/arranque': 'un computador de escritorio por dentro (fuente, placa base, firmware UEFI, CPU, RAM y SSD), que se desarma y se enciende pieza por pieza',
  'redes/mac': 'un switch de red por dentro (puertos RJ45, chip de conmutación, memoria de la tabla MAC), desarmable',
  'redes/nat': 'un router doméstico por dentro (antenas, chip, puertos WAN y LAN), desarmable, con los paquetes saliendo y entrando',
};

/** El pedido del simulador de una lección, o null si la lección no tiene piezas físicas. */
export function pedidoSimulador(clave: string, titulo: string, resumen: string): PedidoAnimacion | null {
  const objeto = SIMULADORES_3D[clave];
  if (!objeto) return null;
  return {
    tema: titulo,
    pedido: `un simulador 3D interactivo de ${objeto}. Debe servir para entender la lección («${resumen}»): rótulos en cada pieza y un recorrido automático.`,
    habilidad: 'teardown',
  };
}

/** Carpeta de la página de una lección (fija: se reutiliza en vez de fabricarla otra vez). */
export const carpetaSimulador = (clave: string): string => `${CARPETA_ANIMACIONES}/aprender/${clave.replace(/[^a-z0-9]+/gi, '-')}`;
