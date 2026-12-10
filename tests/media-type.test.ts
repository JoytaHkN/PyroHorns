import { mediaType } from '@/lib/media-type';
import { check, done } from './helpers';

check(mediaType('Video.MP4') === 'video/mp4' && mediaType('a.mkv') === 'video/x-matroska' && mediaType('c.opus') === 'audio/ogg' && mediaType('f.JPG') === 'image/jpeg', 'tipos para la tele');
check(mediaType('b.avi') === 'video/x-msvideo' && mediaType('d.m2ts') === 'video/mp2t' && mediaType('e.3gp') === 'video/3gpp', 'más formatos de video');
check(mediaType('doc.pdf') === null && mediaType('sin-extension') === null, 'lo demás no se transmite');
done();
