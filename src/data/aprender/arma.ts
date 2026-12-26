/** Atajos para escribir las lecciones de «Aprender informática» sin repetir los nombres de cada campo. */
import type { DLink, DNode, Flow } from '@/lib/aprender/tipos';

export const N = (id: string, icon: string, label: string, x: number, y: number, info?: string): DNode => ({ id, icon, label, x, y, ...(info ? { info } : {}) });
export const L = (from: string, to: string, label?: string, dashed?: boolean): DLink => ({ from, to, ...(label ? { label } : {}), ...(dashed ? { dashed } : {}) });
export const F = (from: string, to: string, label?: string, tone?: Flow['tone']): Flow => ({ from, to, ...(label ? { label } : {}), ...(tone ? { tone } : {}) });

/** Instala lo que falte en el Debian de la app (no hace nada si ya está). */
export const need = (...pkgs: string[]) =>
  `export DEBIAN_FRONTEND=noninteractive; dpkg -s ${pkgs.join(' ')} >/dev/null 2>&1 || { apt-get update -qq && apt-get install -y -qq --no-install-recommends ${pkgs.join(' ')}; }`;

/** Cada práctica trabaja en su carpeta, para no mezclar archivos. */
export const start = (name: string) => `mkdir -p ~/aprender/${name} && cd ~/aprender/${name}`;
