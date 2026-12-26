// Contraste de color: texto legible sobre colores y colores de estado legibles en los dos modos.
import { DARK_TEXT, LIGHT_TEXT, contrast, legibleOn, luminance, textOn } from '@/theme/contrast';
import { SERIES, TONES } from '@/lib/aprender/colores';
import { COLOR_ERROR, palette } from '@/theme/tokens';
import { check, done } from './helpers';

check(luminance('#000000') === 0 && Math.abs(luminance('#FFFFFF')! - 1) < 1e-9 && luminance('#fff') === luminance('#FFFFFF'), 'luminancia de negro y blanco');
check(luminance('rgba(1,2,3,0.5)') === null && contrast('rgba(0,0,0,0.5)', '#fff') === 21, 'un color que no se entiende no se toca');
check(Math.abs(contrast('#000', '#fff') - 21) < 1e-9 && Math.abs(contrast('#777777', '#777777') - 1) < 1e-9, 'contraste de los extremos');
check(luminance('#FF8A3D80') === luminance('#FF8A3D'), 'la transparencia no cuenta');

// Texto sobre los colores de los simuladores: siempre al menos 4,5 (antes, blanco sobre ámbar daba 1,9).
check(textOn('#F5B000') === DARK_TEXT && textOn('#101014') === LIGHT_TEXT && textOn('#1D4ED8') === LIGHT_TEXT, 'claro u oscuro según el fondo');
check([...SERIES, ...Object.values(TONES)].every((c) => contrast(textOn(c), c) >= 4.5), 'todas las series y tonos se leen');

// Colores de estado como texto: se ajustan lo justo en cada modo.
const bgDark = palette.dark.bg;
const bgLight = palette.light.bg;
check(legibleOn('#22C55E', bgDark) === '#22C55E', 'el verde ya se lee en oscuro: no cambia');
const amber = legibleOn('#EAB308', bgLight);
check(amber !== '#EAB308' && contrast(amber, bgLight) >= 4.5, 'el ámbar se oscurece en claro hasta leerse');
check(contrast(legibleOn('#3D8BFD', bgDark), bgDark) >= 4.5 && contrast(legibleOn('#7C3AED', bgDark), bgDark) >= 4.5, 'los oscuros se aclaran en modo oscuro');
check(contrast(legibleOn('#EAB308', bgLight, 3), bgLight) >= 3 && contrast(legibleOn('#EAB308', bgLight, 3), bgLight) < contrast(amber, bgLight), 'texto grande: basta 3');
check([...SERIES, ...Object.values(TONES), '#22C55E', '#EAB308', '#F97316', '#EF4444'].every((c) => contrast(legibleOn(c, bgLight), bgLight) >= 4.5 && contrast(legibleOn(c, bgDark), bgDark) >= 4.5), 'todos los colores de estado se leen en los dos modos');

// Texto de error: se lee en los dos modos, también sobre el vidrio (COLOR_ERROR daba 3,3:1 en claro).
check(contrast(palette.light.error, palette.light.bg) >= 4.5 && contrast(palette.light.error, '#FFFFFF') >= 4.5 && contrast(palette.light.error, '#E3DFE3') >= 4.5, 'rojo de error legible en claro');
check(contrast(palette.dark.error, palette.dark.bg) >= 4.5 && contrast(palette.dark.error, '#2A2A2E') >= 4.5, 'rojo de error legible en oscuro');
check(contrast(COLOR_ERROR, palette.light.bg) < 4.5, 'COLOR_ERROR queda para rellenos, no para texto');
done();
