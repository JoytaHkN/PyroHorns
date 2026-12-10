import { Uniwind } from 'uniwind';
import type { Theme } from './tokens';

/** Las variables de color que usan los componentes de HeroUI (en claro el acento lleva texto blanco). */
export function applyThemeVariables(theme: Theme): void {
  for (const scheme of ['dark', 'light'] as const) {
    const ink = theme.ink[scheme];
    Uniwind.updateCSSVariables(scheme, { '--accent': ink, '--focus': ink, '--link': ink, '--accent-foreground': scheme === 'dark' ? theme.onPlasma === '#FFFFFF' ? '#1A0B05' : theme.onPlasma : '#FFFFFF' });
  }
}
