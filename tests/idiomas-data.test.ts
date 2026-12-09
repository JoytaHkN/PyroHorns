import { LANGUAGES, languageById, tutorPrompt } from '@/data/idiomas';
import { tokens } from '@/lib/pronounce';
import { check, done } from './helpers';

check(LANGUAGES.map((l) => l.id).join() === 'en,zh,ru,de,fr', 'los cinco idiomas pedidos');
const ids = LANGUAGES.flatMap((l) => [...l.sounds.map((s) => `${l.id}:${s.id}`), ...l.phrases.map((p) => p.id)]);
check(new Set(ids).size === ids.length, 'identificadores únicos');
for (const l of LANGUAGES) {
  check(l.sounds.length >= 10 && l.phrases.length >= 14 && l.prosody.length >= 3 && l.sounds.every((s) => s.tip.length > 20), `${l.name}: sonidos, frases y entonación completos`);
  check(l.phrases.every((p) => p.es && p.target && tokens(p.target, l.id).length > 0), `${l.name}: cada frase se puede calificar`);
  check(l.id === 'zh' ? l.phrases.every((p) => !!p.roman) : l.phrases.every((p) => !!p.ipa && !!p.figurada), `${l.name}: trae ${l.id === 'zh' ? 'pinyin' : 'fonética y lectura figurada'}`);
}
check(languageById('de')!.sounds.find((s) => s.id === 'ich')!.tip.includes('chilena'), 'usa el español de Chile como punto de partida');
check(tutorPrompt(languageById('fr')!).includes('chileno') && languageById('xx') === undefined, 'tutor y búsqueda');
done();
