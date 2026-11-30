// P44: voces del teléfono para leer las respuestas.
import { engineLabel, pitchLabel, rateLabel, spanishVoices, ttsLines } from '@/lib/voice/voices';
import { check, done } from './helpers';

const list = spanishVoices([
  { identifier: 'en-us-x-aaa-local', language: 'en-US' },
  { identifier: 'es-us-x-bbb-local', language: 'es-US' },
  { identifier: 'es-es-x-ddd-local', language: 'es-ES', quality: 'Enhanced' },
  { identifier: 'es-es-x-ccc-network', language: 'es-ES' },
  { identifier: 'es-es-x-ccc-local', language: 'es-ES' },
  { identifier: 'est-local', language: 'est' },
]);
check(list.map((v) => v.id).join() === 'es-es-x-ccc-local,es-es-x-ddd-local,es-us-x-bbb-local,es-es-x-ccc-network', 'solo español; sin red primero y España primero');
check(
  list.map((v) => v.label).join('|') === 'Español (España) · voz 1|Español (España) · voz 2|Español (Estados Unidos) · voz 1|Español (España) · voz 3',
  'nombres numerados por país',
);
check(list[3]!.detail === 'es-es-x-ccc-network · usa internet' && !list[0]!.detail.includes('internet'), 'marca las de red');
check(list[1]!.detail === 'es-es-x-ddd-local · calidad alta', 'marca la calidad alta');
check(spanishVoices([{ identifier: 'x', language: 'es' }])[0]?.label === 'Español · voz 1', 'sin país');
check(rateLabel(1.25) === 'Rápida' && pitchLabel(1) === 'Normal' && rateLabel(2) === '×2', 'etiquetas de velocidad y tono');
const report = { engine: 'com.x', engines: [{ name: 'com.x', label: 'Voz X' }], voices: [{ id: 'es', network: true, installed: false }] };
check(engineLabel(report) === 'Voz X' && ttsLines(report).length === 2 && ttsLines(report)[1]!.endsWith('es [red] [sin descargar]'), 'informe del motor');
check(ttsLines({ ...report, compared: 3, distinct: 1, stable: true })[2]!.includes('de 1 forma'), 'dice cuántas suenan distinto');
check(ttsLines({ ...report, compared: 3, distinct: 3, stable: false })[2]!.includes('no vale'), 'sin repetición no compara');
const broken = ttsLines({ ...report, compared: 0, failed: ['es'], distinct: 0, stable: false });
check(broken.length === 3 && broken[2] === 'voces que no crearon audio: es', 'anota la voz que falla');
done();
