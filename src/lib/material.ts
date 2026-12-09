/** Direcciones y nombres del material de estudio. Puro. */
import type { Material } from '@/data/material';

export const rawUrl = (m: Material, path: string) => `https://raw.githubusercontent.com/${m.repo}/${m.commit}/${encodeURI(path)}`;
export const webUrl = (m: Material) => `https://github.com/${m.repo}/tree/${m.commit}`;

/** Nombre único y legible: casi todos se llaman «README.md», así que se usan sus carpetas. */
export function localName(path: string): string {
  const parts = path
    .replace(/^translations\/(es\/)?/, '')
    .replace(/^(lessons|Projects)\//, '')
    .replace(/\.md$/, '')
    .split('/')
    .filter((p) => p !== 'README');
  return `${parts.join(' · ') || 'Inicio'}.md`;
}
