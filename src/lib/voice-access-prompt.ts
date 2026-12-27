/**
 * Cuándo ofrecer, al abrir la app, instalar o actualizar «PyroHorns Voz». Instalar (falta) se ofrece una sola vez; actualizar,
 * solo cuando la versión que trae esta compilación es más nueva que la instalada, y una sola vez por cada versión nueva
 * (si dices «Ahora no», no vuelve a preguntar hasta la siguiente versión; en Perfil → Asistente y automatización sigue disponible).
 */
export type VoiceAccessState = 'unavailable' | 'missing' | 'outdated' | 'installed';

export interface VoicePrompt {
  kind: 'install' | 'update';
  /** Lo que se guarda como «ya preguntado». */
  key: string;
}

export function voiceAccessPrompt(status: VoiceAccessState, offered: number, asked: string): VoicePrompt | null {
  if (status === 'missing') return asked === 'missing' ? null : { kind: 'install', key: 'missing' };
  if (status === 'outdated') {
    const key = `outdated:${offered}`;
    return asked === key ? null : { kind: 'update', key };
  }
  return null;
}
