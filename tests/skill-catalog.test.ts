import { CATALOG, installScript, skillUrl, SOURCES } from '@/data/skill-catalog';
import { check, done } from './helpers';

const all = CATALOG.flatMap((c) => c.skills);
check(new Set(all.map((k) => k.name)).size === all.length, 'cada habilidad en su carpeta, sin pisarse');
check(all.every((k) => /^[a-z0-9-]+$/.test(k.name) && /^[\w./-]+$/.test(k.folder)), 'nombres que no rompen la orden');
check(Object.values(SOURCES).every((x) => /^[0-9a-f]{40}$/.test(x.commit)), 'todo fijado a un commit');
check(skillUrl(all[0]!).includes(SOURCES[all[0]!.source].commit) && skillUrl(all[0]!).endsWith('/SKILL.md'), 'dirección fija');
const script = installScript(all);
check(script.split('git -C "$d" init').length - 1 === new Set(all.map((k) => k.source)).size && script.includes('~/.claude/skills/ui-ux-pro-max'), 'una descarga por repositorio');
done();
