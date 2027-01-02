// P082: mandar al Taller todos los hallazgos de los probadores en un solo mensaje, sin repetidos y sin los descartados.
import { BRIEF_PYROHORNS_TEXTO, ESPECIALISTAS, agruparHallazgos, claveHallazgo, hallazgosParaEnviar, mensajeVariosParaTaller, parecidos } from '@/lib/probadores';
import { check, done } from './helpers';

const h = (persona: string, titulo: string, gravedad: string, pantalla: string, capturas: string[] = []) => ({ persona, titulo, gravedad, pantalla, capturas });
const lista = [
  h('anna', 'La app se cierra al arrancar (SIGILL en el traductor ARM del emulador)', 'blocker', 'Arranque', ['/workspace/probadores/a1.png']),
  h('kenji', 'La app se cierra al arrancar sin ningún mensaje (SIGILL en el traductor ARM del emulador)', 'blocker', 'arranque', ['/workspace/probadores/k1.png', '/workspace/probadores/a1.png']),
  h('lucia', 'No se puede crear un proyecto: «Nuevo proyecto» queda detrás de la barra', 'blocker', 'Proyectos'),
  h('olga', 'Texto cortado en el borde derecho de la lista', 'minor', 'Inicio'),
];

check(parecidos('Texto cortado en el borde', 'El texto cortado en el borde derecho'), 'títulos con las mismas palabras son el mismo');
check(!parecidos('Texto cortado en el borde', 'Botón tapado por la barra'), 'títulos distintos no se juntan');
const g = agruparHallazgos(lista);
check(g.length === 3, 'los dos cierres al arrancar quedan en un solo hallazgo');
check(g[0]!.personas.join() === 'anna,kenji' && g[0]!.capturas.length === 2, 'se suman quiénes lo vieron y sus capturas, sin repetir');
check(hallazgosParaEnviar(lista, [], false).length === 3, 'Todos: 3 sin repetidos');
check(hallazgosParaEnviar(lista, [], true).length === 2, 'Bloquean: solo los que bloquean');
const sin = hallazgosParaEnviar(lista, [claveHallazgo(lista[0]!), claveHallazgo(lista[1]!)], true);
check(sin.length === 1 && sin[0]!.hallazgo.persona === 'lucia', 'los descartados no van');
const msg = mensajeVariosParaTaller(g);
check(msg.includes('estos 3 fallos') && msg.includes('1. «La app se cierra') && msg.includes('3. «Texto cortado'), 'el mensaje numera los hallazgos en orden');
check(msg.includes('/workspace/probadores/k1.png') && msg.includes('no del emulador'), 'lleva las capturas y pide separar lo del emulador');
// P083: cada especialista lleva sus comprobaciones y las instrucciones comunes separan lo del emulador.
check(ESPECIALISTAS.length === 14 && ESPECIALISTAS.every((e) => e.goal.includes('Also check:')), 'los 14 (13 y el implacable) tienen comprobaciones propias');
check(ESPECIALISTAS.find((e) => e.id === 'ph-sofia')!.goal.includes('WITHOUT stopping the recording'), 'Sofía prueba enviar con imagen y dictado');
check(BRIEF_PYROHORNS_TEXTO.includes('SIGILL') && BRIEF_PYROHORNS_TEXTO.includes('One problem, one finding'), 'las instrucciones separan el emulador y piden un título por problema');
done();
