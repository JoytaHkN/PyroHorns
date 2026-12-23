import { historyShownAt, useUi } from '@/store/ui';
import { check, done } from './helpers';

// --- historyShownAt (puro) ---
check(historyShownAt('/chat', '/chat') === true, 'historyShownAt: true cuando la ruta coincide');
check(historyShownAt('/explorar', '/explorar') === true, 'historyShownAt: true con /explorar');
check(historyShownAt('/chat', '/explorar') === false, 'historyShownAt: false cuando la ruta no coincide');
check(historyShownAt(null, '/chat') === false, 'historyShownAt: false cuando historyAt es null');

// --- useUi store ---
useUi.setState({ historyAt: null });

useUi.getState().openHistory('/chat');
check(useUi.getState().historyAt === '/chat', 'openHistory establece la ruta');

useUi.getState().closeHistory();
check(useUi.getState().historyAt === null, 'closeHistory limpia el estado');

useUi.getState().openHistory('/chat');
useUi.getState().openHistory('/explorar');
check(useUi.getState().historyAt === '/explorar', 'openHistory reemplaza la anterior');

done();
