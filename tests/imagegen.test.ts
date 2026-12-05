// P85: detectar cuándo se pide una imagen.
import { cleanPrompt, imageRequest } from '@/lib/imagegen';
import { check, done } from './helpers';

check(imageRequest('genera una imagen de un gato astronauta') === 'un gato astronauta', 'genera una imagen de…');
check(imageRequest('¿Me puedes dibujar un dragón chileno?') === 'un dragón chileno', 'me puedes dibujar…');
check(imageRequest('hazme un dibujo de la cordillera nevada') === 'la cordillera nevada', 'hazme un dibujo de…');
check(imageRequest('@imagen atardecer en Valparaíso') === 'atardecer en Valparaíso', '@imagen');
check(imageRequest('crea una nota de compras') === null && imageRequest('qué es una imagen ISO') === null && imageRequest('haz la tarea') === null, 'otras frases no');
check(cleanPrompt('"a cute cat, digital art"\nmás texto') === 'a cute cat, digital art' && cleanPrompt('') === null, 'limpia el prompt');
done();
