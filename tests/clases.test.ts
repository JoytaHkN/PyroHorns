import { gradeFromScore, lessonsOf } from '@/data/clases';
import { LANGUAGES, languageById } from '@/data/idiomas';
import { check, done } from './helpers';

for (const l of LANGUAGES) {
  const lessons = lessonsOf(l);
  check(lessons.length >= 5 && lessons.every((c) => c.phrases.length >= 1 && c.phrases.length <= 4 && c.sounds.length <= 2), `${l.name}: clases cortas`);
  check(lessons.every((c) => c.sounds.every((id) => l.sounds.some((s) => s.id === id)) && c.phrases.every((id) => l.phrases.some((p) => p.id === id))), `${l.name}: todo existe`);
  check(l.phrases.every((p) => lessons.some((c) => c.phrases.includes(p.id))) && l.sounds.every((s) => lessons.some((c) => c.sounds.includes(s.id))), `${l.name}: no queda nada fuera`);
}
check(lessonsOf(languageById('en')!)[0]!.title === 'Saludar' && gradeFromScore(5) === 2 && gradeFromScore(3) === 1 && gradeFromScore(1) === 0, 'orden del inglés y notas');
done();
