import { addStep, firstThought, liveSteps, processText, stepsOn, stepsTitle } from '@/lib/process-steps';
import { check, done } from './helpers';

let s = addStep(undefined, 'model', 'Respondo con LFM');
s = addStep(s, 'model', 'Respondo con LFM');
check(s.length === 1, 'no repite el mismo paso seguido');
s = addStep(s, 'web', '  Busqué   «x»  ');
check(s[1]!.text === 'Busqué «x»', 'limpia espacios');
check(addStep(s, 'note', '   ').length === 2, 'un texto vacío no agrega');
for (let i = 0; i < 60; i++) s = addStep(s, 'tool', `paso ${i}`);
check(s.length === 40 && s[39]!.text === 'paso 59', 'tope de pasos');
check(liveSteps(s).length === 3 && liveSteps(undefined).length === 0, 'en vivo, los últimos 3');
check(stepsTitle(addStep(undefined, 'note', 'a')) === 'Proceso · 1 paso' && stepsTitle(s) === 'Proceso · 40 pasos', 'título con plural');
check(addStep(undefined, 'note', 'x'.repeat(400))[0]!.text.length <= 160, 'texto corto');

check(firstThought('Ok.\nEl usuario pregunta por la capital de Chile. Debo responder breve.') === 'El usuario pregunta por la capital de Chile.', 'primera frase útil');
check(firstThought('<think>\n- Revisar el documento adjunto para citar.\n') === 'Revisar el documento adjunto para citar.', 'quita viñetas y etiquetas');
check(firstThought('') === null && firstThought(undefined) === null && firstThought('ok') === null, 'sin razonamiento útil');

const t = processText([{ at: 1, kind: 'model', text: 'Respondo con LFM' }, { at: 2, kind: 'web', text: 'Busqué' }], '¿Qué es TCP?');
check(t.includes('Pregunta: ¿Qué es TCP?') && t.includes('1. 🧠') && t.includes('Se hizo así para'), 'texto para citar');
check(processText([], 'a', 'evitar inventar y citar tus apuntes').endsWith('para evitar inventar y citar tus apuntes.'), 'objetivo propio');
check(stepsOn(undefined) && stepsOn(true) && !stepsOn(false), 'activa salvo que se apague');
done();
