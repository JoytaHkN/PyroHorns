import { classLabel, cleanWeb, masterFile, mergePrompt, parseMerge, PHONE_LIMITS, splitMaterial, webPrompt, webTopics, withVersion } from '@/lib/apunte-maestro';
import { check, done } from './helpers';

const raw = 'APUNTE:\n## Redes\n- El modelo OSI tiene **7** capas.\n\nAVISOS:\n- Antes decía 5 capas; ahora dice 7.\n- Ninguno';
const p = parseMerge(raw);
check(p.notes.startsWith('## Redes') && !p.notes.includes('AVISOS') && !p.notes.includes('**'), 'separa el apunte');
check(p.warnings.length === 1 && p.warnings[0]!.includes('7'), 'los avisos quedan; «Ninguno» no cuenta');
check(parseMerge('solo texto').notes === 'solo texto' && parseMerge('solo texto').warnings.length === 0, 'sin secciones: todo es apunte');
check(parseMerge('APUNTE:\nx\nAVISOS:\n- Ninguno').warnings.length === 0, 'sin avisos');

const chunks = splitMaterial(('línea de prueba número uno\n').repeat(300), PHONE_LIMITS.chunk, 3);
check(chunks.length === 3 && chunks.every((c) => c.length <= PHONE_LIMITS.chunk), 'trozos del tamaño que cabe, con tope');
check(splitMaterial('  ', 100).length === 0 && splitMaterial('corto', 100).length === 1, 'vacío y corto');

const v1 = withVersion(undefined, 'a', [], 'Clase 1', 1);
const v2 = withVersion(v1, 'ab', ['cambio'], 'Clase 2', 2);
const v2b = withVersion(v2, 'abc', ['otro'], 'Clase 2', 3);
check(v2.versions.length === 2 && v2.versions[1]!.v === 2 && v1.versions[0]!.text === 'a', 'cada clase es una versión y la anterior se conserva');
check(v2b.versions.length === 2 && v2b.versions[1]!.warnings.join() === 'cambio,otro' && v2b.versions[1]!.text === 'abc', 'los trozos de una clase se suman en la misma versión');
let many = v1;
for (let i = 2; i < 14; i++) many = withVersion(many, 't', [], `Clase ${i}`, i);
check(many.versions.length === 8, 'máximo 8 versiones');

check(mergePrompt({ subject: 'Redes', topics: ['OSI'], previous: '', material: 'x', clase: classLabel(3) }).includes('Clase 3'), 'el pedido nombra la clase');
check(mergePrompt({ subject: 'R', topics: [], previous: 'ant', material: 'x', clase: 'Clase 1' }).includes('MÁS RECIENTE'), 'lo más reciente prevalece y se avisa');
check(webTopics('Hablamos del cifrado simétrico y AES', ['Cifrado simétrico', 'Firmas digitales', 'Hashing'], 2)[0] === 'Cifrado simétrico', 'solo temas que están en el apunte');
check(webPrompt({ subject: 'S', notes: 'n', results: 'r' }).includes('[web]') && webPrompt({ subject: 'S', notes: 'n', results: 'r' }).includes('vale lo del apunte'), 'internet complementa y el apunte manda');
check(cleanWeb('Sin complemento.') === '' && cleanWeb('**x** [web]') === 'x [web]', 'limpia el complemento');
const file = masterFile('Redes', { ...v2, web: { at: 1, text: 'dato [web]', links: [{ title: 'RFC', url: 'https://x.org' }] } });
check(file.includes('Versión 2') && file.includes('## Cambios y contradicciones') && file.includes('no es de tu material'), 'el archivo separa lo de internet');
done();
