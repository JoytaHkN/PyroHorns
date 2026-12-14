// Pestañas de la terminal: claves de sesión, abrir, elegir y cerrar.
import { MAX_TABS, tabKey, tabsOf, useTerminalTabs } from '@/store/terminal-tabs';
import { check, done } from './helpers';

check(tabKey('debian', 1) === 'debian' && tabKey('debian', 3) === 'debian#t3', 'la primera pestaña es la sesión de siempre');
const s = useTerminalTabs.getState();
check(tabsOf('debian').ids.join() === '1' && tabsOf('debian').active === 1, 'empieza con una pestaña');
s.open('debian');
s.open('debian');
check(tabsOf('debian').ids.join() === '1,2,3' && tabsOf('debian').active === 3, 'abrir agrega y se pasa a la nueva');
s.select('debian', 1);
check(tabsOf('debian').active === 1, 'elegir una pestaña');
check(useTerminalTabs.getState().close('debian', 2) === 'debian#t2' && tabsOf('debian').ids.join() === '1,3' && tabsOf('debian').active === 1, 'cerrar una que no se ve deja la actual');
useTerminalTabs.getState().select('debian', 3);
useTerminalTabs.getState().close('debian', 3);
check(tabsOf('debian').ids.join() === '1' && tabsOf('debian').active === 1, 'cerrar la actual pasa a la anterior');
useTerminalTabs.getState().close('debian', 1);
check(tabsOf('debian').ids.join() === '1', 'la última pestaña no se quita');
for (let i = 0; i < 10; i++) useTerminalTabs.getState().open('debian');
check(tabsOf('debian').ids.length === MAX_TABS, 'tope de pestañas');
check(tabsOf('alpine').ids.join() === '1', 'cada sistema tiene las suyas');
done();
