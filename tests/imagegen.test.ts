// P85: detectar cuándo se pide una imagen.
import { availableProfiles, cleanPrompt, looksSpanish, englishPrompt, imagePrompt, imageRequest } from '@/lib/imagegen';
import { check, done } from './helpers';

check(imageRequest('genera una imagen de un gato astronauta') === 'un gato astronauta', 'genera una imagen de…');
check(imageRequest('¿Me puedes dibujar un dragón chileno?') === 'un dragón chileno', 'me puedes dibujar…');
check(imageRequest('hazme un dibujo de la cordillera nevada') === 'la cordillera nevada', 'hazme un dibujo de…');
check(imageRequest('@imagen atardecer en Valparaíso') === 'atardecer en Valparaíso', '@imagen');
check(imageRequest('@Dibuja un gato con botas') === 'un gato con botas' && imageRequest('@dibuja') === '', '@dibuja, también solo');
check(imageRequest('@dibujante famoso') === null, '@dibujante no es la orden');
check(imageRequest('Creame una imagen pequeña de un gato con botas') === 'un gato con botas', 'adjetivo de tamaño en medio (visto en el móvil)');
check(imageRequest('hazme un dibujo animado de un perro') === 'un perro, animado', 'el estilo se conserva');
check(imageRequest('crea una nota de compras') === null && imageRequest('qué es una imagen ISO') === null && imageRequest('haz la tarea') === null, 'otras frases no');
check(cleanPrompt('"a cute cat, digital art"\nmás texto') === 'a cute cat, digital art' && cleanPrompt('') === null, 'limpia el prompt');
const has = (ids: string[]) => (id: string) => ids.includes(id);
check(availableProfiles(has(['dreamshaper8-lcm', 'sd15-q4', 'lcm-lora-sd15'])).map((p) => p.id).join() === 'dreamshaper-lcm,sd15-lcm,sd15', 'con todo: los tres perfiles, el mejor primero');
check(availableProfiles(() => true).every((p) => (p.method === 'lcm') === (p.cfg === 1 && !!p.fastDecode)), 'LCM: CFG 1 y final rápido; SD 1.5 de 20 pasos, como referencia');
check(availableProfiles(has(['sd15-q4'])).map((p) => p.id).join() === 'sd15', 'solo SD 1.5: sin LCM-LoRA no hay perfil LCM');
check(availableProfiles(has([])).length === 0, 'nada instalado: ninguno');
// Visto en el móvil: «gatito recién nacido» salió como un bebé con orejas de gato.
const kitten = 'un gatito recién nacido';
check(imagePrompt(kitten, 'a cute newborn baby with cat ears').startsWith('a newborn kitten, animal,'), 'una persona inventada se descarta');
check(imagePrompt(kitten, 'a newborn baby cat').startsWith('a newborn kitten,'), '«baby cat» es «kitten»');
check(imagePrompt('un gato con botas', 'a cat with boots') === 'a cat with boots, highly detailed, sharp focus', 'una traducción fiel no se toca');
check(imagePrompt('un perro en la playa', 'the beach').startsWith('a dog, the beach'), 'el animal no se pierde');
check(imagePrompt('una niña con su gato', 'a girl with her cat').startsWith('a girl with her cat'), 'si se pide una persona, se respeta');
check(imagePrompt('un perro y un gato', 'a dog and a cat').startsWith('a dog and a cat'), 'dos animales');
check(cleanPrompt('un gato = a cat.') === 'a cat' && englishPrompt('un gato').endsWith('un gato =') && !englishPrompt('x').includes('estilo y detalles visuales'), 'traducción literal');
check(imageRequest('@dibuja una imagen de la 1ra guerra mundial') === 'la 1ra guerra mundial', '@dibuja sin «una imagen de»');
check(looksSpanish('una imagen de la 1ra guerra mundial') && looksSpanish('un niño') && !looksSpanish('an image of the first world war') && !looksSpanish('a cat with boots in the rain'), 'reconoce lo que quedó sin traducir');
done();
