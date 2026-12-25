import { keepWorking, setDoneHandler, setWorkService } from '@/lib/background';
import { check, done } from './helpers';

(async () => {
  let running = 0;
  let notices = 0;
  setWorkService({ start: () => { running = 1; }, stop: () => { running = 0; } });
  setDoneHandler(() => { notices++; });
  const release = keepWorking('corta', '', { notify: true, maxMs: 30 });
  check(running === 1, 'la tarea mantiene el servicio');
  await new Promise((r) => setTimeout(r, 80));
  check(running === 0, 'el tope la suelta sola');
  check(notices === 0, 'el tope no avisa «terminó»');
  release();
  check(running === 0, 'cerrarla después no hace nada');
  const ok = keepWorking('normal', '', { notify: false, maxMs: 1000 });
  ok();
  check(running === 0, 'cerrar a tiempo suelta el servicio');
  done();
})();
