// P99: pasos de la guía a partir del texto de la casilla.
import { findTarget, guideSteps, isVoiceItem } from '@/lib/selftest/guide';
import { check, done } from './helpers';

check(guideSteps('Toca «Detener» y luego «Guardar». Otra vez «detener».').join('|') === 'Detener|Guardar', 'en orden y sin repetir');
check(guideSteps('Sin comillas').length === 0, 'sin pasos');
check(isVoiceItem({ title: 'Dictar un contacto', manual: 'Dicta el nombre' }) && !isVoiceItem({ title: 'Copiar código', manual: 'Toca «Copiar código»' }), 'casillas de voz');
const nodes = [{ t: 'Enviar' }, { t: 'Detener la generación' }, { t: 'Abrir menú' }];
check(findTarget(nodes, 'detener')?.t === 'Detener la generación' && findTarget(nodes, 'Abrir menu')?.t === 'Abrir menú' && !findTarget(nodes, 'Guardar'), 'encuentra el botón por su texto');
done();
