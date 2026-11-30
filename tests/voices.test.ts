// P44: voces del teléfono para leer las respuestas.
import { pitchLabel, rateLabel, spanishVoices } from '@/lib/voice/voices';
import { check, done } from './helpers';

const list = spanishVoices([
  { identifier: 'en-us-x-aaa-local', language: 'en-US' },
  { identifier: 'es-us-x-bbb-local', language: 'es-US' },
  { identifier: 'es-es-x-ddd-local', language: 'es-ES', quality: 'Enhanced' },
  { identifier: 'es-es-x-ccc-network', language: 'es-ES' },
  { identifier: 'es-es-x-ccc-local', language: 'es-ES' },
  { identifier: 'est-local', language: 'est' },
]);
check(list.map((v) => v.id).join() === 'es-es-x-ccc-local,es-es-x-ddd-local,es-us-x-bbb-local', 'solo español sin red, España primero');
check(list.map((v) => v.label).join('|') === 'Español (España) · voz 1|Español (España) · voz 2|Español (Estados Unidos) · voz 1', 'nombres numerados por país');
check(list[1]!.detail === 'es-es-x-ddd-local · calidad alta', 'marca la calidad alta');
check(spanishVoices([{ identifier: 'x', language: 'es' }])[0]?.label === 'Español · voz 1', 'sin país');
check(rateLabel(1.25) === 'Rápida' && pitchLabel(1) === 'Normal' && rateLabel(2) === '×2', 'etiquetas de velocidad y tono');
done();
