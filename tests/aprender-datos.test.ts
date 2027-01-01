import { COURSES, courseById, coursesForSubject, lessonById, lessonKey } from '@/data/aprender';
import { COURSE_META } from '@/data/aprender/catalogo';
import { hostOf, sameSite, webById, WEBS } from '@/data/aprender/webs';
import { MALLA } from '@/data/ciber';
import { CANVAS_H, CANVAS_W, type WidgetId } from '@/lib/aprender/tipos';
import { check, done } from './helpers';

const WIDGETS: WidgetId[] = ['caesar', 'hash', 'dh', 'rsa', 'password', 'binary', 'scheduler', 'paging', 'race', 'subnet', 'tokens', 'temperature', 'similarity', 'cache', 'ring', 'bucket', 'percentiles', 'capacity', 'replacement'];
const subjects = new Set(MALLA.flatMap((b) => b.subjects.map((s) => s.id)));
const problems: string[] = [];
const used = new Set<string>();

check(COURSES.length === 6 && new Set(COURSES.map((c) => c.id)).size === 6, 'seis cursos con id distinto');
for (const c of COURSES) {
  if (!webById(c.web)) problems.push(`${c.id}: web «${c.web}» no existe`);
  for (const s of c.subjects) if (!subjects.has(s)) problems.push(`${c.id}: asignatura «${s}» no está en la malla`);
  if (c.lessons.length < 8) problems.push(`${c.id}: solo ${c.lessons.length} lecciones`);
  if (new Set(c.lessons.map((l) => l.id)).size !== c.lessons.length) problems.push(`${c.id}: lecciones con id repetido`);
  for (const l of c.lessons) {
    const where = `${c.id}/${l.id}`;
    const ids = new Set(l.nodes.map((n) => n.id));
    const h = l.height ?? CANVAS_H;
    if (ids.size !== l.nodes.length) problems.push(`${where}: nodos repetidos`);
    for (const n of l.nodes) if (n.x < 30 || n.x > CANVAS_W - 30 || n.y < 20 || n.y > h - 15) problems.push(`${where}: «${n.id}» fuera del lienzo (${n.x}, ${n.y})`);
    for (const k of l.links) if (!ids.has(k.from) || !ids.has(k.to)) problems.push(`${where}: enlace ${k.from}→${k.to} sin nodo`);
    if (l.steps.length < 4) problems.push(`${where}: menos de 4 pasos`);
    l.steps.forEach((s, i) => {
      const refs = [...(s.focus ?? []), ...(s.hide ?? []), ...Object.keys(s.state ?? {}), ...(s.flow ?? []).flatMap((f) => [f.from, f.to])];
      for (const r of refs) if (!ids.has(r)) problems.push(`${where} paso ${i + 1}: «${r}» no existe`);
      for (const f of s.flow ?? []) if ((s.hide ?? []).includes(f.from) || (s.hide ?? []).includes(f.to)) problems.push(`${where} paso ${i + 1}: viaja hacia un nodo oculto`);
      if (!s.text.trim()) problems.push(`${where} paso ${i + 1}: sin texto`);
    });
    if (l.widget) {
      if (!WIDGETS.includes(l.widget)) problems.push(`${where}: simulador «${l.widget}» desconocido`);
      used.add(l.widget);
    }
    if (!l.quiz?.length) problems.push(`${where}: sin preguntas`);
    for (const q of l.quiz ?? []) if (q.answer < 0 || q.answer >= q.options.length || q.options.length < 2) problems.push(`${where}: pregunta mal armada «${q.q}»`);
    if (l.practice && (!l.practice.script.trim() || !l.practice.answer.trim())) problems.push(`${where}: práctica incompleta`);
    // Las prácticas son bash: una interpolación de JavaScript olvidada dejaría «undefined» o «[object Object]».
    if (l.practice && /undefined|\[object /.test(l.practice.script)) problems.push(`${where}: práctica con una interpolación rota`);
    // P095: el método nuevo. «Predice» y «Prueba esto» solo tienen sentido con un simulador; «En pocas palabras» trae sus tres líneas.
    if ((l.predice || l.prueba?.length) && !l.widget) problems.push(`${where}: «predice» o «prueba» sin simulador`);
    if (l.predice && (l.predice.answer < 0 || l.predice.answer >= l.predice.options.length || !l.predice.why.trim())) problems.push(`${where}: «predice» mal armada`);
    if (l.prueba && (l.prueba.length < 2 || l.prueba.some((t) => !t.trim()))) problems.push(`${where}: «prueba esto» con menos de 2 retos o uno vacío`);
    if (l.breve && ![l.breve.que, l.breve.porque, l.breve.compromiso].every((t) => t.trim().length > 20)) problems.push(`${where}: «en pocas palabras» incompleto`);
  }
}
check(problems.length === 0, `datos de las lecciones coherentes${problems.length ? `:\n  ${problems.join('\n  ')}` : ''}`);
check(WIDGETS.every((w) => used.has(w)), `cada simulador lo usa alguna lección (faltan: ${WIDGETS.filter((w) => !used.has(w)).join(', ') || 'ninguno'})`);
check(COURSES.reduce((n, c) => n + c.lessons.length, 0) === 60, 'sesenta lecciones (48 y doce nuevas de P095)');
check(['so', 'redes', 'diseno'].every((id) => (courseById(id)?.lessons.length ?? 0) >= 11), 'los tres cursos ampliados tienen 11 lecciones o más');

check(lessonById('cripto', 'dh')?.index === 2 && lessonById('cripto', 'nada') === null && lessonById('nada', 'dh') === null, 'buscar lecciones');
check(courseById('redes')?.web === 'protocol' && lessonKey('so', 'hilos') === 'so/hilos', 'buscar cursos y claves');
check(coursesForSubject('cripto').some((c) => c.id === 'cripto') && coursesForSubject('ingb1').length === 0, 'cursos por asignatura');
check(COURSE_META.length === COURSES.length && COURSES.every((c) => { const m = COURSE_META.find((x) => x.id === c.id); return !!m && m.title === c.title && m.web === c.web && m.subjects === c.subjects; }), 'el catálogo liviano coincide con los cursos');

check(WEBS.length === 6 && WEBS.every((w) => w.url.startsWith('https://') && COURSES.some((c) => c.id === w.course)), 'seis webs con https y su curso');
check(hostOf('https://www.Ejemplo.cl/a?b') === 'ejemplo.cl' && hostOf('mailto:x@y.cl') === '', 'dominio de una dirección');
check(sameSite('https://os-visualized.vercel.app/', 'https://os-visualized.vercel.app/es/lesson/3'), 'misma web');
check(!sameSite('https://os-visualized.vercel.app/', 'https://otro.vercel.app/'), 'otra web del mismo alojamiento no cuenta como la misma');
check(!sameSite('https://designedtoscale.app/', 'https://designedtoscale.app.evil.cl/'), 'un dominio que solo empieza igual no cuenta');
check(sameSite('https://designedtoscale.app/', 'https://www.designedtoscale.app/curso'), 'www cuenta como la misma web');

done();
