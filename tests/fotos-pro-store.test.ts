// El trabajo de «Fotos pro» fuera de la pantalla, con un Debian simulado: avance, final, «Detener» y un solo trabajo a la vez.
import { fotoJobId, fotosHalt, fotosStart, useFotosPro } from '@/store/fotos-pro';
import { appIn, appOut } from '@/lib/fotos-pro';
import { check, done } from './helpers';

type Ev = { id: string; line?: string; exit?: number; error?: string };
const listeners = new Set<(e: Ev) => void>();
const started: string[] = [];
const stopped: string[] = [];
let startGate: Promise<void> = Promise.resolve();
(globalThis as { __agentShim?: unknown }).__agentShim = {
  listen: (l: (e: Ev) => void) => {
    listeners.add(l);
    return { remove: () => listeners.delete(l) };
  },
  running: () => false,
  start: (id: string) => {
    started.push(id);
    return startGate;
  },
  stop: (id: string) => stopped.push(id),
  linux: () => ({ workspace: '/shim/debian/workspace' }),
};
const emit = (e: Ev) => [...listeners].forEach((l) => l(e));
const id = fotoJobId('ampliar');

async function main() {
  // Arranca, muestra el avance y al terminar deja el resultado de esa herramienta (no el de otra).
  check(await fotosStart('ampliar', { entrada: appIn('ampliar'), salida: appOut('ampliar') }), 'arranca');
  check(started.join() === id && useFotosPro.getState().running && useFotosPro.getState().tool === 'ampliar', 'en marcha');
  check((await fotosStart('mejorar', { entrada: appIn('mejorar'), salida: appOut('mejorar') })) === false && started.length === 1, 'con una en marcha no se lanza otra');
  emit({ id, line: '@@equipo cpu' });
  emit({ id, line: '@@progreso 1 2 ampliar 40' });
  emit({ id, line: '@@aviso grande.jpg mide 4000x3000 px' });
  emit({ id, line: '@@aviso grande.jpg mide 4000x3000 px' });
  const s = useFotosPro.getState();
  check(s.status === 'Foto 1 de 2 · ampliando 40 %' && s.equipo === 'procesador (sin GPU)' && s.notes.length === 1, 'avance, equipo y avisos sin repetir');
  emit({ id: fotoJobId('todo'), line: '@@progreso 1 1 ampliar 99' });
  check(useFotosPro.getState().status === 'Foto 1 de 2 · ampliando 40 %', 'lo de otra herramienta no se mezcla');
  emit({ id, exit: 0 });
  const end = useFotosPro.getState();
  check(!end.running && end.tool === 'ampliar' && end.status.startsWith('Terminó sin fotos nuevas') && !!end.results.ampliar && !end.results.mejorar, 'al terminar, resultado de su herramienta');
  check(listeners.size === 0, 'deja de escuchar al terminar');

  // Un error se ve con su detalle.
  await fotosStart('ampliar', { entrada: appIn('ampliar'), salida: appOut('ampliar') });
  emit({ id, line: 'cargando…' });
  emit({ id, exit: 1, error: 'Traceback\nRuntimeError: sin memoria' });
  check(useFotosPro.getState().error === 'Traceback\nRuntimeError: sin memoria\n(código 1)' && !useFotosPro.getState().running, 'error con detalle');

  // «Detener» mientras arranca: lo que llegue después ya no toca la pantalla y el proceso se para.
  let open!: () => void;
  startGate = new Promise<void>((r) => (open = r));
  const pending = fotosStart('ampliar', { entrada: appIn('ampliar'), salida: appOut('ampliar') });
  await new Promise((r) => setTimeout(r, 0));
  fotosHalt();
  check(!useFotosPro.getState().running && useFotosPro.getState().tool === null, '«Detener» limpia la tarjeta');
  open();
  check((await pending) === false && stopped.filter((x) => x === id).length >= 2, 'el proceso que arrancó tarde también se para');
  emit({ id, line: '@@progreso 1 1 ampliar 50' });
  emit({ id, exit: 1, error: 'tarde' });
  check(useFotosPro.getState().status === '' && useFotosPro.getState().error === '' && listeners.size === 0, 'eventos de un trabajo detenido se ignoran');
  startGate = Promise.resolve();

  // Tras «Detener» se puede empezar otra.
  check(await fotosStart('mejorar', { entrada: appIn('mejorar'), salida: appOut('mejorar'), pasos: ['luz'] }), 'tras detener, otra arranca');
  fotosHalt();
  done();
}

void main();
