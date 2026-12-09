/** Cómo se cuenta un avance de descarga: «45 % · 85 de 190 MB». Puro. */
export function percent(done: number, total: number): number | null {
  return total > 0 ? Math.max(0, Math.min(100, Math.round((100 * done) / total))) : null;
}

const mb = (bytes: number) => (bytes >= 1e8 ? Math.round(bytes / 1e6) : Math.round(bytes / 1e5) / 10);

export function progressText(done: number, total: number): string {
  const p = percent(done, total);
  return p === null ? `${mb(done)} MB` : `${p} % · ${mb(done)} de ${mb(total)} MB`;
}
