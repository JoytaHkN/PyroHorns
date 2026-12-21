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
} as const;

export interface CatalogSkill {
  /** Nombre de su carpeta. */
  name: string;
  source: keyof typeof SOURCES;
  folder: string;
  what: string;
}

export interface Category {
  label: string;
  emoji: string;
  skills: CatalogSkill[];
}

const s = (source: keyof typeof SOURCES, folder: string, what: string): CatalogSkill => ({ source, folder, what, name: folder.split('/').pop()! });
const ws = (plugin: string, skill: string, what: string) => s('wshobson', `plugins/${plugin}/skills/${skill}`, what);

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

export const skillUrl = (k: CatalogSkill) => `https://raw.githubusercontent.com/${SOURCES[k.source].repo}/${SOURCES[k.source].commit}/${k.folder}/SKILL.md`;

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
      .map((k) => `rm -rf ~/.claude/skills/${k.name} ~/.agents/skills/${k.name} && cp -rL "$d/${k.folder}" ~/.claude/skills/${k.name} && cp -rL "$d/${k.folder}" ~/.agents/skills/${k.name}`)
      .join(' && ');
    return `d=$(mktemp -d) && git -C "$d" init -q && git -C "$d" -c core.createObject=rename fetch -q --depth 1 https://github.com/${repo}.git ${commit} && git -C "$d" checkout -q FETCH_HEAD && ${copies}`;
  });
  return `( command -v git >/dev/null || { apt-get update && apt-get install -y git ca-certificates; } ) && ( mkdir -p ~/.claude/skills ~/.agents/skills && ${parts.join(' && ')} && echo "Listo: ${skills.length} habilidades en ~/.claude/skills y ~/.agents/skills" )`;
}

/** Quita solo las habilidades pedidas (por nombre del catálogo) de las dos carpetas; nada más. */
export function removeScript(skills: CatalogSkill[]): string {
  const safe = skills.map((k) => k.name).filter((n) => /^[a-z0-9-]+$/.test(n));
  if (!safe.length) return 'true';
  const targets = safe.flatMap((n) => [`~/.claude/skills/${n}`, `~/.agents/skills/${n}`]).join(' ');
  return `rm -rf ${targets} && echo "Quitadas: ${safe.length} habilidades"`;
}
