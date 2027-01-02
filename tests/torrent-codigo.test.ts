import { fromIncoming, isInfoHash, magnetFromHash, isMagnet } from '../src/lib/torrents';
import { useTorrents } from '../src/store/torrents';
import { check, done } from './helpers';

const hex = 'c12fe1c06bba254a9dc9f519b335aa7c1367a88a';
check(isInfoHash(hex) && isInfoHash(hex.toUpperCase()) && isInfoHash(`btih:${hex}`) && isInfoHash(`urn:btih:${hex}`), 'reconoce el código de 40 letras y números');
check(isInfoHash('MFRGGZDFMZTWQ2LKNNWG23TPOBYXE43U') && !isInfoHash('hola') && !isInfoHash(hex.slice(1)) && !isInfoHash('zzzz'.repeat(10)), 'base32 sí; lo demás no');
check(magnetFromHash(hex) === `magnet:?xt=urn:btih:${hex}` && isMagnet(magnetFromHash(hex)!), 'el código se vuelve un magnet válido');
const s = fromIncoming(hex.toUpperCase());
check(s?.uri === `magnet:?xt=urn:btih:${hex}` && /^Código c12fe1c0/.test(s.name), 'fromIncoming acepta el código suelto');
check(fromIncoming('magnet:?xt=urn:btih:' + hex + '&dn=Ejemplo')?.name === 'Ejemplo' && fromIncoming('no es nada') === null, 'magnet y basura como antes');

useTorrents.setState({ items: [] });
const n = useTorrents.getState().add([s!], { transmitir: true });
check(n === 1 && useTorrents.getState().items[0]?.transmitir === true, 'agregar desde Transmitir marca «transmitir al terminar»');
useTorrents.getState().add([s!], { transmitir: true });
check(useTorrents.getState().items.length === 1, 'el mismo código no se duplica');
useTorrents.setState({ items: [] });
useTorrents.getState().add([s!]);
useTorrents.getState().add([s!], { transmitir: true });
check(useTorrents.getState().items[0]?.transmitir === true, 'uno que ya estaba también pasa a transmitirse');
done();
