/**
 * Catálogo de habilidades (SKILL.md) de repositorios con licencia libre comprobada el 2026-12-10, fijados a un commit. Las
 * categorías son las de skillsagentes.com. Nada viaja en el APK: se baja al pedirlo.
 */
export const SOURCES = {
  superpowers: { repo: 'obra/superpowers', commit: '22f0b463e7a5e579904dd6211a520321035526f7', license: 'MIT' },
  pocock: { repo: 'mattpocock/skills', commit: '1fffdf0c54d934d4cde43044cdf7477ec5284dfd', license: 'MIT' },
  uiux: { repo: 'nextlevelbuilder/ui-ux-pro-max-skill', commit: '7a2be2524d438f1b9518172cdefcafde63d8ef9a', license: 'MIT' },
  anthropic: { repo: 'anthropics/skills', commit: 'c82f95bc9d46711013adb11f692bcd915f559ce0', license: 'Apache-2.0' },
  marketing: { repo: 'coreyhaines31/marketingskills', commit: 'e3c5fbbd53ff1d45fd9e868025a78f23064383e3', license: 'MIT' },
  wshobson: { repo: 'wshobson/agents', commit: '31c8c6b062bfdd68486c5af0792d050ea0157213', license: 'MIT' },
  // P068 (2026-12-31): animación, 3D y diagramas; licencia MIT comprobada en cada repositorio.
  teardown: { repo: 'elvarofficial/teardown', commit: 'a91262ac1109051e014662d42ecb0b7bc1f113b1', license: 'MIT' },
  anatomy: { repo: 'wheresryan22/anatomy', commit: '1482e8469b0a9e0d8cc18ea2740a01423d29ae80', license: 'MIT' },
  factory: { repo: 'AirsupHQ/factory-skill', commit: '9fde7554e6a30e77ea1008dec08f2ba8d8d37f27', license: 'MIT' },
  seecode: { repo: 'Aryanutkarsh/SeeCode', commit: '827744bfa497f8413d6f64c237384dca67359239', license: 'MIT' },
  anima: { repo: 'Garinmckayl/anima', commit: '513662a8e2510ff18f16b76ffde621ebe22e31a8', license: 'MIT' },
} as const;

export interface CatalogSkill {
  /** Nombre de su carpeta. */
  name: string;
  source: keyof typeof SOURCES;
  /** Carpeta dentro del repositorio («.» si la habilidad es el repositorio entero). */
  folder: string;
  what: string;
  /** Solo para los agentes del Taller: usa Node y crea archivos (no sirve como instrucción del chat del teléfono). */
  taller?: true;
  /** Un pedido de ejemplo para el Taller. */
  ejemplo?: string;
}

export interface Category {
  label: string;
  emoji: string;
  skills: CatalogSkill[];
}

const s = (source: keyof typeof SOURCES, folder: string, what: string): CatalogSkill => ({ source, folder, what, name: folder.split('/').pop()! });
const ws = (plugin: string, skill: string, what: string) => s('wshobson', `plugins/${plugin}/skills/${skill}`, what);
/** Una habilidad que es el repositorio entero (o una carpeta con otro nombre), solo para el Taller, con su pedido de ejemplo. */
const tl = (source: keyof typeof SOURCES, name: string, folder: string, what: string, ejemplo: string): CatalogSkill => ({ source, folder, what, name, taller: true, ejemplo });

