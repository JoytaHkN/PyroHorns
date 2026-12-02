// P29-F1: explorador de archivos. Nombres inventados.
import { copyIsComplete, copyMessage, fileKind, formatSize, sortEntries, uniqueName, type FileEntry } from '@/lib/files/model';
import { check, done } from './helpers';

const e = (name: string, isDir = false, size = 0): FileEntry => ({ name, isDir, uri: `file:///x/${name}`, size });
check(sortEntries([e('b.txt'), e('Álbum', true), e('a.txt'), e('zeta', true), e('A2.txt')]).map((x) => x.name).join() === 'Álbum,zeta,a.txt,A2.txt,b.txt', 'carpetas primero y orden sin tildes ni mayúsculas');
check(formatSize(0) === '0 B' && formatSize(900) === '900 B' && formatSize(1536) === '1,5 KB' && formatSize(5 * 1024 * 1024) === '5,0 MB' && formatSize(3.2 * 1024 ** 3) === '3,2 GB', 'tamaños legibles');
check(formatSize(undefined) === '' && formatSize(-1) === '', 'tamaño desconocido');
check(fileKind('notas.md') === 'text' && fileKind('DATOS.CSV') === 'text' && fileKind('foto.JPG') === 'image' && fileKind('video.mp4') === 'other' && fileKind('sin_extension') === 'other', 'tipo por extensión');
check(fileKind('x', 'text/plain') === 'text' && fileKind('x', 'image/png') === 'image' && fileKind('x.bin', 'application/octet-stream') === 'other', 'tipo por MIME');
check(uniqueName('foto.jpg', []) === 'foto.jpg' && uniqueName('foto.jpg', ['foto.jpg']) === 'foto (2).jpg' && uniqueName('foto.jpg', ['foto.jpg', 'foto (2).jpg']) === 'foto (3).jpg', 'nombre repetido: «foto (2).jpg»');
check(uniqueName('Foto.JPG', ['foto.jpg']) === 'Foto (2).JPG' && uniqueName('leeme', ['leeme']) === 'leeme (2)', 'sin distinguir mayúsculas y sin extensión');
check(copyMessage('copy', 'informe.pdf', 'Documentos', false).includes('Copiar') && copyMessage('move', 'informe.pdf', 'Documentos', false).includes('Mover'), 'aviso de copiar o mover');
check(copyMessage('copy', 'informe.pdf', 'Documentos', true).includes('(2)') || copyMessage('copy', 'informe.pdf', 'Documentos', true).includes('ya existe'), 'avisa si ya existe uno igual');
check(copyMessage('move', 'a', 'B', false).includes('original') , 'mover avisa de que el original desaparece');
check(copyIsComplete(13, 13) && !copyIsComplete(13, 0) && !copyIsComplete(13, 5) && copyIsComplete(13, null) && copyIsComplete(13, undefined), 'copia completa: tamaño igual a lo leído; sin dato, se acepta');
done();
