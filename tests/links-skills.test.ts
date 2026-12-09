import { isAppLink, linkText } from '@/lib/links';
import { MAX_SKILLS_CHARS, parseSkill, skillsPrompt } from '@/lib/skills';
import { check, done } from './helpers';

check(linkText('pyrohorns://chat?texto=Hola%20mundo') === 'Hola mundo' && linkText('pyrohorns://x?a=1&q=uno+dos') === 'uno dos', 'texto del enlace');
check(linkText('pyrohorns://terminal/debian') === null && linkText('pyrohorns://chat?texto=%E0%A4%A') === null, 'sin texto o mal escrito');
check(isAppLink('PyroHorns://taller-chat?path=/') && !isAppLink('/chat') && !isAppLink('content://x'), 'solo los enlaces propios se filtran');
const skill = parseSkill('SKILL.md', '---\r\nname: "Revisor"\r\ndescription: Revisa código\r\n---\r\nBusca errores.\r\n');
check(skill.name === 'Revisor' && skill.description === 'Revisa código' && skill.body === 'Busca errores.', 'SKILL.md con cabecera');
check(parseSkill('notas.md', 'Solo texto').name === 'notas', 'sin cabecera toma el nombre del archivo');
let failed = false;
try {
  parseSkill('x.md', '---\nname: x\n---\n');
} catch {
  failed = true;
}
check(failed, 'sin instrucciones no entra');
const on = { ...skill, modes: ['code' as const] };
check(skillsPrompt([on], 'code').includes('Busca errores.') && skillsPrompt([on], 'general') === '', 'solo en sus modos');
check(skillsPrompt(Array.from({ length: 9 }, () => ({ ...on, body: 'x'.repeat(5000) })), 'code').length <= MAX_SKILLS_CHARS, 'con tope de tamaño');
done();