export const CATALOG: Category[] = [
  { label: 'Desarrollo', emoji: '🧑‍💻', skills: [
    s('superpowers', 'skills/systematic-debugging', 'Buscar la causa de un error antes de tocar nada'),
    s('superpowers', 'skills/writing-plans', 'Planificar antes de programar'),
    s('superpowers', 'skills/executing-plans', 'Seguir un plan paso a paso'),
    s('superpowers', 'skills/using-git-worktrees', 'Trabajar en ramas aisladas'),
    s('superpowers', 'skills/finishing-a-development-branch', 'Cerrar una rama: probar, unir o proponer'),
    s('pocock', 'skills/engineering/codebase-design', 'Diseñar módulos claros'),
    s('pocock', 'skills/engineering/improve-codebase-architecture', 'Mejorar la arquitectura de un proyecto'),
  ] },
  { label: 'Calidad y pruebas', emoji: '🧪', skills: [
    s('superpowers', 'skills/test-driven-development', 'Primero la prueba, después el código'),
    s('superpowers', 'skills/verification-before-completion', 'No dar nada por hecho sin comprobarlo'),
    s('pocock', 'skills/engineering/code-review', 'Revisar cambios a fondo'),
    s('superpowers', 'skills/receiving-code-review', 'Responder bien a una revisión'),
    s('anthropic', 'skills/webapp-testing', 'Probar aplicaciones web'),
  ] },
  { label: 'Productividad', emoji: '⚡', skills: [
    s('superpowers', 'skills/brainstorming', 'Aclarar una idea antes de empezar'),
    s('pocock', 'skills/productivity/grilling', 'Que te haga preguntas hasta cerrar el plan'),
    s('pocock', 'skills/productivity/handoff', 'Dejar notas para retomar el trabajo'),
  ] },
  { label: 'Diseño y gráfica', emoji: '🎨', skills: [
    s('uiux', '.claude/skills/ui-ux-pro-max', 'Estilos, paletas, tipografías y reglas de interfaz'),
    s('uiux', '.claude/skills/design-system', 'Sistema de diseño: colores, medidas y componentes'),
    s('uiux', '.claude/skills/ui-styling', 'Dar estilo a pantallas web'),
    s('anthropic', 'skills/frontend-design', 'Interfaces con carácter, no genéricas'),
    s('anthropic', 'skills/canvas-design', 'Pósteres y piezas gráficas'),
    s('anthropic', 'skills/theme-factory', 'Temas de color listos'),
    s('anthropic', 'skills/web-artifacts-builder', 'Armar artefactos web interactivos'),
  ] },
  { label: 'Animación, 3D y diagramas', emoji: '🎬', skills: [
    tl('teardown', 'teardown', '.', 'Simulador 3D de una máquina que se desarma pieza a pieza', 'Usa la habilidad teardown para crear un simulador 3D de un motor de cuatro tiempos que se pueda desarmar pieza a pieza, con sus indicadores.'),
    tl('anatomy', 'anatomy', '.', 'Plano isométrico animado que explica cómo funciona un aparato', 'Usa la habilidad anatomy para hacer una figura isométrica interactiva de cómo funciona una cerradura de pines.'),
    tl('factory', 'factory', '.', 'Fábrica en miniatura 3D con su simulación real (y sus atascos)', 'Usa la habilidad factory: una línea que monta 2000 drones al día. Quiero ver la fábrica funcionando.'),
    tl('seecode', 'seecode', 'skills/seecode', 'Diagramas animados y explorables de 45 tipos, exportables a video', 'Usa la habilidad seecode para hacer un diagrama animado de cómo viaja un mensaje desde mi teléfono hasta un servidor.'),
    tl('anima', 'anima', '.', 'Biología y medicina animadas, con la fuente citada en cada dato', 'Usa la habilidad anima para mostrar qué hace la dopamina en el cerebro, con las fuentes citadas.'),
  ] },
  { label: 'Seguridad', emoji: '🛡️', skills: [
    ws('security-scanning', 'stride-analysis-patterns', 'Modelar amenazas con STRIDE'),
    ws('security-scanning', 'attack-tree-construction', 'Árboles de ataque'),
    ws('security-scanning', 'sast-configuration', 'Analizar el código en busca de fallos'),
    ws('security-scanning', 'threat-mitigation-mapping', 'De la amenaza a su defensa'),
  ] },
  { label: 'DevOps y automatización', emoji: '⚙️', skills: [
    ws('cicd-automation', 'github-actions-templates', 'Compilar y probar con GitHub Actions'),
    ws('cicd-automation', 'secrets-management', 'Guardar claves sin exponerlas'),
    s('superpowers', 'skills/dispatching-parallel-agents', 'Repartir trabajo entre agentes'),
    s('superpowers', 'skills/subagent-driven-development', 'Programar con agentes por tarea'),
  ] },
  { label: 'APIs y bases de datos', emoji: '🗄️', skills: [
    ws('backend-development', 'api-design-principles', 'Diseñar una API'),
    s('anthropic', 'skills/mcp-builder', 'Crear conectores MCP'),
    ws('database-design', 'postgresql-table-design', 'Diseñar tablas'),
    ws('developer-essentials', 'sql-optimization-patterns', 'Consultas SQL más rápidas'),
  ] },
  { label: 'Datos y finanzas', emoji: '📊', skills: [
    ws('business-analytics', 'data-storytelling', 'Contar algo con datos'),
    ws('business-analytics', 'kpi-dashboard-design', 'Tableros con indicadores'),
    ws('startup-business-analyst', 'startup-financial-modeling', 'Proyectar las cuentas de un negocio'),
  ] },
  { label: 'Investigación y aprendizaje', emoji: '🔎', skills: [
    s('pocock', 'skills/engineering/research', 'Investigar con fuentes primarias'),
    s('pocock', 'skills/productivity/teach', 'Que te enseñe un tema por sesiones'),
    s('marketing', 'skills/customer-research', 'Entender a los usuarios'),
  ] },
  { label: 'Redacción y documentos', emoji: '✍️', skills: [
    ws('avoid-ai-writing', 'avoid-ai-writing', 'Escribir sin sonar a máquina'),
    s('pocock', 'skills/in-progress/writing-shape', 'Dar forma a un texto'),
    s('anthropic', 'skills/internal-comms', 'Informes y comunicados'),
    ws('documentation-generation', 'architecture-decision-records', 'Anotar decisiones técnicas'),
  ] },
  { label: 'Marketing, SEO y redes', emoji: '📣', skills: [
    s('marketing', 'skills/copywriting', 'Textos que convencen'),
    s('marketing', 'skills/marketing-plan', 'Plan de marketing'),
    s('marketing', 'skills/seo-audit', 'Revisar el SEO de un sitio'),
    s('marketing', 'skills/ai-seo', 'Aparecer en respuestas de IA'),
    s('marketing', 'skills/social', 'Publicaciones para redes'),
    s('marketing', 'skills/video', 'Guiones y videos'),
  ] },
];

