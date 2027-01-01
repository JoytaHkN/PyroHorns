// P081: enviar con el micrófono grabando (o pasando a texto) no manda la imagen sola: se corta la grabación, se espera lo dictado y sale todo junto.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { check, done } from './helpers';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const composer = read('src/components/composer.tsx');
const taller = read('src/app/taller-chat.tsx');

check(/if \(!busy && !waitVoice && \(listening \|\| transcribing\)\) \{\s*setWaitVoice\(true\);\s*if \(listening\) onMic\(\);\s*return;/.test(composer), 'chat: enviar mientras graba corta la grabación y espera');
check(/!waitVoice \|\| listening \|\| transcribing \|\| dictated/.test(composer), 'chat: no envía hasta que termine y llegue el dictado');
check(/if \(!chat\?\.busy && !waitVoice && rec !== 'idle'\) \{\s*setWaitVoice\(true\);\s*if \(rec === 'listening'\) dictate\(\);\s*return;/.test(taller), 'Taller: enviar mientras graba corta la grabación y espera');
check(/!waitVoice \|\| rec !== 'idle'/.test(taller), 'Taller: no envía hasta que termine el dictado');
done();
