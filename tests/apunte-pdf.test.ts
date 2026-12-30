// P041: varios chats en un PDF, «Tal cual» (portada, índice, preguntas destacadas) y «Apunte didáctico» (con IA, cae a tal cual si falla).
// Datos inventados: ningún texto real del usuario.
import { readFileSync } from 'node:fs';
import {
  apunteHtml,
  capitulosApunte,
  capituloTalCual,
  Cancelado,
  documentoPdfHtml,
  limiteParejo,
  limpiarApunte,
  mensajesUtiles,
  nombreSugerido,
  partir,
  planApunte,
  presupuestoApunte,
  promptApunte,
  promptNotas,
  REGLA_NO_INVENTAR,
  SECCIONES_APUNTE,
  tipoDeSeccion,
  type ChatPdf,
} from '@/lib/apunte-pdf';
import { claseDeNota, cuerpoHtml } from '@/lib/respuesta-pdf';
import { check, done } from './helpers';

const huerto: ChatPdf = {
  titulo: 'Huerto en el balcón',
  fecha: Date.UTC(2026, 10, 3, 12),
  mensajes: [
    { id: 'a', role: 'user', content: '¿Qué plantas aguantan sol directo?' },
    { id: 'b', role: 'assistant', content: 'Tres buenas opciones:\n\n| Planta | Riego |\n|---|---|\n| Tomate | diario |\n| Romero | poco |', web: { sources: [{ title: 'Guía de ejemplo', url: 'https://ejemplo.org/huerto' }] } },
    { id: 'c', role: 'user', content: 'Gracias <b>' },
    { id: 'd', role: 'assistant', content: '', status: 'thinking' },
    { id: 'e', role: 'assistant', content: 'Falló la red', status: 'error' },
  ],
};
const redes: ChatPdf = {
  titulo: 'Subredes para principiantes',
  fecha: Date.UTC(2026, 10, 5, 12),
  mensajes: [
    { id: 'f', role: 'user', content: '¿Qué es una máscara /24?' },
    { id: 'g', role: 'assistant', content: 'Deja 254 direcciones útiles.\n\n```diagrama\nRed -> Subred A\nRed -> Subred B\n```' },
  ],
};

// --- Tal cual ---
check(mensajesUtiles(huerto.mensajes).map((m) => m.id).join() === 'a,b,c', 'sin mensajes vacíos ni con error');
const cap = capituloTalCual(huerto);
check(cap.forma === 'tal-cual' && cap.preguntas === 2, 'tal cual: cuenta las preguntas');
check((cap.html.match(/class="pregunta"/g) ?? []).length === 2 && /❓ Pregunta/.test(cap.html), 'tal cual: cada pregunta en su recuadro');
check(/<table>/.test(cap.html) && /Tomate/.test(cap.html), 'tal cual: las respuestas con sus tablas (cuerpoHtml)');
check(/Gracias &lt;b&gt;/.test(cap.html) && !/Gracias <b>/.test(cap.html), 'tal cual: el texto se escapa');
check(/Fuentes:.*Guía de ejemplo/.test(cap.html), 'tal cual: las fuentes de internet');
check(!/Falló la red/.test(cap.html), 'tal cual: sin la respuesta con error');
check(/no tiene mensajes/.test(capituloTalCual({ titulo: 'Vacía', fecha: 0, mensajes: [] }).html), 'tal cual: conversación vacía');

const doc = documentoPdfHtml({ titulo: 'Mis apuntes', fecha: '30 de diciembre de 2026', forma: 'tal-cual', capitulos: [cap, capituloTalCual(redes)] });
check(/class="portada"/.test(doc) && /Mis apuntes/.test(doc) && /2 conversaciones/.test(doc), 'documento: portada con título y número de chats');
check(/class="indice"/.test(doc) && /href="#cap-1"[^>]*>Huerto en el balcón/.test(doc) && /href="#cap-2"[^>]*>Subredes para principiantes/.test(doc), 'documento: índice con un enlace por chat');
check(/id="cap-1"/.test(doc) && /id="cap-2"/.test(doc) && /Capítulo 2/.test(doc), 'documento: un capítulo por chat');
check(/2 preguntas/.test(doc) && /1 pregunta</.test(doc), 'documento: preguntas por capítulo');
check((doc.match(/<svg/g) ?? []).length === 1, 'documento: el diagrama del segundo chat en SVG');
check(!/class="indice"/.test(documentoPdfHtml({ titulo: 'Uno', fecha: 'hoy', forma: 'tal-cual', capitulos: [cap] })) && /1 conversación</.test(documentoPdfHtml({ titulo: 'Uno', fecha: 'hoy', forma: 'tal-cual', capitulos: [cap] })), 'documento: con un solo chat, sin índice');
check(nombreSugerido(['Huerto en el balcón'], 'apunte', 0) === 'Apunte - Huerto en el balcón' && /^Conversaciones - 3 chats - /.test(nombreSugerido(['a', 'b', 'c'], 'tal-cual', 0)), 'nombre propuesto');

