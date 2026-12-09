/** Junta los tramos transcritos de un audio. Puro. */
export function joinChunks(parts: string[]): string {
  return parts
    .map((p) => p.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

export const duration = (seconds: number) => {
  const s = Math.round(seconds);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
};
