import { layoutFor } from '@/lib/layout';
import { check, done } from './helpers';

check(!layoutFor(393, 852).sidebar, 'teléfono vertical: menú en hoja');
check(!layoutFor(852, 393).sidebar, 'teléfono apaisado: ancho pero bajo, sin menú fijo');
check(layoutFor(1280, 840).sidebar && layoutFor(1280, 840).sidebarWidth === 340, 'tablet apaisada: menú fijo');
check(!layoutFor(840, 1280).sidebar, 'tablet vertical: una columna');
check(!layoutFor(640, 840).sidebar && layoutFor(1000, 700).sidebarWidth === 270, 'pantalla dividida y tablet pequeña');
done();
