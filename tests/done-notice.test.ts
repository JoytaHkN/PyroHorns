import { buildNotice, cleanLabel, duration, summarize, TEXT_MAX } from '@/lib/done-notice';
import { keepWorking, setDoneHandler, keepWaiting } from '@/lib/background';
import { check, done } from './helpers';

check(summarize('## Título\n\n**Hola** `código` y [enlace](http://x.y)\n```js\nconsole.log(1)\n```\nFin') === 'Título Hola código y enlace Fin', 'quita el Markdown y deja una línea');
check(summarize('a'.repeat(500)).length === TEXT_MAX && summarize('a'.repeat(500)).endsWith('…'), 'recorta el resumen');
check(cleanLabel('Descargando un modelo…') === 'Descargando un modelo' && cleanLabel('Listo...') === 'Listo', 'quita los puntos suspensivos');
check(duration(4000) === '4 s' && duration(130_000) === '2 min 10 s' && duration(3_660_000) === '1 h 1 min', 'duraciones legibles');
const a = buildNotice('Instalando Linux…', 65_000);
check(a.title === 'Terminó: Instalando Linux' && a.text.includes('1 min 5 s'), 'sin datos: rótulo y duración');
const b = buildNotice('x', 1000, { title: 'Claude Code · app', text: 'Arreglé **el** login' });
check(b.title === 'Claude Code · app' && b.text === 'Arreglé el login', 'con título y resumen propios');
const c = buildNotice('Instalando…', 1000, { failed: true });
check(c.title.startsWith('Falló:') && c.text.startsWith('No se pudo'), 'una falla se dice');

// El gancho: avisa al terminar una tarea, con lo que cuenta; no avisa si se pide callar ni al solo esperar.
const seen: { label: string; title?: string }[] = [];
setDoneHandler((e) => seen.push({ label: e.label, ...(e.info?.title ? { title: e.info.title } : {}) }));
keepWorking('Tarea A')({ title: 'Hecha A' });
keepWorking('Tarea B')();
keepWorking('Tarea C', '', { notify: false })();
keepWorking('Tarea D')({ skip: true });
keepWaiting('Esperando')();
const twice = keepWorking('Tarea E');
twice();
twice();
check(seen.length === 3 && seen[0]!.title === 'Hecha A' && seen[1]!.label === 'Tarea B' && seen[2]!.label === 'Tarea E', 'avisa solo lo que corresponde y una vez');
setDoneHandler(null);
done();
