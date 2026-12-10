/**
 * Habilidades en formato `SKILL.md` (el de and-code y Claude Code): una cabecera con nombre y descripción y debajo las
 * instrucciones. Se activan por modo y se suman a la instrucción del sistema.
 */
import type { ModeId } from '@/data/agents';

export interface Skill {
  id: string;
  name: string;
  description: string;
  body: string;
  modes: ModeId[];
}

/** Medido en el teléfono: el modelo lee unas 50 palabras-token por segundo antes de empezar a responder. */
export const READ_TOKENS_PER_SECOND = 50;

export function parseSkill(fileName: string, text: string): Omit<Skill, 'modes'> {
  const clean = text.replace(/^﻿/, '').replace(/\r\n/g, '\n');
  const head = clean.match(/^---\n([\s\S]*?)\n---\n?/);
  const field = (key: string) => head?.[1]!.match(new RegExp(`^${key}:[ \\t]*(.+)$`, 'm'))?.[1]!.trim().replace(/^(["'])(.*)\1$/, '$2');
  const body = clean.slice(head?.[0].length ?? 0).trim();
  if (!body) throw new Error('No tiene instrucciones.');
  const name = (field('name') || fileName.replace(/\.md$/i, '')).slice(0, 80);
  return { id: name.toLowerCase(), name, description: (field('description') ?? '').replace(/^[>|]-?$/, '').slice(0, 200), body };
}

/** ¿Deja sitio para la conversación y la respuesta? Una habilidad puede ocupar como mucho tres cuartas partes de la memoria. */
export const skillFits = (tokens: number, contextTokens: number): boolean => tokens <= contextTokens * 0.75;

/** Las habilidades encendidas en el modo y la elegida en la conversación, enteras: no se recorta nada. Si no caben en el contexto, el motor lo dice. */
export function skillsPrompt(skills: Skill[], mode: ModeId, chosen?: string): string {
  return skills
    .filter((s) => s.modes.includes(mode) || s.id === chosen)
    .map((s) => `Habilidad «${s.name}»:\n${s.body}`)
    .join('\n');
}
