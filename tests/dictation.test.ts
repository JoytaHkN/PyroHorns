import { cleanTranscript } from '@/lib/voice/text';
import { correctCommand, correctWords, editDistance, refineTranscript } from '@/lib/voice/refine';
import { COMMAND_WORDS, whisperPrompt } from '@/lib/voice/vocabulary';
import { check, done } from './helpers';

// Ruido y silencio (P26-A2): lo que no es habla no se envía.
check(cleanTranscript('[Música]') === '', 'música entre corchetes: nada que enviar');
check(cleanTranscript('Llama a Ana [música]') === 'Llama a Ana', 'se quita la etiqueta y queda lo dicho');
check(cleanTranscript('♪ ♪ (risas) *suspiro*') === '', 'notas, risas y suspiros: nada');
check(cleanTranscript('Gracias por ver') === '', 'frase de relleno de whisper');
check(cleanTranscript(' R.I.P.') === '' && cleanTranscript('Pon RIP en la nota') === 'Pon RIP en la nota', 'lo que whisper inventa con música (visto en el móvil)');
check(cleanTranscript('Contactos: Ana, Pedro.') === '', 'eco del vocabulario: se descarta');
check(cleanTranscript('¿Qué hora es?') === '¿Qué hora es?', 'una pregunta normal no se toca');
check(cleanTranscript('  sí,   hazlo  ') === 'sí, hazlo', 'espacios sobrantes');
check(cleanTranscript('...') === '', 'solo signos: nada');

// Vocabulario (P26-A1): órdenes y contactos para whisper y para la corrección.
check(whisperPrompt(['Ana', 'Pedro']).includes('Contactos: Ana, Pedro.'), 'el prompt lleva los contactos');
check(!whisperPrompt([]).includes('Contactos'), 'sin contactos no hay lista');
check(whisperPrompt(Array.from({ length: 40 }, (_, i) => `Q${i}`)).split('Q').length - 1 === 25, 'como mucho 25 contactos en el prompt');

// Corrección por palabras (P26-A3).
check(editDistance('kitten', 'sitting') === 3 && editDistance('', 'ab') === 2, 'distancia de edición');
check(correctWords('llama a Anna', ['Ana', 'Pedro']) === 'llama a Ana', 'Anna → Ana (un contacto casi igual)');
check(correctWords('mandame un mensaje a Pedrro', ['Pedro']) === 'mandame un mensaje a Pedro', 'palabras largas admiten dos letras de diferencia');
check(correctWords('agenda la reunion mañana', COMMAND_WORDS) === 'agenda la reunion mañana', 'una palabra ya conocida no se toca');
check(correctWords('Marxo', ['Mario', 'Marco']) === 'Marxo', 'si dos términos quedan igual de cerca, no adivina');
check(correctWords('a Ana le digo', ['Pedro']) === 'a Ana le digo', 'palabras cortas no se tocan');

// P35: en una frase libre no se cambia nada; antes «para» acababa convertido en un contacto parecido (nombres inventados).
check(correctCommand('los comandos típicos para utilizar en Linux') === 'los comandos típicos para utilizar en Linux', 'una frase libre se respeta');
check(correctCommand('qué realiza cada uno') === 'qué realiza cada uno', 'tampoco palabras largas');
check(correctCommand('el mes pesado') === 'el mes pesado', 'ni palabras parecidas a las de las órdenes');
check(correctCommand('llama a Anna') === 'llama a Anna', 'el nombre no se toca: lo resuelve la búsqueda en la agenda');
check(correctCommand('anota llamar para pedir hora') === 'anota llamar para pedir hora', 'en una nota, el texto se respeta');

// Lo que se envía: las órdenes ajustadas; lo demás, tal como se oyó (P36: sin reescritura del modelo).
const call = refineTranscript('llamar a Anna');
check(call.text === 'llamar a Anna' && !call.changed, 'una orden ya entendida no se cambia');
const free = refineTranscript('quiero que le digas a Anna que llegue tarde');
check(free.text === 'quiero que le digas a Anna que llegue tarde' && !free.changed, 'una frase libre no se toca');
done();
