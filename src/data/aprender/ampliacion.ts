/**
 * P095: lo que se tomó de estudiar tres sitios interactivos (SimuVeda, OS Visualized y Protocol Explorer; ver
 * `docs/investigacion/sitios-interactivos-2027-01-01.md`). Ninguno se puede integrar (sin licencia utilizable), así que de ellos se
 * tomó solo el método y el temario, y todo lo demás está escrito aquí:
 * - el método: «predice, prueba, explica», «En pocas palabras» (qué / por qué / a cambio de…) y «Prueba esto»;
 * - el temario: doce lecciones nuevas, intercaladas donde corresponden.
 */
import type { Course, VLesson } from '@/lib/aprender/tipos';
import { DISENO_NUEVAS } from './ampliacion-diseno';
import { REDES_NUEVAS } from './ampliacion-redes';
import { SO_NUEVAS } from './ampliacion-so';

type Metodo = Pick<VLesson, 'predice' | 'prueba' | 'breve'>;

/** El método aplicado a las lecciones que ya tenían simulador. Clave: `curso/lección`. */
const MEJORAS: Record<string, Metodo> = {
  'so/planificacion': {
    predice: { q: 'Con los mismos procesos, ¿qué orden de atención da la menor espera promedio?', options: ['Por llegada (FCFS)', 'El más corto primero', 'Turnos (RR)', 'Todos dan lo mismo'], answer: 1, why: 'El más corto primero minimiza la espera promedio (si se conocen las duraciones), a costa de hacer esperar mucho a los procesos largos.' },
    prueba: ['Compara la espera promedio de «Por llegada» y «Más corto primero».', 'Con «Turnos», prueba quantum 1 y quantum 5: ¿qué cambia en el orden?', 'Pon un proceso de 9 ms primero y mira cómo esperan los cortos.'],
    breve: { que: 'El planificador decide qué proceso usa la CPU y por cuánto tiempo.', porque: 'De esa elección depende que el teléfono responda al toque y que ningún proceso se quede sin turno.', compromiso: 'Favorecer a los cortos baja la espera promedio pero puede dejar sin CPU a los largos; turnos cortos reparten mejor pero cambian de proceso más seguido.' },
  },
  'so/hilos': {
    predice: { q: 'Dos hilos suman 1 mil veces cada uno al mismo contador, sin candado. ¿Qué valor final esperas?', options: ['Exactamente 2000', 'Menos de 2000 y distinto cada vez', 'Más de 2000', 'Siempre 0'], answer: 1, why: 'Los hilos se pisan al leer y escribir el contador: se pierden sumas, y cuántas depende del momento en que cambia el planificador.' },
    prueba: ['Pulsa «Sin candado» varias veces: ¿se repite el resultado?', 'Pulsa «Con candado»: ¿cuánto da siempre?'],
    breve: { que: 'Los hilos de un mismo programa comparten memoria y pueden pisarse si tocan el mismo dato a la vez.', porque: 'Una condición de carrera da resultados distintos en cada ejecución y es de los fallos más difíciles de encontrar.', compromiso: 'El candado lo arregla, pero hace esperar a los hilos y, mal usado, causa interbloqueos.' },
  },
  'so/memoria': {
    predice: { q: 'La página 2 está «en disco». ¿Qué ocurre si el programa accede a la dirección 9000?', options: ['Error y cierre inmediato', 'Un fallo de página: el kernel trae la página del disco y el programa sigue', 'Se lee basura', 'Se ignora el acceso'], answer: 1, why: '9000 cae en la página 2 (8192 a 12287). No es un error: el kernel la trae del disco, a costa de una pausa.' },
    prueba: ['Mueve la dirección: ¿cada cuántos bytes cambia de página?', 'Busca una dirección que caiga en la página 2 (entre 8192 y 12287).', 'Pon una dirección mayor de 16383: ¿qué pasa?'],
    breve: { que: 'Cada proceso cree tener toda la memoria; una tabla de páginas traduce sus direcciones virtuales a marcos reales.', porque: 'Aísla a los programas entre sí y deja usar más memoria de la que hay, llevando lo poco usado al disco.', compromiso: 'Cada traducción cuesta (por eso hay una caché, el TLB) y un fallo de página obliga a esperar al disco.' },
  },
  'diseno/cache': {
    predice: { q: 'Pasas de 90 % a 99 % de aciertos en la caché. ¿Cuánto baja la carga de la base de datos?', options: ['Un 9 %', 'Se divide por 10: de 10 a 1 de cada 100', 'Nada', 'Se duplica'], answer: 1, why: 'Con 90 % llegan 10 consultas de cada 100 a la base; con 99 %, solo 1. Diez veces menos.' },
    prueba: ['Sube los aciertos de 50 % a 90 % con la base en 50 ms y mira el promedio.', 'Con 99 % de aciertos, ¿cuántas consultas llegan a la base de cada 100?', 'Sube la consulta a la base a 300 ms: ¿importa más el porcentaje de aciertos?'],
    breve: { que: 'Una caché guarda a mano las respuestas más pedidas para no repetir el trabajo lento.', porque: 'Baja la latencia que ve el usuario y la carga (y el costo) de la base de datos.', compromiso: 'Hay que decidir qué guardar y por cuánto tiempo: un dato viejo puede mostrarse desactualizado.' },
  },
  'diseno/limites': {
    predice: { q: 'Un cubo tiene 5 fichas y rellena 1 por segundo. Llegan 10 peticiones de golpe. ¿Cuántas pasan?', options: ['Las 10', 'Unas 5, y el resto recibe 429', 'Ninguna', 'Solo 1'], answer: 1, why: 'Cada petición gasta una ficha: pasan las 5 que hay y las demás reciben 429 (demasiadas peticiones) hasta que se rellenen.' },
    prueba: ['Pulsa «Ráfaga de 10» con capacidad 5 y cuenta las rechazadas.', 'Sube la capacidad a 10 y repite la ráfaga.', 'Pulsa «1 petición» despacio: ¿alguna vez te rechaza?'],
    breve: { que: 'Un limitador de uso deja pasar cierto número de peticiones y rechaza el resto con un 429.', porque: 'Protege a la API de abusos y de picos que la tumbarían, y reparte el servicio de forma justa.', compromiso: 'Un límite muy estricto castiga a los usuarios legítimos en una ráfaga; uno muy flojo no protege.' },
  },
  'arquitectura/percentiles': {
    predice: { q: 'Diez peticiones: nueve de unos 11 ms y una de 300 ms. El promedio sale en unos 40 ms. ¿Por qué?', options: ['Porque la lenta pesa mucho en la suma', 'Porque la base de datos miente', 'Porque hay un error de cálculo', 'Porque los promedios siempre suben'], answer: 0, why: 'Una sola petición lenta arrastra el promedio hacia arriba: describe mal lo que vive la mayoría. Por eso se miran los percentiles.' },
    prueba: ['Pulsa «+1 lenta (800 ms)» y mira qué número se mueve más: el promedio o el p99.', 'Pulsa «+20 rápidas» varias veces: ¿baja el promedio? ¿Y el p99?'],
    breve: { que: 'El percentil 99 es el tiempo que el 99 % de las peticiones no supera; muestra la cola lenta que el promedio esconde.', porque: 'Una petición lenta de cada cien, en una página con muchas llamadas, la siente casi todo el mundo.', compromiso: 'Los percentiles altos son caros de medir bien y más inestables que el promedio.' },
  },
};

/** Inserta cada lección nueva justo después de la indicada, en el orden dado. */
function intercalar(base: VLesson[], nuevas: { despuesDe: string; leccion: VLesson }[]): VLesson[] {
  const out = [...base];
  for (const n of nuevas) {
    const i = out.findIndex((l) => l.id === n.despuesDe);
    out.splice(i < 0 ? out.length : i + 1, 0, n.leccion);
  }
  return out;
}

const NUEVAS: Record<string, { despuesDe: string; leccion: VLesson }[]> = { so: SO_NUEVAS, redes: REDES_NUEVAS, diseno: DISENO_NUEVAS };

/** El curso con sus lecciones nuevas y el método aplicado. */
export function ampliar(curso: Course): Course {
  const lessons = intercalar(curso.lessons, NUEVAS[curso.id] ?? []).map((l) => {
    const mejora = MEJORAS[`${curso.id}/${l.id}`];
    return mejora ? { ...l, ...mejora } : l;
  });
  return { ...curso, lessons };
}
