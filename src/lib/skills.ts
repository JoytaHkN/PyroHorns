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

/** Un modelo pequeño lee esto antes de la primera respuesta: más largo la frena. */
export const MAX_SKILL_CHARS = 2000;
export const MAX_SKILLS_CHARS = 4000;

export function parseSkill(fileName: string, text: string): Omit<Skill, 'modes'> {
  const clean = text.replace(/^﻿/, '').replace(/\r\n/g, '\n');
  const head = clean.match(/^---\n([\s\S]*?)\n---\n?/);
  const field = (key: string) => head?.[1]!.match(new RegExp(`^${key}:[ \\t]*(.+)$`, 'm'))?.[1]!.trim().replace(/^(["'])(.*)\1$/, '$2');
  const body = clean.slice(head?.[0].length ?? 0).trim();
  if (!body) throw new Error('No tiene instrucciones.');
  const name = (field('name') || fileName.replace(/\.md$/i, '')).slice(0, 80);
  return { id: name.toLowerCase(), name, description: (field('description') ?? '').replace(/^[>|]-?$/, '').slice(0, 200), body };
}

export function skillsPrompt(skills: Skill[], mode: ModeId): string {
  let out = '';
  for (const s of skills) {
    if (!s.modes.includes(mode)) continue;
    const piece = `Habilidad «${s.name}»:\n${s.body.slice(0, MAX_SKILL_CHARS)}`;
    if (out.length + piece.length > MAX_SKILLS_CHARS) break;
    out += `${out ? '\n' : ''}${piece}`;
  }
  return out;
}