export const skillUrl = (k: CatalogSkill) =>
  `https://raw.githubusercontent.com/${SOURCES[k.source].repo}/${SOURCES[k.source].commit}/${k.folder === '.' ? '' : `${k.folder}/`}SKILL.md`;

/**
 * La línea que instala habilidades para Claude Code en Debian: cada carpeta entera (con sus guiones y datos), desde el
 * commit fijado. Va entre paréntesis para que un fallo no cierre la terminal.
 */
export function installScript(skills: CatalogSkill[]): string {
  const bySource = new Map<keyof typeof SOURCES, CatalogSkill[]>();
  for (const k of skills) bySource.set(k.source, [...(bySource.get(k.source) ?? []), k]);
  const parts = [...bySource].map(([id, list]) => {
    const { repo, commit } = SOURCES[id];
    // A las dos carpetas: la de Claude Code y la que leen Codex y OpenCode (bloque H, paso 5).
    const copies = list
      // Sin la carpeta .git (las que son el repositorio entero la traerían).
      .map((k) => `rm -rf ~/.claude/skills/${k.name} ~/.agents/skills/${k.name} && cp -rL "$d/${k.folder}" ~/.claude/skills/${k.name} && cp -rL "$d/${k.folder}" ~/.agents/skills/${k.name} && rm -rf ~/.claude/skills/${k.name}/.git ~/.agents/skills/${k.name}/.git`)
      .join(' && ');
    return `d=$(mktemp -d) && git -C "$d" init -q && git -C "$d" -c core.createObject=rename fetch -q --depth 1 https://github.com/${repo}.git ${commit} && git -C "$d" checkout -q FETCH_HEAD && ${copies}`;
  });
  const extras = skills.some((k) => ANIMACION.includes(k.name)) ? ` && ${EXTRAS_ANIMACION}` : '';
  return `( command -v git >/dev/null || { apt-get update && apt-get install -y git ca-certificates; } ) && ( mkdir -p ~/.claude/skills ~/.agents/skills && ${parts.join(' && ')}${extras} && echo "Listo: ${skills.length} habilidades en ~/.claude/skills y ~/.agents/skills" )`;
}

/** Las habilidades de «Animación, 3D y diagramas». */
const ANIMACION = ['teardown', 'anatomy', 'factory', 'seecode', 'anima'];

/**
 * P068 (decidido «Sí, al instalar esta categoría»): Chromium (≈ 250 MB, para que el agente revise y exporte sus páginas) y ffmpeg (los
 * videos de teardown) si faltan, y las dependencias de teardown y anima (sin bajar el navegador de Playwright: usa el Chromium de Debian).
 * Se instalan una vez en `~/.claude/skills` y la copia de `~/.agents/skills` las enlaza. Si algo de esto falla, las habilidades igual quedan.
 */
export const EXTRAS_ANIMACION = [
  '{ command -v chromium >/dev/null && command -v ffmpeg >/dev/null || { echo "Instalando Chromium y ffmpeg…"; apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq chromium ffmpeg >/dev/null; } || echo "Aviso: no se pudo instalar Chromium"; }',
  '{ command -v npm >/dev/null || echo "Aviso: falta Node (npm)"; }',
  '{ for dep in teardown anima/ani; do [ -f ~/.claude/skills/$dep/package.json ] && command -v npm >/dev/null && { echo "Preparando $dep…"; ( cd ~/.claude/skills/$dep && PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install --no-audit --no-fund --no-update-notifier --loglevel=error >/dev/null ) && [ -d ~/.agents/skills/$dep ] && ln -sfn ~/.claude/skills/$dep/node_modules ~/.agents/skills/$dep/node_modules || echo "Aviso: no se pudieron preparar las dependencias de $dep"; }; done; true; }',
].join(' && ');

/** Quita solo las habilidades pedidas (por nombre del catálogo) de las dos carpetas; nada más. */
export function removeScript(skills: CatalogSkill[]): string {
  const safe = skills.map((k) => k.name).filter((n) => /^[a-z0-9-]+$/.test(n));
  if (!safe.length) return 'true';
  const targets = safe.flatMap((n) => [`~/.claude/skills/${n}`, `~/.agents/skills/${n}`]).join(' ');
  return `rm -rf ${targets} && echo "Quitadas: ${safe.length} habilidades"`;
}
