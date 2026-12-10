import { MODES } from '@/data/agents';
import { modeSkills } from '@/data/mode-skills';
import { skillsPrompt, type Skill } from '@/lib/skills';
import { check, done } from './helpers';

check(MODES.every((m) => modeSkills(m.id).length >= 2), 'todos los modos ofrecen habilidades del catálogo');
check(MODES.every((m) => modeSkills(m.id).every((k) => k.chars > 0)), 'todas dicen cuánto pesan');
const skill = (id: string, modes: Skill['modes'] = []): Skill => ({ id, name: id, description: '', body: `cuerpo de ${id}`, modes });
const list = [skill('a', ['plan']), skill('b')];
check(skillsPrompt(list, 'general', 'b').includes('cuerpo de b') && !skillsPrompt(list, 'general', 'b').includes('cuerpo de a'), 'la elegida en la conversación entra en cualquier modo');
check(skillsPrompt(list, 'plan', 'a').split('cuerpo de a').length === 2, 'no se repite si el modo ya la tenía');
check(skillsPrompt(list, 'general') === '' && skillsPrompt(list, 'general', 'no-existe') === '', 'sin elegir no se añade nada');
done();
