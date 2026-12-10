/** Puro: qué código se puede ver y con qué nombre se guarda. */
export const isArtifact = (lang: string, text: string): boolean => /^(html|svg)$/i.test(lang) || /^\s*(<!doctype html|<html|<svg)/i.test(text);

export function artifactName(code: string): string {
  const title = code.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] ?? code.match(/<h1[^>]*>([^<]+)<\/h1>/i)?.[1] ?? 'Artefacto';
  return title.replace(/[^\p{L}\p{N} _-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Artefacto';
}
