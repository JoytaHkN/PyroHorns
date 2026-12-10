/**
 * Las habilidades del catálogo que sirven conversando (no piden abrir archivos ni lanzar agentes), por modo. `chars` es el
 * tamaño de sus instrucciones, medido el 2026-12-10 en el commit fijado: dice cuánto se espera antes de la primera respuesta.
 */
import type { ModeId } from './agents';
import { CATALOG, type CatalogSkill } from './skill-catalog';

const CHARS: Record<string, number> = {
  research: 555, handoff: 924, 'internal-comms': 1098, grilling: 1718, 'data-storytelling': 1863, 'stride-analysis-patterns': 2216,
  'attack-tree-construction': 2267, 'threat-mitigation-mapping': 2731, 'api-design-principles': 3332, 'sast-configuration': 5515,
  'sql-optimization-patterns': 5660, 'codebase-design': 5755, 'writing-shape': 5762, 'code-review': 6213, 'github-actions-templates': 6790,
  'avoid-ai-writing': 7216, 'secrets-management': 7405, 'postgresql-table-design': 7678, 'frontend-design': 9074, 'systematic-debugging': 9364,
  teach: 9552, 'writing-plans': 10189, brainstorming: 14931,
};

const NAMES: Record<ModeId, string[]> = {
  general: ['internal-comms', 'avoid-ai-writing', 'handoff'],
  plan: ['grilling', 'writing-plans', 'brainstorming'],
  build: ['codebase-design', 'api-design-principles', 'postgresql-table-design'],
  code: ['api-design-principles', 'sql-optimization-patterns', 'frontend-design'],
  debug: ['code-review', 'systematic-debugging'],
  research: ['research', 'data-storytelling', 'teach'],
  fun: ['writing-shape', 'brainstorming'],
  automation: ['github-actions-templates', 'secrets-management'],
  red: ['stride-analysis-patterns', 'attack-tree-construction'],
  blue: ['stride-analysis-patterns', 'threat-mitigation-mapping', 'sast-configuration'],
};

const ALL = CATALOG.flatMap((c) => c.skills);

export const modeSkills = (mode: ModeId): (CatalogSkill & { chars: number })[] =>
  NAMES[mode].flatMap((name) => {
    const found = ALL.find((k) => k.name === name);
    return found ? [{ ...found, chars: CHARS[name] ?? 0 }] : [];
  });

export const inCatalog = (id: string): boolean => ALL.some((k) => k.name === id);
