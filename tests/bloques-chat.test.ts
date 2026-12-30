// Preguntas para contestar tocando y vista previa de un cambio (pedido del 2026-12-30, «como ChatGPT»). Datos inventados.
import { readFileSync } from 'node:fs';
import { alternar, eleccionInicial, leerPreguntas, leerVistaPrevia, preguntasComoTexto, rutaVistaPrevia, textoRespuestas } from '@/lib/bloques-chat';
import { instruccionFase } from '@/lib/metodo-proyecto';
import { systemPrompt } from '@/lib/system-prompt';
import { CLOUD_MODELS } from '@/data/models';
import { check, done } from './helpers';

const respuesta = [
  'Antes de seguir, dos dudas.',
  '',
  '```preguntas',
  '1. ¿Qué quieres priorizar?',
  '- Máxima calidad, aunque cueste más (recomendada)',
  '- El menor coste posible',
  '- Equilibrio',
  '2. ¿Qué proveedores quieres integrar? (varias)',
  '- OpenRouter (recomendada)',
  '- Ollama [recomendada]',
  '- Otros gratuitos',
  '3. Una pregunta sin opciones no cuenta',
  '```',
  '',
  'Con eso preparo el plan.',
].join('\n');

const r = leerPreguntas(respuesta)!;
check(r.preguntas.length === 2, 'lee las preguntas con opciones (la que no tiene, no)');
const [p1, p2] = r.preguntas;
check(p1!.texto === '¿Qué quieres priorizar?' && p1!.opciones.length === 3 && p1!.recomendada === 0 && !p1!.varias, 'pregunta de una respuesta con su recomendada');
check(p1!.opciones[0] === 'Máxima calidad, aunque cueste más', 'la marca «(recomendada)» no queda en el texto');
check(p2!.varias && p2!.texto === '¿Qué proveedores quieres integrar?' && p2!.recomendadas.join() === '0,1', 'pregunta de varias, con dos recomendadas');
check(!r.resto.includes('```') && r.resto.includes('Antes de seguir') && r.resto.includes('Con eso preparo'), 'el resto del texto queda sin el bloque');
check(leerPreguntas('Hola, ¿qué tal?') === null && leerPreguntas('```preguntas\n1. ¿Solo pregunta?\n```') === null, 'sin bloque o sin opciones: nada');

// La recomendada ya viene marcada; tocar cambia (una) o suma y quita (varias).
let e = eleccionInicial(r.preguntas);
check(JSON.stringify(e) === '[[0],[0,1]]', 'la recomendada ya marcada');
e = alternar(e, 0, 2, false);
e = alternar(e, 1, 0, true);
e = alternar(e, 1, 2, true);
check(JSON.stringify(e) === '[[2],[1,2]]', 'tocar cambia o suma y quita');
const enviado = textoRespuestas(r.preguntas, e, ['', 'LM Studio'])!;
check(enviado.startsWith('Mis respuestas:') && enviado.includes('1. ¿Qué quieres priorizar? → Equilibrio') && enviado.includes('→ Ollama, Otros gratuitos, LM Studio'), 'el mensaje con lo elegido y lo escrito');
check(textoRespuestas(r.preguntas, [[], [1]]) === null && textoRespuestas(r.preguntas, [[], [1]], ['Otra cosa', '']) !== null, 'falta contestar una: no se envía; con «Otra» sí');
check(preguntasComoTexto(r.preguntas).includes('⭐ recomendada') && preguntasComoTexto(r.preguntas).includes('(varias)'), 'como lista en las respuestas anteriores');

// Vista previa: solo .html dentro del proyecto.
const v = leerVistaPrevia('Mira la maqueta:\n```vista-previa\nspecs/004-notas/vista-previa.html\n```', '/workspace/notas')!;
check(v.archivo === 'specs/004-notas/vista-previa.html' && v.resto === 'Mira la maqueta:', 'lee la ruta de la maqueta');
check(rutaVistaPrevia('/workspace/notas/.pyrohorns/vista-previa/inicio.html', '/workspace/notas') === '.pyrohorns/vista-previa/inicio.html', 'ruta absoluta dentro del proyecto');
check(rutaVistaPrevia('../otro/x.html', '/workspace/notas') === null && rutaVistaPrevia('/etc/x.html', '/workspace/notas') === null && rutaVistaPrevia('/workspace/notas2/x.html', '/workspace/notas') === null, 'nada fuera del proyecto');
check(rutaVistaPrevia('a/b.js', '/p') === null && rutaVistaPrevia('a/./b.html', '/p') === null && rutaVistaPrevia('a\\b.html', '/p') === null, 'solo .html con nombre limpio');
check(rutaVistaPrevia('maqueta de diseño.html', '/p') === 'maqueta de diseño.html', 'nombres con tilde y espacios valen');
check(rutaVistaPrevia('/workspace/repos/notas/specs/vista-previa.html', '/storage/emulated/0/IA/notas') === 'specs/vista-previa.html', 'la ruta de Debian del mismo proyecto vale');

