import { parseInline } from '@/components/markdown-parse';
import { CLOUD_MODELS, LOCAL_MODELS } from '@/data/models';
import { METHOD, METHOD_LINKS, systemPrompt } from '@/lib/system-prompt';
import { check, done } from './helpers';

// Metodología de respuesta del chat general (pedida el 2026-12-27 con la grabación de otro asistente que contestaba «¿cuál es la
// farmacia de turno?»): situar la respuesta en la fecha y el lugar, lo directo primero, opciones con sus datos, fuente con fecha,
// recomendación de confirmar y enlaces de un toque. Los datos de estas pruebas son inventados.

const local = LOCAL_MODELS[0]!.id;
const cloud = CLOUD_MODELS[0]!.id;
const localPrompt = systemPrompt(local);
const cloudPrompt = systemPrompt(cloud);

// ---- Todos los modelos reciben el método ----
for (const [name, prompt] of [['teléfono', localPrompt], ['nube', cloudPrompt]] as const) {
  check(prompt.includes(METHOD), `${name}: lleva la metodología de respuesta`);
  check(prompt.includes('respuesta directa y corta') && prompt.includes('lista numerada') && prompt.includes('«Fuente:»'), `${name}: lo directo primero, opciones en lista y fuente`);
  check(prompt.includes('confirmarlo antes de ir') && prompt.includes('pasos numerados'), `${name}: recomienda confirmar y da pasos numerados`);
  check(prompt.includes('Nunca inventes teléfonos, direcciones ni horarios'), `${name}: no inventa datos de contacto`);
}
check(localPrompt.includes('botón del globo'), 'sin datos actuales sugiere activar la búsqueda en internet');

// ---- Los enlaces de un toque solo en la nube (un modelo pequeño copia los ejemplos, P32-1) ----
check(cloudPrompt.includes(METHOD_LINKS) && cloudPrompt.includes('[Llamar](tel:') && cloudPrompt.includes('google.com/maps/dir/?api=1&destination='), 'nube: formato de enlaces para llamar y para ir');
check(!localPrompt.includes('[Llamar]') && !localPrompt.includes('google.com/maps') && !localPrompt.includes('tel:'), 'teléfono: sin plantilla de enlaces que copiar');
check(!localPrompt.includes('Primera respuesta') && cloudPrompt.includes('```opciones'), 'lo de las opciones tocables sigue como antes (solo nube)');

// ---- Lo anterior no cambia ----
const detailed = systemPrompt(local, undefined, undefined, 'detallado');
check(detailed.includes('Responde con detalle') && !detailed.includes('breve y directa') && detailed.includes(METHOD), 'el nivel de detalle sigue sustituyendo la regla de largo');
check(localPrompt.includes('breve y directa') && !systemPrompt(local).includes('Hoy es'), 'sigue sin fecha propia (la pone el entorno: la caché del motor depende de que no cambie)');
check(systemPrompt(local, 'Hoy es lunes 1.').includes('Hoy es lunes 1.'), 'el entorno (fecha y lugar) se sigue añadiendo');
check(METHOD.length < 1100 && METHOD_LINKS.length < 400, `método corto para el contexto de un modelo pequeño (${METHOD.length} + ${METHOD_LINKS.length} caracteres)`);

// ---- Los enlaces que pide el método se abren con un toque (con datos inventados) ----
const answer = 'Opciones: 1. Farmacia Ejemplo, Calle Falsa 123, Ciudad Ejemplo. [Llamar](tel:+56900000000) · [Cómo llegar](https://www.google.com/maps/dir/?api=1&destination=Calle+Falsa+123+Ciudad+Ejemplo)';
const links = parseInline(answer).filter((x): x is Extract<ReturnType<typeof parseInline>[number], { kind: 'link' }> => x.kind === 'link');
check(links.length === 2 && links[0]!.url === 'tel:+56900000000' && links[0]!.text === 'Llamar', 'el enlace para llamar se abre con un toque');
check(links[1]!.url === 'https://www.google.com/maps/dir/?api=1&destination=Calle+Falsa+123+Ciudad+Ejemplo' && links[1]!.text === 'Cómo llegar', 'el enlace de la ruta (con + en vez de espacios) se abre con un toque');
// Con espacios en la dirección el enlace se rompería: por eso el método pide «+».
check(parseInline('[Cómo llegar](https://www.google.com/maps/dir/?api=1&destination=Calle Falsa 123)').every((x) => x.kind !== 'link' || x.text !== 'Cómo llegar'), 'una dirección con espacios no es un enlace (el método pide +)');

done();
