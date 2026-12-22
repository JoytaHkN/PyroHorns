import { areaOf, buildQuiz, dayKey, overallStats, streakOf, topicStats, withDay, xpFor } from '@/lib/estudio-progreso';
import { check, done } from './helpers';

check(areaOf('Seguridad en Base de Datos').id === 'datos' || areaOf('Seguridad en Base de Datos').id === 'seg', 'asignatura con área');
check(areaOf('Redes de Computadores').id === 'redes' && areaOf('Inglés Técnico').id === 'otros', 'área por nombre y «general» por defecto');
check(topicStats(['a'], ['a', 'b']).pct === 50 && topicStats(undefined, []).pct === 0, 'avance por temas');
check(overallStats({ x: ['a', 'b'] }, [{ id: 'x', topics: ['a', 'b'] }, { id: 'y', topics: ['c', 'd'] }]).pct === 50, 'avance de todo el bimestre');

const today = new Date(2026, 11, 22, 12).getTime();
const day = 86_400_000;
check(streakOf([dayKey(today), dayKey(today - day), dayKey(today - 2 * day)], today) === 3, 'racha de 3 días');
check(streakOf([dayKey(today - day)], today) === 1 && streakOf([dayKey(today - 3 * day)], today) === 0, 'ayer cuenta; hace 3 días la rompió');
check(withDay([dayKey(today)], today).length === 1, 'un día no se repite');

const cards = Array.from({ length: 8 }, (_, i) => ({ q: `P${i}`, a: `R${i}` }));
const quiz = buildQuiz(cards, 4, 7);
check(quiz.length === 4 && quiz.every((it) => it.options.length === 4 && it.options[it.answer] === `R${it.q.slice(1)}`), 'quiz: 4 opciones y la correcta marcada');
check(JSON.stringify(buildQuiz(cards, 4, 7)) === JSON.stringify(quiz) && buildQuiz(cards.slice(0, 2), 4, 1).length === 0, 'quiz estable y sin tarjetas suficientes no se arma');
check(xpFor(3, 2) === 70, 'puntos');
done();