// A quién se le pide: el Método (Idea, Aclarar, Plan), el chat general en la nube y los agentes del Taller.
const idea = instruccionFase({ fase: 'idea', carpeta: 'specs/004-notas', paradas: 'esperar', compacto: false });
const ideaLocal = instruccionFase({ fase: 'idea', carpeta: 'specs/004-notas', paradas: 'esperar', compacto: true });
const aclarar = instruccionFase({ fase: 'aclarar', carpeta: 'specs/004-notas', paradas: 'esperar', compacto: false });
const plan = instruccionFase({ fase: 'plan', carpeta: 'specs/004-notas', paradas: 'esperar', compacto: false });
const planLocal = instruccionFase({ fase: 'plan', carpeta: 'specs/004-notas', paradas: 'esperar', compacto: true });
check(idea.includes('```preguntas```') && idea.includes('(recomendada)') && ideaLocal.includes('```preguntas```'), 'Idea pide las preguntas en el bloque');
check(aclarar.includes('```preguntas```'), 'Aclarar también');
check(plan.includes('specs/004-notas/vista-previa.html') && plan.includes('```vista-previa```') && planLocal.includes('vista-previa.html'), 'el Plan pide la maqueta');
check(!instruccionFase({ fase: 'idea', carpeta: 'x', paradas: 'seguido', compacto: false }).includes('```preguntas'), 'con «Seguido» no pregunta');
const nube = CLOUD_MODELS[0]!.id;
check(systemPrompt(nube).includes('```preguntas```'), 'el chat general en la nube sabe preguntar con el bloque');

// Las tarjetas se dibujan en el Taller y en el chat general, y el envío no empieza un método.
const taller = readFileSync('src/app/taller-chat.tsx', 'utf8');
check(taller.includes('<PreguntasCard preguntas={q.preguntas} onEnviar={onAnswer} enEspera={waiting} />') && taller.includes('<VistaPreviaCard proyecto={path} archivo={v.archivo} />'), 'tarjetas en el Taller');
check(taller.includes("send(key, message, share, 'seguir', true)") && taller.includes('index > lastUser && !chat?.busy ? answerQuestions : undefined'), 'solo la última respuesta se contesta, sin empezar un método');
const msg = readFileSync('src/components/message.tsx', 'utf8');
check(msg.includes('<PreguntasCard preguntas={questions.preguntas}') && msg.includes("isLast && m.status === 'done'"), 'tarjeta en el chat general');
const franja = readFileSync('src/components/metodo-proyecto.tsx', 'utf8');
check(franja.includes('👁 Vista previa') && franja.includes("pathname: '/vista-previa'"), 'la franja del Método abre la maqueta');
const pantalla = readFileSync('src/app/vista-previa.tsx', 'utf8');
check(pantalla.includes('rutaVistaPrevia(file, path)') && pantalla.includes('allowFileAccess={false}'), 'la pantalla solo abre .html del proyecto, sin acceso a archivos');
// Revisión del 2026-12-30: opciones numeradas, explicación entre pregunta y opciones, y «Otra…» en las de una respuesta.
const numeradas = leerPreguntas(['```preguntas', '¿Qué base de datos usamos?', 'Lo pregunto porque cambia la copia.', '1. SQLite (recomendada)', '2. Postgres', '¿Tema oscuro?', '- Sí', '- No', '```'].join('\n'));
check(numeradas?.preguntas.length === 2, 'opciones numeradas debajo de una pregunta cuentan como opciones');
check(numeradas?.preguntas[0]?.texto.startsWith('¿Qué base de datos usamos?') === true && numeradas?.preguntas[0]?.texto.includes('cambia la copia') === true, 'la explicación se suma a la pregunta y el «¿» se conserva');
check(numeradas?.preguntas[0]?.recomendada === 0 && numeradas?.preguntas[0]?.opciones[1] === 'Postgres', 'la recomendada numerada se marca');
const una = numeradas!.preguntas;
check(textoRespuestas(una, [[0], [1]], ['MongoDB', ''])?.includes('→ MongoDB\n') === true, 'en una de una sola respuesta, «Otra…» reemplaza a la marcada');
check(!textoRespuestas(una, [[0], [1]], ['MongoDB', ''])?.includes('SQLite'), 'y no se envían las dos');

// La lista de espera no sale mientras haya preguntas sin contestar (Taller y chat general).
check(taller.includes('if (asking && !busy)') || taller.includes('asking && !busy'), 'el Taller espera las respuestas antes de la cola');
const chatGeneral = readFileSync('src/app/chat.tsx', 'utf8');
check(chatGeneral.includes('asking && !busy'), 'el chat general también');

done();
