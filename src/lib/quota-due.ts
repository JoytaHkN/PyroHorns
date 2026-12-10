/** Cuáles de las esperas autorizadas ya cumplieron la hora. Puro. */
import { resumeAt, type QuotaStop } from './claude-usage';

export const dueResumes = (paused: Record<string, QuotaStop & { authorized: boolean; share: boolean }>, now: number): { path: string; share: boolean }[] =>
  Object.entries(paused)
    .filter(([, p]) => p.authorized && resumeAt(p) <= now)
    .map(([path, p]) => ({ path, share: p.share }));
