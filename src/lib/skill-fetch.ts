/** Baja una habilidad del catálogo y la deja entre las del chat (apagada en los modos: se enciende por conversación). */
import { skillUrl, type CatalogSkill } from '@/data/skill-catalog';
import { diag } from '@/lib/diag-log';
import { parseSkill, type Skill } from '@/lib/skills';
import { useSettings } from '@/store/settings';

export async function installForChat(k: CatalogSkill): Promise<Skill> {
  const old = useSettings.getState().skills.find((s) => s.id === k.name);
  if (old) return old;
  const response = await fetch(skillUrl(k));
  if (!response.ok) throw new Error(`GitHub respondió ${response.status}. Revisa la conexión.`);
  // El identificador es el de su carpeta, para reconocerla en el catálogo aunque su cabecera diga otro nombre.
  const skill: Skill = { ...parseSkill(`${k.name}.md`, await response.text()), id: k.name, modes: [] };
  useSettings.getState().saveSkill(skill);
  diag('habilidades', 'chat', { caracteres: skill.body.length });
  return skill;
}
