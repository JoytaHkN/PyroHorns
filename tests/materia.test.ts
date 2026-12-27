import { cleanText, kindOf } from '@/lib/documents';
import { excerpt, folderName, materialKind, whyUnreadable } from '@/lib/materia';
import { check, done } from './helpers';

check(materialKind('Clase 1.PDF') === 'documento' && materialKind('diapos.pptx') === 'documento' && materialKind('clase.mp4') === 'audio' && materialKind('nota.opus') === 'audio' && materialKind('pizarra.JPG') === 'imagen' && materialKind('todo.zip') === 'zip' && materialKind('lab.pkt') === 'otro' && materialKind('EJ.PKA') === 'otro' && materialKind('a.pkz') === 'otro', 'qué se hace con cada archivo (Packet Tracer ya no se abre)');
check(whyUnreadable('lab.pkz').includes('Packet Tracer') && whyUnreadable('lab.pkt').includes('PDF') && whyUnreadable('a.ppt').includes('.pptx') && whyUnreadable('a.pkg').length > 20, 'dice por qué no y qué hacer');
check(kindOf('a.pptx') === 'pptx' && cleanText('pptx', '<p:sp><a:p><a:t>VLAN</a:t></a:p><a:p><a:t>Troncal</a:t></a:p></p:sp>').split('\n').map((l) => l.trim()).filter(Boolean).join('|') === 'VLAN|Troncal', 'texto de las diapositivas, una línea por párrafo');
check(folderName('Conmutación de Redes') === 'conmutacion-de-redes' && folderName('¿?') === 'materia', 'carpeta segura');
check(excerpt('corto') === 'corto' && excerpt('palabra '.repeat(60)).endsWith('palabra…'), 'trozo sin cortar palabras');
done();
