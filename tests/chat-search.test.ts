import { findMatches, stepMatch } from '@/lib/chat-search';
import { check, done } from './helpers';

const texts = ['Hola, ¿qué tal?', 'La revisión técnica es en marzo', 'nada', 'REVISION final'];
check(JSON.stringify(findMatches(texts, 'revision')) === '[1,3]', 'sin distinguir tildes ni mayúsculas');
check(findMatches(texts, 'r').length === 0 && findMatches(texts, '  ').length === 0 && findMatches(texts, 'zzz').length === 0, 'con menos de 2 letras o sin coincidencias, nada');
check(stepMatch(0, 3, 1) === 1 && stepMatch(2, 3, 1) === 0 && stepMatch(0, 3, -1) === 2 && stepMatch(0, 0, 1) === 0, 'las flechas dan la vuelta');
done();
