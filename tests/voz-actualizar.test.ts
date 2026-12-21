import { readFileSync } from 'node:fs';
import { voiceAccessPrompt } from '@/lib/voice-access-prompt';
import { check, done } from './helpers';

check(voiceAccessPrompt('installed', 700, '') === null && voiceAccessPrompt('unavailable', 0, '') === null, 'al día o sin mini-app: no pregunta');
check(voiceAccessPrompt('missing', 700, '')?.kind === 'install' && voiceAccessPrompt('missing', 700, 'missing') === null, 'instalar: una sola vez');
const first = voiceAccessPrompt('outdated', 700, '');
check(first?.kind === 'update' && first.key === 'outdated:700', 'desactualizada: ofrece actualizar');
check(voiceAccessPrompt('outdated', 700, 'outdated:700') === null, 'si dijo «ahora no», no insiste con la misma versión');
check(voiceAccessPrompt('outdated', 701, 'outdated:700')?.kind === 'update', 'con una versión más nueva vuelve a ofrecer');
check(voiceAccessPrompt('outdated', 701, 'missing')?.kind === 'update', 'tras «falta» también ofrece la actualización');

const gradle = readFileSync('companion/voz/app/build.gradle', 'utf8');
const code = Number(/versionCode\s+(\d+)/.exec(gradle)?.[1] ?? NaN);
check(Number.isInteger(code) && code >= 700 && !/PYROHORNS_BUILD_NUMBER/.test(gradle), 'la versión de la mini-app es fija (no crece con cada commit) y supera a las instaladas');
done();
