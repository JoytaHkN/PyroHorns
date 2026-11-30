// P44, P47: voces del teléfono y de PyroHorns para leer las respuestas.
import { readFileSync } from 'node:fs';
import { APP_VOICES, BUNDLED_VOICE } from '@/data/voices';
import { appChoice, appVoiceKey, SYSTEM_VOICE, engineLabel, pitchLabel, rateLabel, spanishVoices, ttsLines } from '@/lib/voice/voices';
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
const aliases = spanishVoices(['es-ES', 'es', 'es-MX'].map((id) => ({ identifier: id, language: id })));
check(aliases.length === 3 && aliases.every((v) => v.label.includes('idioma es') && v.detail.includes('suele sonar igual')), 'avisa de las etiquetas de idioma');
check(appChoice(null, 'davefx')?.id === 'davefx', 'sin elegir, la voz incluida');
check(appChoice(appVoiceKey('sharvard', 1), 'davefx')?.speaker === 1 && appChoice('app:ald', 'davefx')?.speaker === 0, 'lee voz y hablante');
check(appChoice(SYSTEM_VOICE, 'davefx') === null && appChoice('es-ES', 'davefx') === null, 'las del teléfono no son propias');
check(APP_VOICES.some((v) => v.id === BUNDLED_VOICE) && APP_VOICES.every((v) => appChoice(appVoiceKey(v.id), BUNDLED_VOICE)?.id === v.id), 'cada voz se puede elegir');
const files = APP_VOICES.flatMap((v) => (v.source.kind === 'archive' ? [v.source] : [v.source.model, v.source.tokens]));
check(files.every((f) => f.url.startsWith('https://') && /^[0-9a-f]{64}$/.test(f.sha256) && f.bytes > 0), 'cada descarga lleva tamaño y huella');
const bundled = APP_VOICES.find((v) => v.id === BUNDLED_VOICE)!.source;
check(bundled.kind === 'archive' && readFileSync('scripts/fetch-voice-engine.sh', 'utf8').includes(bundled.sha256), 'la voz del APK es la del catálogo');
check(rateLabel(1.25) === 'Rápida' && pitchLabel(1) === 'Normal' && rateLabel(2) === '×2', 'etiquetas de velocidad y tono');
const report = { engine: 'com.x', engines: [{ name: 'com.x', label: 'Voz X' }], voices: [{ id: 'es', network: true, installed: false }] };
check(engineLabel(report) === 'Voz X' && ttsLines(report).length === 2 && ttsLines(report)[1]!.endsWith('es [red] [sin descargar]'), 'informe del motor');
check(ttsLines({ ...report, compared: 3, distinct: 1, stable: true })[2]!.includes('de 1 forma'), 'dice cuántas suenan distinto');
check(ttsLines({ ...report, compared: 3, distinct: 3, stable: false })[2]!.includes('no vale'), 'sin repetición no compara');
const broken = ttsLines({ ...report, compared: 0, failed: ['es'], distinct: 0, stable: false });
check(broken.length === 3 && broken[2] === 'voces que no crearon audio: es', 'anota la voz que falla');
done();
