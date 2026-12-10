import { THEMES, palette, themeById } from '@/theme/tokens';
import { check, done } from './helpers';

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);

check(themeById('plasma').colors.join() === '#FF3366,#FF9900,#FFCC00' && themeById('plasma').ink.light === '#C4133F' && themeById('plasma').orb.join() === '#FF3366,#FF9900,#FFCC00,#FF5C29', 'Plasma queda como estaba');
check(themeById('no-existe').id === 'plasma' && new Set(THEMES.map((t) => t.id)).size === THEMES.length && THEMES.length === 7, 'siete temas, sin repetir');
for (const t of THEMES) {
  check(t.colors.every((c) => contrast(c, t.onPlasma) >= 4.4), `${t.label}: el texto de los botones se lee`);
  check(contrast(t.ink.dark, palette.dark.bg) >= 4.5 && contrast(t.ink.light, palette.light.bg) >= 4.5, `${t.label}: el acento se lee de día y de noche`);
  check(contrast(t.ink.light, '#FFFFFF') >= 4.5, `${t.label}: texto blanco sobre el acento claro`);
}
done();
