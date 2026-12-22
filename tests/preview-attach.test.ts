import { attachName, hostPath, splitPicked, withAttachments } from '@/lib/attachments';
import { localUrlFromLine, shortTitle } from '@/lib/local-preview';
import { previewUrl } from '@/lib/preview';
import { check, done } from './helpers';

check(previewUrl('5173') === 'http://127.0.0.1:5173/' && previewUrl('localhost:3000/app') === 'http://localhost:3000/app' && previewUrl('http://127.0.0.1:8080') === 'http://127.0.0.1:8080/', 'direcciones de este teléfono');
check(previewUrl('https://ejemplo.com') === null && previewUrl('http://127.0.0.1.evil.com') === null && previewUrl('99999') === null && previewUrl('') === null, 'solo este teléfono');
check(hostPath('/workspace/repos/a', '/data/x/linux/workspace') === '/data/x/linux/workspace/repos/a' && hostPath('/sdcard/IA/p', '/w') === '/sdcard/IA/p', 'ruta del proyecto en el teléfono');
check(attachName('Foto de mí.JPG', 5) === '5-Foto-de-mi.JPG' && !attachName('../../x', 1).includes('/'), 'nombre seguro y único');
check(withAttachments('Arregla esto', ['1-a.png']).includes('.pyrohorns/adjuntos/1-a.png') && withAttachments('hola', []) === 'hola' && withAttachments('', ['1-a.png']).startsWith('Mira lo que adjunto.'), 'mensaje con adjuntos');
{
  const r = splitPicked([{ name: 'a.PNG' }, { name: 'b.pdf' }, { name: 'c.docx' }, { name: 'd.jpg' }]);
  check(r.images.length === 2 && r.documents.map((d) => d.name).join() === 'b.pdf,c.docx', '«Archivo»: imágenes a la visión, el resto como documento');
}
check(localUrlFromLine('@@listo http://127.0.0.1:8081/') === 'http://127.0.0.1:8081/', 'vista local: marca @@listo');
check(localUrlFromLine('  \u001b[32m➜\u001b[0m  Local:   http://localhost:5173/') === 'http://localhost:5173/', 'vista local: servidor de desarrollo');
check(localUrlFromLine('@@listo https://example.com/') === null && localUrlFromLine('hola') === null, 'vista local: solo direcciones de este teléfono');
check(shortTitle('Todo en uno (IOPaint)') === 'Todo en uno' && shortTitle('Un título larguísimo de prueba', 12).length === 12, 'título corto del botón');
done();
