// Texto justificado en toda la app, salvo el código y lo monoespaciado.
import { justified } from '@/theme/justify';
import { fonts } from '@/theme/tokens';
import { check, done } from './helpers';

check(justified('regular', undefined) && justified('bold', undefined) && justified(undefined, undefined), 'el texto normal se justifica');
check(justified('semibold', fonts.uiBold), 'con otra tipografía de la interfaz, también');
check(!justified('mono', undefined), 'el código (weight mono) no');
check(!justified('regular', fonts.mono), 'ni el texto con la letra monoespaciada puesta a mano (informes, órdenes de terminal)');
done();
