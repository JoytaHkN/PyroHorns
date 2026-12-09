// P85: detectar cuándo se pide una imagen.
import { stepsFor, isExampleEcho, refusedImage, IMAGE_PROFILES, availableProfiles, chosenProfile, cleanPrompt, looksSpanish, englishPrompt, imagePrompt, imageRequest } from '@/lib/imagegen';
import { DOWNLOADS } from '@/data/downloads';
import { LOCAL_MODELS } from '@/data/models';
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
check(availableProfiles(() => true).map((p) => p.id).join() === 'dreamshaper-lcm,realista,anime,sdxs', 'los cuatro generadores, DreamShaper por defecto');
check(IMAGE_PROFILES.every((p) => LOCAL_MODELS.some((m) => m.id === p.modelId && m.kind === 'imagegen') && !!DOWNLOADS[p.modelId]), 'cada generador está en Modelos y se descarga desde la app');
check(availableProfiles(has(['dreamshaper8-lcm']))[0]?.steps === 6, 'DreamShaper en 6 pasos');
check(chosenProfile(availableProfiles(() => true), 'sd15')?.id === 'dreamshaper-lcm', 'quien tenía elegido SD 1.5 pasa a DreamShaper');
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
check(isExampleEcho('naruto', 'a blue house by the sea') && !isExampleEcho('una casa azul junto al mar', 'a blue house by the sea'), 'el ejemplo copiado no vale');
check(refusedImage(['una niña desnuda']) && refusedImage(['sexy girl'], 'anime') && !refusedImage(['una niña en el parque']) && !refusedImage(['un paisaje'], 'anime'), 'sin imágenes sexuales de menores');
check(stepsFor(IMAGE_PROFILES[0]!, true) === 4 && stepsFor(IMAGE_PROFILES[0]!, false) === 6 && stepsFor(IMAGE_PROFILES.find((p) => p.id === 'sdxs')!, true) === 1, 'modo rápido: 4 pasos como máximo');
done();
