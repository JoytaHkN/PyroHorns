import { matchRoutine, parseStep, type Routine } from '@/lib/rutinas-propias';
import { check, done } from './helpers';

const now = new Date(2026, 11, 21, 8, 0);
const r: Routine = { id: '1', name: 'Buenos días', steps: ['enciende la linterna'], enabled: true };
check(matchRoutine('buenos días', [r])?.id === '1', 'la frase la activa');
check(matchRoutine('Activa la rutina buenos días', [r])?.id === '1', '«activa la rutina …»');
check(matchRoutine('buenas tardes', [r]) === null, 'otra frase no');
check(matchRoutine('buenos días', [{ ...r, enabled: false }]) === null, 'apagada no corre');
check(parseStep('enciende la linterna', now).ok, 'orden válida');
check(!parseStep('cuéntame un chiste', now).ok, 'lo que la planilla no entiende se rechaza');
check(!parseStep('manda un sms a Ana que diga hola', now).ok, 'enviar SMS no entra en una rutina');
done();
