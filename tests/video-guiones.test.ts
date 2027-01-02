// P096: los guiones de video de Cuadernos (diapositivas) y de repaso (tarjetas), y la página común que los dibuja.
import { DECKS } from '@/data/ciber';
import { MAX_DIAPOSITIVAS, MAX_TARJETAS, PENSAR, guionDeDiapositivas, guionDeTarjetas } from '@/lib/video/guiones';
import { conDuraciones, escalarDuraciones, inicios, MIN_ESCENA } from '@/lib/video/guion';
import { paginaVideo } from '@/lib/video/pagina';
import { guionDeVideo, diagramaDe } from '@/lib/aprender/video';
import { COURSES } from '@/data/aprender';
import { check, done } from './helpers';

const slides = [
  { title: 'Qué es un switch', points: ['Une equipos de una red local', 'Mira la MAC de destino'], notes: '' },
  { title: 'Cómo decide', points: ['Aprende las MAC de cada puerto'], notes: 'El switch aprende en qué puerto vive cada dirección MAC y solo manda la trama por ese puerto.' },
];
const g = guionDeDiapositivas(slides, 'Redes', [null, 'file:///tmp/ilustracion.png']);
check(g.escenas[0]?.kind === 'gancho' && g.escenas.at(-1)?.kind === 'cierre' && g.escenas.filter((e) => e.kind === 'diapositiva').length === 2, 'la presentación empieza con gancho, sigue con sus diapositivas y cierra');
const d2 = g.escenas.filter((e) => e.kind === 'diapositiva');
check(d2[0]?.kind === 'diapositiva' && d2[0].n === 1 && d2[0].de === 2 && d2[1]?.kind === 'diapositiva' && d2[1].imagen === 'file:///tmp/ilustracion.png' && d2[0].imagen === undefined, 'el contador y la ilustración van con su diapositiva');
check(guionDeDiapositivas(Array.from({ length: 30 }, (_, i) => ({ title: `T${i}`, points: ['x'], notes: '' })), 'Mucho').escenas.filter((e) => e.kind === 'diapositiva').length === MAX_DIAPOSITIVAS, 'una presentación larguísima se recorta');

const mazo = Object.values(DECKS)[0]!;
const t = guionDeTarjetas(mazo, 'Conmutación');
const tarjetas = t.escenas.filter((e) => e.kind === 'tarjeta');
check(tarjetas.length === Math.min(MAX_TARJETAS, mazo.length), 'una escena por tarjeta del mazo');
check(tarjetas.every((e) => e.kind === 'tarjeta' && e.revela >= PENSAR && e.despues.en === e.revela && e.dur > e.revela && e.despues.texto.startsWith('Respuesta')), 'la respuesta llega después de la pausa para pensar y dura lo que se lee');
check(t.escenas[0]?.kind === 'gancho' && t.escenas.at(-1)?.kind === 'cierre' && t.total > 30, 'el repaso tiene gancho, cierre y un largo razonable');
const tiempos = inicios(t);
check(tiempos.every((x, i) => i === 0 || x > (tiempos[i - 1] ?? 0)), 'las escenas avanzan en el tiempo');

// Las duraciones reales del audio reemplazan a las estimadas (pero nunca quedan por debajo del mínimo).
const real = conDuraciones(t, t.escenas.map((_, i) => (i === 1 ? 1 : 20)));
check(real.escenas[1]?.dur === MIN_ESCENA && real.escenas[2]?.dur === 20 && real.total > t.total, 'con la voz grabada, cada escena dura lo que su audio');

// Con la voz más lenta (0,5×) cada escena dura el doble; a 1× queda igual; el mínimo se respeta.
const lenta = escalarDuraciones(t, 2);
check(lenta.escenas.every((e, i) => e.dur >= Math.min(MIN_ESCENA, (t.escenas[i]?.dur ?? 0) * 2)) && lenta.total > t.total * 1.8 && escalarDuraciones(t, 1) === t, 'la voz lenta alarga las escenas');

// La página: una sola, sin internet, con las escenas nuevas y los avisos a la app.
const leccion = COURSES.find((c) => c.id === 'so')!.lessons.find((l) => l.id === 'interbloqueo')!;
const html = paginaVideo({ guion: guionDeVideo(leccion, 'SO'), diagrama: diagramaDe(leccion), modo: 'app', titulo: 'Interbloqueo' });
check(!/(src|href)=["']https?:/i.test(html) && !/@import|url\(https?:/i.test(html), 'la página no pide nada a internet');
check(html.includes('ReactNativeWebView') && html.includes("MODO = \"app\""), 'en la app avisa de cada escena para leerla en voz alta');
const grab = paginaVideo({ guion: t, diagrama: null, modo: 'grabar', titulo: 'Repaso' });
check(grab.includes('window.cuadro') && grab.includes('window.ajustarDurs') && grab.includes('"tarjeta"'), 'para grabar expone cuadro(t) y ajustarDurs, y trae las tarjetas');
check(!html.includes('__GUION__') && !html.includes('__LECCION__') && !grab.includes('__MODO__'), 'no quedan marcas sin reemplazar');
check(paginaVideo({ guion: { escenas: [{ kind: 'gancho', pregunta: '</script><b>', titulo: 'x', narracion: 'x', dur: 4 }], total: 4 }, modo: 'vista', titulo: '</title>' }).split('</script>').length === 2, 'un texto con </script> no rompe la página');
done();
