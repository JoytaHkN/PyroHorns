import manual from '@/data/manual.json';
import { GUIDES } from '@/data/supervivencia';
import { splitSections } from '@/lib/sections';
import { check, done } from './helpers';

check(manual.length === 34 && manual.every((m) => m.text.length > 100 && !m.text.includes('<img')), 'manual completo y sin imágenes sueltas');
check(new Set(GUIDES.map((g) => g.id)).size === GUIDES.length, 'guías sin repetir');
const text = '# Uno\n\n' + 'a '.repeat(500) + '\n\n' + 'b '.repeat(500) + '\n\n## Dos\n\nc';
const parts = splitSections(text);
check(parts.length === 3 && parts.join('\n\n') === text, 'parte por párrafos sin perder texto');
done();
