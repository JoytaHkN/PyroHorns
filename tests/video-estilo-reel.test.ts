import { COURSES } from '@/data/aprender';
import { diagramaDe, guionDeVideo } from '@/lib/aprender/video';
import { ESTILO_INICIAL, cssEstilo, estiloValido } from '@/lib/video/estilo';
import { guionDeDiapositivas, guionDeTarjetas } from '@/lib/video/guiones';
import { paginaVideo } from '@/lib/video/pagina';
import { revisarGuion } from '@/lib/video/revision';
import { check, done } from './helpers';

const leccion = COURSES.find((c) => c.id === 'so')!.lessons.find((l) => l.id === 'interbloqueo')!;
const g = guionDeVideo(leccion, 'SO');
const ult = g.escenas[g.escenas.length - 1]!;
check(ult.kind === 'cierre' && (ult.puntos?.length ?? 0) > 0 && !/Pruébalo|Comenta/i.test(ult.narracion), 'la lección cierra con resumen, sin invitación');
check(g.fuente === 'Aprender informática', 'la lección dice su fuente');
const tar = guionDeTarjetas([{ q: 'a?', a: 'b' }], 'Mazo');
check(tar.escenas.at(-1)!.kind === 'cierre' && !/modo estudio/i.test(tar.escenas.at(-1)!.narracion), 'el repaso cierra con resumen');
const dia = guionDeDiapositivas([{ title: 'Uno', points: ['x'] }, { title: 'Dos', points: ['y'] }] as never, 'Cuaderno');
check(dia.escenas.at(-1)!.kind === 'cierre', 'el cuaderno cierra con resumen');

// Ficha de estilo
check(estiloValido({ acento: 'rojo; x', fuente: 'zzz' }).acento === ESTILO_INICIAL.acento && estiloValido(null).fuente === 'moderna', 'estilo inválido vuelve al inicial');
const html = paginaVideo({ guion: g, diagrama: diagramaDe(leccion), modo: 'app', titulo: 'x', estilo: { ...ESTILO_INICIAL, acento: '#3B82F6', fuente: 'editorial' } });
check(html.includes('--ac:#3B82F6') && html.includes('Georgia') && cssEstilo(ESTILO_INICIAL).includes('--ac:#FF8A3D'), 'la ficha llega a la página');
check(html.includes('class="tarj"') && html.includes('rebote') && html.includes('En resumen'), 'tarjeta de arriba, rebote y cierre de resumen');
check(!html.includes('Pruébalo tú') && !/invitacion/.test(html), 'la página ya no invita');

// Revisión
check(revisarGuion(g).length === 0 || revisarGuion(g).every((a) => a.texto.length > 0), 'la revisión corre sobre una lección real');
const malo = { escenas: [{ kind: 'paso' as const, n: 3, de: 2, titular: 'x'.repeat(60), texto: 'En el mundo actual ' + 'y'.repeat(300), paso: 0, narracion: 'En el mundo actual', dur: 40 }], total: 200 };
const av = revisarGuion(malo).map((a) => a.texto).join('|');
check(/gancho/.test(av) && /resumen/.test(av) && /contador/.test(av) && /relleno/.test(av) && /titular/.test(av) && /Dura 200/.test(av), 'la revisión detecta gancho, resumen, contador, relleno, titular y duración');
done();
