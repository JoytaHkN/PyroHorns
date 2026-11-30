// P44, P47: voces del teléfono y de PyroHorns para leer las respuestas.
import { readFileSync } from 'node:fs';
import { speechChunks } from '@/lib/voice/text';
import { DICTATION_MODELS, dictationStamp } from '@/data/dictation';
import { APP_VOICES, BUNDLED_VOICE, appVoiceById, speakerOf, voiceStamp } from '@/data/voices';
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
check(appChoice(null, 'davefx')?.id === 'davefx' && appChoice(null, 'davefx')?.speaker === -1, 'sin elegir, la voz incluida');
check(appChoice(appVoiceKey('sharvard', 1), 'davefx')?.speaker === 1 && appChoice('app:ald', 'davefx')?.speaker === -1, 'lee voz y hablante');
check(appChoice(SYSTEM_VOICE, 'davefx') === null && appChoice('es-ES', 'davefx') === null, 'las del teléfono no son propias');
check(APP_VOICES.map((v) => v.id).join() === 'davefx,sharvard,daniela', 'las tres voces elegidas el 2026-11-30');
check(APP_VOICES.some((v) => v.id === BUNDLED_VOICE) && APP_VOICES.every((v) => v.speakers.length > 0), 'cada voz ofrece algún hablante');
const sharvard = appVoiceById('sharvard')!;
check(speakerOf(sharvard, 0).label === 'mujer' && speakerOf(sharvard, -1).sid === 1, 'sharvard: solo la mujer, aunque se guardara el hombre');
check(APP_VOICES.every((v) => v.source.url.startsWith('https://') && !v.source.url.includes('fp16') && /^[0-9a-f]{64}$/.test(v.source.sha256)), 'paquetes normales, con huella');
check(new Set(APP_VOICES.map(voiceStamp)).size === APP_VOICES.length, 'cada paquete tiene su marca');
const bundled = appVoiceById(BUNDLED_VOICE)!.source;
check(readFileSync('scripts/fetch-voice-engine.sh', 'utf8').includes(bundled.sha256), 'la voz del APK es la del catálogo');
const report = { engine: 'com.x', engines: [{ name: 'com.x', label: 'Voz X' }], voices: [{ id: 'es', network: true, installed: false }] };
check(engineLabel(report) === 'Voz X' && ttsLines(report).length === 2 && ttsLines(report)[1]!.endsWith('es [red] [sin descargar]'), 'informe del motor');
check(ttsLines({ ...report, compared: 3, distinct: 1, stable: true })[2]!.includes('de 1 forma'), 'dice cuántas suenan distinto');
check(ttsLines({ ...report, compared: 3, distinct: 3, stable: false })[2]!.includes('no vale'), 'sin repetición no compara');
const broken = ttsLines({ ...report, compared: 0, failed: ['es'], distinct: 0, stable: false });
check(broken.length === 3 && broken[2] === 'voces que no crearon audio: es', 'anota la voz que falla');
// P48: modelos de dictado opcionales.
check(DICTATION_MODELS.map((m) => m.id).join() === 'canary,parakeet,moonshine', 'Canary, Parakeet y Moonshine (decidido el 2026-11-30)');
check(DICTATION_MODELS.every((m) => m.kind === m.id && m.source.url.startsWith('https://github.com/k2-fsa/') && /^[0-9a-f]{64}$/.test(m.source.sha256)), 'cada modelo con origen y huella');
check(DICTATION_MODELS.every((m) => Math.abs(m.megabytes - m.source.bytes / 1e6) < 1), 'el tamaño que se muestra es el real');
check(new Set(DICTATION_MODELS.map(dictationStamp)).size === DICTATION_MODELS.length, 'cada paquete tiene su marca');
// Trozos de lectura: una frase larga se parte por comas sin dejar trocitos.
const larga = 'Mañana a las diez tienes cita con el dentista, y por la tarde una reunión con el equipo de trabajo.';
check(speechChunks(larga).length === 2 && speechChunks(larga).join(' ') === larga, 'frase larga en dos trozos, sin perder texto');
check(speechChunks('Hola, soy PyroHorns.').length === 1, 'frase corta, un trozo');
check(speechChunks('Sí, claro, lo apunto ahora mismo para que no se te olvide, de verdad, sin falta alguna.').every((c) => c.length >= 25), 'sin trocitos de menos de 25 letras');
done();
