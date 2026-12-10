import { useSettings } from '@/store/settings';
import { palette, themeById, type Palette, type Scheme, type Theme } from './tokens';

const cache = new Map<string, Palette>();

/** La paleta de día o de noche con el acento del tema elegido. */
export function paletteFor(scheme: Scheme, themeId: string): Palette {
  const key = `${scheme}:${themeId}`;
  let value = cache.get(key);
  if (!value) {
    const theme = themeById(themeId);
    value = { ...palette[scheme], ink: theme.ink[scheme], glow: theme.glow[scheme] };
    cache.set(key, value);
  }
  return value;
}

export function usePalette(): Palette {
  return paletteFor(
    useSettings((s) => s.scheme),
    useSettings((s) => s.themeId),
  );
}

/** El color de la marca: degradado, texto encima y colores del orbe. */
export function useTheme(): Theme {
  return themeById(useSettings((s) => s.themeId));
}

export function useScheme() {
  return useSettings((s) => s.scheme);
}
