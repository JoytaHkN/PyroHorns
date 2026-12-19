import { SKILLS_STATUS_SCRIPT, agentsOf, installedCount, parseSkillStatus } from '@/lib/skill-status';
import { check, done } from './helpers';

const s = parseSkillStatus('@claude\nsystematic-debugging\nbrainstorming\n@agents\nbrainstorming\n');
check(s.claude.size === 2 && s.agents.size === 1, 'separa las dos carpetas');
check(agentsOf(s, 'brainstorming').join() === 'Claude Code,Codex y OpenCode', 'dice a qué agentes llegó');
check(agentsOf(s, 'otra').length === 0, 'una habilidad ausente no tiene agentes');
check(installedCount(s, ['systematic-debugging', 'brainstorming', 'x']) === 2, 'cuenta una vez cada habilidad');
check(parseSkillStatus('').claude.size === 0, 'salida vacía');
check(parseSkillStatus('@claude\nrm -rf /\n$(x)\n').claude.size === 0, 'ignora líneas que no son nombres');
check(!/\b(rm|cp|mkdir|apt|git|curl)\b/.test(SKILLS_STATUS_SCRIPT), 'la orden es de solo lectura');
done();
