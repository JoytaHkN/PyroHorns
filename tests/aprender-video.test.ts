// P096: el guion de un video de lección sale de cada lección y se mantiene corto y completo.
import { COURSES } from '@/data/aprender';
import { guionDeVideo, inicios, limpiar, primeraIdea, titular, MAX_CHARS_PASO, MAX_SEGUNDOS, MAX_TITULAR, MIN_ESCENA } from '@/lib/aprender/video';
import { check, done } from './helpers';

check(limpiar('Una **espera circular** con `flock` y *énfasis*') === 'Una espera circular con flock y énfasis', 'los subtítulos no llevan marcas de Markdown');
check(titular('El **interbloqueo** es grave') === 'interbloqueo' && titular('Sin negrita en este paso largo') === 'Sin negrita en este', 'el titular es lo primero en negrita o las primeras palabras');

check(primeraIdea('Primera frase corta. Segunda frase que no se lee.') === 'Primera frase corta.', 'de un paso se lee su primera idea');
check(primeraIdea(`${'palabra, '.repeat(40)}fin.`).length <= MAX_CHARS_PASO + 1, 'una frase larguísima se corta en una coma');
check(titular('La **receta práctica: tomar siempre los candados en el mismo orden** vale').length <= MAX_TITULAR + 1, 'un titular largo se acorta');
const problemas: string[] = [];
let lecciones = 0;
let mayor = 0;
for (const c of COURSES) {
  for (const l of c.lessons) {
    lecciones++;
    const g = guionDeVideo(l, c.title);
    const where = `${c.id}/${l.id}`;
    const pasos = g.escenas.filter((e) => e.kind === 'paso');
    if (g.escenas[0]?.kind !== 'gancho') problems(`${where}: no empieza con un gancho`);
    if (g.escenas.at(-1)?.kind !== 'cierre') problems(`${where}: no termina con una invitación`);
    if (pasos.length !== l.steps.length) problems(`${where}: ${pasos.length} escenas de paso para ${l.steps.length} pasos`);
    pasos.forEach((e, i) => {
      if (e.kind === 'paso' && (e.n !== i + 1 || e.de !== l.steps.length || e.paso !== i)) problems(`${where}: contador mal en el paso ${i + 1}`);
    });
    if (g.escenas.some((e) => e.dur < MIN_ESCENA || !e.narracion.trim())) problems(`${where}: una escena sin texto o muy corta`);
    if (g.escenas.some((e) => /\*\*|`/.test(e.narracion))) problems(`${where}: quedó Markdown en la narración`);
    if (g.total > MAX_SEGUNDOS) problems(`${where}: dura ${g.total} s (tope ${MAX_SEGUNDOS})`);
    if (g.total < 25) problems(`${where}: dura solo ${g.total} s`);
    const t = inicios(g);
    if (t.some((x, i) => i > 0 && x <= (t[i - 1] ?? 0))) problems(`${where}: escenas que no avanzan`);
    mayor = Math.max(mayor, g.total);
  }
}
function problems(m: string) {
  problemas.push(m);
}
check(lecciones === 60, 'hay guion para las 60 lecciones');
check(problemas.length === 0, `todos los guiones son coherentes${problemas.length ? `:\n  ${problemas.join('\n  ')}` : ''}`);
check(mayor <= MAX_SEGUNDOS, `el más largo dura ${mayor} s`);
// Una lección con «predice»: el gancho es su pregunta y el final la contesta.
const rep = COURSES.find((c) => c.id === 'so')!.lessons.find((l) => l.id === 'reemplazo')!;
const g = guionDeVideo(rep, 'SO');
check(g.escenas[0]?.kind === 'gancho' && g.escenas[0].pregunta.includes('anomalía') === false && g.escenas[0].pregunta === limpiar(rep.predice!.q), 'el gancho es la pregunta de «predice»');
check(g.escenas.some((e) => e.kind === 'resumen') && g.escenas.some((e) => e.kind === 'pregunta' && e.respuesta === rep.predice!.answer), 'trae el resumen y la respuesta al gancho');
done();
