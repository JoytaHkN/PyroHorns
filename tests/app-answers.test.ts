// Preguntas sobre la app que contesta la propia app (frases vistas en el móvil).
import { appAnswer, appQuestion } from '@/lib/app-answers';
import { check, done } from './helpers';

check(appQuestion('Indícame cuánto modelo GYGUF se mantienen en la memoria del celular.') === 'models', 'cuántos modelos, como lo oyó la voz');
check(appQuestion('¿Me podrías indicar cuántos modelos Jeje UF se mantienen en la memoria del celular?') === 'models', 'otra forma');
check(appQuestion('Puedes crear imágenes,') === 'images', 'imágenes');
check(appQuestion('¿Cuántos modelos de coche existen?') === null && appQuestion('crea una nota sobre imágenes') === null, 'lo demás va al modelo');
check(appAnswer('models', ['A', 'B']).includes('2 modelos') && appAnswer('models', ['A', 'B']).includes('- B'), 'lista');
check(appAnswer('images', []).startsWith('Sí. Para crear una, escribe «@dibuja»'), 'crear y ver imágenes');
// 60: LFM3 contesta «no tengo acceso a llamadas» aunque la instrucción dice lo contrario.
check(appQuestion('¿Puedes llamar por teléfono?') === 'calls' && appQuestion('oye, puedes hacer llamadas') === 'calls', 'preguntar si puede llamar');
check(appQuestion('puedes llamar a mamá') === null && appQuestion('¿Puedes llamar por teléfono a Juan?') === null, 'pedir una llamada sigue siendo una orden');
check(appAnswer('calls', []).startsWith('Sí.') && appAnswer('calls', []).includes('«llama a'), 'cómo pedirla');
done();
