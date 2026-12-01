// P62: frases grabadas por el usuario para la Autoprueba. Nombres inventados.
import { SAMPLE_PHRASES, sampleFile, sampleId, sampleText } from '@/lib/selftest/samples';
import { check, done } from './helpers';

check(SAMPLE_PHRASES.length === 20 && new Set(SAMPLE_PHRASES.map((p) => p.id)).size === 20, 'veinte frases numeradas');
check(sampleId('El niño realiza la tarea para el colegio pasado mañana.', 'Ana') === '01', 'frase fija');
check(sampleId('Ana Prueba', 'Ana Prueba') === '03' && sampleId('Llama a Ana Prueba', 'Ana Prueba') === '04', 'las del contacto');
check(sampleId('', null) === '20', 'sin frase: solo ruido');
check(sampleId('Una frase que no está en la lista', 'Ana') === null && sampleId('Ana', null) === null, 'lo demás no tiene grabación');
check(sampleText(SAMPLE_PHRASES[3]!, 'Ana') === 'Llama a Ana.' && sampleText(SAMPLE_PHRASES[2]!, '').includes('[contacto]'), 'texto que se muestra');
check(sampleFile('/x', '04', 'a') === '/x/04a.wav', 'nombre del archivo');
done();