// --- Recuadros didácticos ---
check(claseDeNota('💡 La idea') === 'idea' && claseDeNota('**⚠️ Ojo:** no') === 'ojo' && claseDeNota('Ojo: cuidado') === 'ojo' && claseDeNota('✅ Hazlo') === 'accion' && claseDeNota('Una cita') === null, 'clase de la cita');
check(/class="nota nota-idea"/.test(cuerpoHtml('> 💡 Riega temprano')) && /<blockquote>/.test(cuerpoHtml('> Una cita normal')), 'cita con 💡 como recuadro; las demás igual que antes');
check(tipoDeSeccion('En pocas palabras')?.clase === 'resumen' && tipoDeSeccion('🔑 Conceptos clave')?.clase === 'clave' && tipoDeSeccion('Qué hacer ahora')?.clase === 'accion' && tipoDeSeccion('Preguntas de repaso')?.clase === 'repaso' && tipoDeSeccion('Ojo')?.clase === 'ojo' && tipoDeSeccion('Historia') === null, 'secciones reconocidas');
const ap = apunteHtml('Intro suelta\n\n## En pocas palabras\nLo esencial.\n\n## Historia\nAlgo.\n\n```lista\n## no es sección\n- [ ] a\n```\n\n## Preguntas de repaso\n1. ¿Qué?\n\n```detalles\nRespuestas\n1. Eso.\n```');
check(/<p>Intro suelta<\/p>/.test(ap) && /caja caja-resumen/.test(ap) && /💡 En pocas palabras/.test(ap), 'apunte: resumen en su recuadro');
check(/<h3>Historia<\/h3>/.test(ap) && /caja caja-repaso/.test(ap) && /Respuestas/.test(ap), 'apunte: sección normal y repaso con sus respuestas');
check(!/caja-t">[^<]*no es sección/.test(ap), 'apunte: un «##» dentro de un bloque de código no corta secciones');

// --- Lo que se le pide al modelo ---
const p = promptApunte({ titulo: 'Huerto', material: 'P: hola\n\nR: chao' });
check(SECCIONES_APUNTE.every((s) => p.includes(`## ${s}`)), 'prompt: todas las secciones');
check(p.includes(REGLA_NO_INVENTAR) && /No inventes datos/.test(p), 'prompt: la regla de no inventar');
check(/Sin saludos/.test(p) && /```detalles```/.test(p) && /```diagrama```/.test(p) && /```comparar```/.test(p) && /> 💡/.test(p), 'prompt: sin saludos, respuestas plegadas y bloques visuales');
check(/P: hola/.test(p) && /Notas tomadas/.test(promptApunte({ titulo: 'x', material: 'y', deNotas: true })), 'prompt: con la conversación o con las notas');
check(promptNotas({ titulo: 'x', material: 'm', parte: 2, partes: 3, palabras: 300 }).includes(REGLA_NO_INVENTAR) && /Parte 2 de 3/.test(promptNotas({ titulo: 'x', material: 'm', parte: 2, partes: 3, palabras: 300 })), 'prompt de notas: parte y regla');

// --- Cuánto cabe ---
const chico = presupuestoApunte(4096);
const grande = presupuestoApunte(128_000);
check(chico.material >= 2000 && chico.material / 3.2 + chico.salida / 3.2 + 2900 / 3.2 <= 4096 + 1, 'presupuesto: cabe en 4096 tokens');
check(grande.material === 40_000 && grande.salida === Math.round(2600 * 3.2), 'presupuesto: tope con contextos grandes');
check(limiteParejo([10, 10], 100) === 10 && limiteParejo([100, 10, 300], 210) === 100, 'límite parejo: recorta primero lo más largo');
const partes = partir(['a'.repeat(30), 'b'.repeat(30), 'c'.repeat(90)], 64);
check(partes.every((x) => x.length <= 64) && partes.join('').replace(/\n/g, '').length === 150, 'partir: nada pasa del tope y no se pierde nada');
check(planApunte(huerto.mensajes, 10_000).partes.length === 1 && !planApunte(huerto.mensajes, 10_000).recortado, 'plan: un chat corto va en un pedido');
const largo: ChatPdf = { titulo: 'Largo', fecha: 0, mensajes: Array.from({ length: 40 }, (_, i) => ({ role: i % 2 ? ('assistant' as const) : ('user' as const), content: `Mensaje ${i} ${'x'.repeat(i % 2 ? 900 : 60)}` })) };
const plan = planApunte(largo.mensajes, 6000);
check(plan.partes.length > 1 && plan.partes.length <= 6 && plan.partes.every((x) => x.length <= 6000) && !plan.recortado, 'plan: uno largo va por partes');
const enorme = planApunte(largo.mensajes, 2000);
check(enorme.recortado && enorme.partes.length <= 7 && /\[…\]/.test(enorme.partes.join('')), 'plan: uno enorme recorta lo más largo de cada mensaje');
check(limpiarApunte('<think>pienso</think>\n```markdown\nAquí tienes el apunte:\n## En pocas palabras\n' + 'Texto útil. '.repeat(10) + '\n```') .startsWith('## En pocas palabras'), 'limpiar: sin razonamiento, sin envoltorio ni presentación');
check(limpiarApunte('ok') === '' && limpiarApunte(null) === '', 'limpiar: muy corto no sirve');

// --- El recorrido con un modelo de mentira ---
const bueno = `## En pocas palabras\nLa máscara /24 deja 254 direcciones.\n\n## Qué hacer ahora\n1. Practica con otra red.\n\n## Preguntas de repaso\n1. ¿Cuántas direcciones?\n\n\`\`\`detalles\nRespuestas\n1. 254.\n\`\`\``;
const pedidos: string[] = [];
const vistos: string[] = [];
const caps = await capitulosApunte([redes, huerto], {
  contexto: 8192,
  progreso: (t) => vistos.push(t),
  escribir: async (prompt) => {
    pedidos.push(prompt);
    if (prompt.includes('Huerto')) throw new Error('El modelo se quedó sin memoria');
    return bueno;
  },
});
check(caps.length === 2 && caps[0]!.forma === 'apunte' && /caja-resumen/.test(caps[0]!.html) && /caja-accion/.test(caps[0]!.html), 'apunte: el primer chat sale como apunte con recuadros');
check(caps[1]!.forma === 'tal-cual' && /no se pudo preparar el apunte/i.test(caps[1]!.nota ?? '') && /se quedó sin memoria/.test(caps[1]!.nota ?? '') && /class="pregunta"/.test(caps[1]!.html), 'apunte: si un chat falla, ese capítulo sale tal cual con nota');
check(vistos.includes('Preparando 1 de 2…') && vistos.includes('Preparando 2 de 2…'), 'apunte: progreso «Preparando N de M…»');
check(pedidos[0]!.includes('¿Qué es una máscara /24?') && pedidos[0]!.includes(REGLA_NO_INVENTAR), 'apunte: el pedido lleva la conversación y la regla');
const nulo = await capitulosApunte([redes], { contexto: 8192, escribir: async () => null });
check(nulo[0]!.forma === 'tal-cual' && /no devolvió un apunte/.test(nulo[0]!.nota ?? ''), 'apunte: sin respuesta del modelo, tal cual');
const porPartes: string[] = [];
const capLargo = await capitulosApunte([largo], { contexto: 4096, escribir: async (pr) => (porPartes.push(pr), pr.startsWith('Parte') ? '- nota de la parte' : bueno) });
check(porPartes.filter((x) => x.startsWith('Parte')).length > 1 && /Notas tomadas/.test(porPartes.at(-1)!) && capLargo[0]!.forma === 'apunte' && /partes/.test(capLargo[0]!.nota ?? ''), 'apunte: un chat largo se resume por partes y luego se junta');
const corte = new AbortController();
let cancelado = false;
try {
  await capitulosApunte([redes, huerto], { contexto: 8192, signal: corte.signal, escribir: async () => (corte.abort(), bueno) });
} catch (e) {
  cancelado = e instanceof Cancelado;
}
check(cancelado, 'apunte: cancelar detiene todo (no se arma el PDF)');

// --- Pantallas ---
const menu = readFileSync('src/components/menu.tsx', 'utf8');
check(/onLongPress=\{\(\) => \(sel \? toggle\(c\.id\) : setSel\(new Set\(\[c\.id\]\)\)\)\}/.test(menu) && /label="PDF"/.test(menu) && /Todas/.test(menu) && /<PdfChats/.test(menu), 'historial: pulsación larga para seleccionar, «Todas» y «PDF»');
const hoja = readFileSync('src/components/pdf-chats.tsx', 'utf8');
check(/📘 Apunte didáctico \(con IA\)/.test(hoja) && /📄 Tal cual/.test(hoja) && /Recomendada/.test(hoja) && /Nombre del archivo/.test(hoja) && /Elegir mensajes/.test(hoja), 'hoja «Crear PDF»: dos formas, nombre y elegir mensajes');
check(/useState<FormaPdf>\('apunte'\)/.test(hoja), 'hoja: el apunte viene marcado');
check(/Guardar en PDF/.test(readFileSync('src/app/chat.tsx', 'utf8')), 'chat: «Guardar en PDF» en el panel de la conversación');

done();
