import { attempts, clock, sinkTypes, verdict, type CastStatus } from '@/lib/cast-plan';
import { check, done } from './helpers';

const names = (list: { mime: string; remux: boolean }[]) => list.map((a) => (a.remux ? `remux:${a.mime}` : a.mime)).join(' ');
const sink = 'http-get:*:video/mp4:DLNA.ORG_PN=AVC_MP4,http-get:*:video/x-mkv:*';

check(sinkTypes(sink).has('video/x-mkv') && sinkTypes(sink).size === 2 && sinkTypes('').size === 0, 'tipos que declara la tele');
check(names(attempts('dlna', 'video/x-matroska', sink)) === 'video/x-mkv video/x-matroska video/mkv remux:video/mp4', 'mkv: primero el nombre que usa la tele y al final MP4');
check(names(attempts('dlna', 'video/mp4', '')) === 'video/mp4', 'mp4 va tal cual');
check(names(attempts('cast', 'video/x-matroska')) === 'remux:video/mp4 video/webm', 'Chromecast: mkv a MP4, o como WebM');
check(names(attempts('cast', 'video/mp2t')) === 'remux:video/mp4 video/mp2t' && names(attempts('cast', 'audio/flac')) === 'audio/flac', 'Chromecast: lo demás');

const st = (state: CastStatus['state'], served: number): CastStatus => ({ state, served, position: 0, duration: 0, volume: -1 });
check(verdict(st('playing', 10), 1000, false) === 'ok' && verdict(st('playing', 0), 1000, false) === 'wait', 'se ve solo si pidió el archivo');
check(verdict(st('stopped', 10), 2000, false) === 'wait' && verdict(st('stopped', 10), 9000, false) === 'fail', 'parada tras pedirlo: formato no admitido');
check(verdict(st('stopped', 0), 9000, false) === 'silent' && verdict(st('error', 0), 100, false) === 'fail', 'sin pedir nada, o con error');
check(verdict(st('stopped', 10), 1000, true) === 'ok' && verdict(st('unknown', 10), 9000, false) === 'ok', 'fotos y teles que no informan');
check(clock(5) === '0:05' && clock(754) === '12:34' && clock(3723) === '1:02:03', 'reloj');
done();
