// El manual de supervivencia traducido al español (docs/manual-es → src/data/manual-es.json) no pierde títulos, enlaces ni texto.
import manual from '@/data/manual.json';
import manualEs from '@/data/manual-es.json';
import { check, done } from './helpers';

const es = manualEs as Record<string, string>;
const headings = (t: string) => (t.match(/^#{1,6} /gm) ?? []).length;
const links = (t: string) => (t.match(/\]\(([^)]*)\)/g) ?? []).sort().join('|');

check(Object.keys(es).every((id) => manual.some((m) => m.id === id)), 'solo hay traducciones de capítulos que existen');
for (const m of manual.filter((x) => es[x.id])) {
  const t = es[m.id]!;
  check(headings(t) === headings(m.text), `${m.id}: mismos títulos`);
  check(links(t) === links(m.text), `${m.id}: mismos enlaces`);
  const ratio = t.length / m.text.length;
  check(ratio > 0.85 && ratio < 1.5, `${m.id}: largo parecido (${ratio.toFixed(2)})`);
  check(t.split(/\n{2,}/).length / m.text.split(/\n{2,}/).length > 0.85, `${m.id}: mismos párrafos`);
}
// Desde el 2026-12-26 el manual está entero en español: que no vuelva a quedar un capítulo en inglés.
check(manual.every((m) => es[m.id]), `todos los capítulos traducidos (${Object.keys(es).length} de ${manual.length})`);
// Tuteo en todo el manual, como en los capítulos hechos a mano.
check(manual.every((m) => !/\b(usted|ustedes|vosotros|vuestr[oa]s?)\b/i.test(es[m.id] ?? '')), 'sin «usted» ni «vosotros»');
// Decimales con coma (en Chile); el punto queda para los miles, como «1.000».
check(manual.every((m) => !/(?<![\w.#/-])\d+\.\d{1,2}(?!\d)(?![\w.]*\))/.test((es[m.id] ?? '').replace(/FM \d+-\d+\.\d+|USB \d\.\d/g, ''))), 'decimales con coma');
console.log(`manual-es: ${Object.keys(es).length} de ${manual.length} capítulos traducidos`);
done();
