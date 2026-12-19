/**
 * Estado de las habilidades instaladas en el Taller (bloque H, solo lectura). Lista las carpetas; no instala ni cambia nada.
 */
export const SKILLS_STATUS_SCRIPT = 'echo "@claude"; ls -1 ~/.claude/skills 2>/dev/null; echo "@agents"; ls -1 ~/.agents/skills 2>/dev/null; true';

export interface SkillStatus {
  /** Carpeta de Claude Code (`~/.claude/skills`). */
  claude: Set<string>;
  /** Carpeta que leen Codex y OpenCode (`~/.agents/skills`). */
  agents: Set<string>;
}

export function parseSkillStatus(output: string): SkillStatus {
  const status: SkillStatus = { claude: new Set(), agents: new Set() };
  let into: Set<string> | null = null;
  for (const raw of output.split('\n')) {
    const line = raw.trim();
    if (line === '@claude') into = status.claude;
    else if (line === '@agents') into = status.agents;
    else if (line && into && /^[\w.-]+$/.test(line)) into.add(line);
  }
  return status;
}

/** Agentes a los que llegó una habilidad, según en qué carpetas está. */
export function agentsOf(status: SkillStatus, name: string): string[] {
  const out: string[] = [];
  if (status.claude.has(name)) out.push('Claude Code');
  if (status.agents.has(name)) out.push('Codex y OpenCode');
  return out;
}

/** Cuántas de las habilidades del catálogo están en el Taller (en cualquiera de las dos carpetas). */
export const installedCount = (status: SkillStatus, names: string[]): number => names.filter((n) => status.claude.has(n) || status.agents.has(n)).length;
