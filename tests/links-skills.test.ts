import { isAppLink, linkText, systemLink } from '@/lib/links';
import { parseSkill, skillsPrompt } from '@/lib/skills';
import { check, done } from './helpers';

check(linkText('pyrohorns://chat?texto=Hola%20mundo') === 'Hola mundo' && linkText('pyrohorns://x?a=1&q=uno+dos') === 'uno dos', 'texto del enlace');
check(linkText('pyrohorns://terminal/debian') === null && linkText('pyrohorns://chat?texto=%E0%A4%A') === null, 'sin texto o mal escrito');
check(isAppLink('PyroHorns://taller-chat?path=/') && !isAppLink('/chat') && !isAppLink('content://x'), 'solo los enlaces propios se filtran');
const outside = ['x://finanzas?correo=1', 'content://calendario?orden=1', 'file:///transcribir?uri=a', 'artefactos?file=x', 'https://h/finanzas'];
check(outside.every((u) => systemLink(u, false).go === '' && systemLink(u, true).go === '/' && systemLink(u, false).draft === null), 'S11: lo de fuera no abre pantallas ni deja datos');
check(systemLink('pyrohorns://taller-chat?texto=hola', false).go === '/chat' && systemLink('pyrohorns://x?texto=hola', true).draft === 'hola', 'S11: el texto de un enlace propio va al chat');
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
check(skillsPrompt(Array.from({ length: 3 }, () => ({ ...on, body: `${'x'.repeat(5000)}FIN` })), 'code').split('FIN').length === 4, 'enteras, sin recortar ninguna');
done();
