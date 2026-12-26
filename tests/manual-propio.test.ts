// Capítulos propios de Supervivencia (docs/manual-propio → src/data/manual-propio.json): en español, al día con su fuente
// y sin chocar con los capítulos del manual traducido. El primero, «Pesca en río, lago y mar», se pidió el 2026-12-26.
import { existsSync, readFileSync } from 'node:fs';
import manual from '@/data/manual.json';
import own from '@/data/manual-propio.json';
import { check, done } from './helpers';

check(own.length > 0 && own.every((m) => m.id && m.title && m.text.length > 1000), 'cada capítulo propio tiene id, título y texto');
check(own.every((m) => !manual.some((x) => x.id === m.id)), 'los ids no chocan con los del manual traducido');
check(new Set(own.map((m) => m.id)).size === own.length, 'ids sin repetir');
check(own.every((m) => !/\b(usted|ustedes|vosotros|vuestr[oa]s?)\b/i.test(m.text)), 'tuteo: sin «usted» ni «vosotros»');
check(own.every((m) => !/(?<![\w.#/-])\d+\.\d{1,2}(?!\d)/.test(m.text)), 'decimales con coma');
// Los diagramas van en bloques de código, que no se ajustan: deben caber en un teléfono angosto.
const wide = own.flatMap((m) => (m.text.match(/```[\s\S]*?```/g) ?? []).flatMap((b) => b.split('\n').filter((l) => [...l].length > 32)));
check(wide.length === 0, `diagramas de hasta 32 caracteres de ancho${wide.length ? `: ${wide[0]}` : ''}`);

const pesca = own.find((m) => m.id === 'Pesca');
check(pesca !== undefined, 'existe el capítulo de pesca');
const heads = (pesca?.text.match(/^### .+$/gm) ?? []).join('\n');
for (const h of ['RÍO', 'LAGO', 'MAR', 'ANZUELOS', 'SEÑUELOS', 'PESCA CON MOSCA', 'CEBOS', 'NUDOS', 'MONTAJES', 'SEGURIDAD']) check(heads.includes(h), `pesca: sección ${h}`);
for (const t of ['Tenkara', 'circular', 'cucharilla', 'tippet', 'Clinch', 'Palomar', 'Paternóster', 'Espinel', 'Marea roja', 'refracción', 'Didymo'])
  check(pesca?.text.toLowerCase().includes(t.toLowerCase()) ?? false, `pesca: trata «${t}»`);

// El JSON se genera con scripts/build-manual-propio.py: que no quede atrás de la fuente.
for (const m of own) {
  const file = `docs/manual-propio/${m.id}.md`;
  if (!existsSync(file)) continue;
  const raw = readFileSync(file, 'utf8');
  const nl = raw.indexOf('\n');
  check(raw.slice(2, nl).trim() === m.title && raw.slice(nl + 1).replace(/^\n+|\n+$/g, '') === m.text, `${m.id}: el JSON está al día con ${file}`);
}
done();
