import { fractionOf, requestText, sizeText, upsertPeer, type Peer } from '@/lib/compartir-cerca';
import { check, done } from './helpers';

const p = (alias: string, ip: string): Peer => ({ alias, ip, port: 53317, protocol: 'https', model: '', kind: 'mobile' });
const list = upsertPeer(upsertPeer([], p('Zeta', '10.0.0.2')), p('Alfa', '10.0.0.3'));
check(list.map((x) => x.alias).join() === 'Alfa,Zeta', 'ordenados por nombre');
check(upsertPeer(list, p('Alfa nuevo', '10.0.0.3')).length === 2 && upsertPeer(list, p('Alfa nuevo', '10.0.0.3'))[0]!.alias === 'Alfa nuevo', 'la misma dirección se actualiza, no se duplica');
check(sizeText(0) === '0 B' && sizeText(1536) === '1,5 KB' && sizeText(5 * 1024 * 1024) === '5,0 MB' && sizeText(300) === '300 B', 'tamaños legibles');
check(requestText('Ana', [{ name: 'a.pdf', size: 2048 }]).startsWith('Ana quiere enviarte un archivo (2,0 KB):'), 'aviso de un archivo');
check(requestText('Ana', Array.from({ length: 8 }, (_, i) => ({ name: `f${i}`, size: 1 }))).includes('… y 2 más'), 'recorta la lista larga');
check(fractionOf(50, 100) === 0.5 && fractionOf(5, 0) === null && fractionOf(200, 100) === 1, 'fracción segura');
done();
