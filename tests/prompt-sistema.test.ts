// «Prompt del sistema» del Taller (como en and-code): ninguno, uno propio o un texto tuyo, y cómo le llega a cada agente.
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { agentScript } from '@/lib/agent-chat';
import { systemPrompt } from '@/lib/cloud-agent';
import { localSystemPrompt } from '@/lib/local-agent';
import { EFFORT_LABEL, EFFORTS, PROMPT_MAX, PROMPT_PRESETS, claudeCommand, instructionKey, tallerInstruction, withInstruction, workshopInstruction } from '@/lib/workshop';
import { GUIA_TALLER } from '@/lib/bloques-chat';
import { check, done } from './helpers';

// Qué instrucción sale de las opciones.
check(workshopInstruction({}) === '' && workshopInstruction({ prompt: undefined, promptCustom: 'x' }) === '', 'sin elegir no hay instrucción');
const code = PROMPT_PRESETS.find((p) => p.id === 'code')!;
check(workshopInstruction({ prompt: 'code' }) === code.text && code.text.length > 50, 'un prompt propio da su texto');
check(PROMPT_PRESETS.filter((p) => p.id !== 'custom').every((p) => p.text.length > 50 && p.text.length < 600), 'los propios son cortos y tienen texto');
check(PROMPT_PRESETS.map((p) => p.label).join(',') === 'Programación,Depuración,Investigación,Creatividad,Personalizado', 'los de and-code y uno tuyo');
check(workshopInstruction({ prompt: 'custom', promptCustom: '  Responde en verso.  ' }) === 'Responde en verso.', 'el tuyo, sin espacios sobrantes');
check(workshopInstruction({ prompt: 'custom' }) === '' && workshopInstruction({ prompt: 'custom', promptCustom: '   ' }) === '', 'el tuyo vacío equivale a ninguno');
check(workshopInstruction({ prompt: 'custom', promptCustom: 'a'.repeat(PROMPT_MAX + 500) }).length === PROMPT_MAX, 'el tuyo con tope');
check(workshopInstruction({ prompt: 'zzz' as never }) === '', 'un valor viejo o desconocido no rompe nada');

// Huella: cambia con el texto y es vacía sin instrucción.
check(instructionKey('') === '' && instructionKey('a') !== '' && instructionKey('a') === instructionKey('a') && instructionKey('a') !== instructionKey('b'), 'huella estable');

// Agentes sin opción propia: va delante del mensaje.
check(withInstruction('hola', '') === 'hola', 'sin instrucción el mensaje no cambia');
const wrapped = withInstruction('arregla el login', 'Sé breve.');
check(wrapped.includes('Sé breve.') && wrapped.endsWith('arregla el login') && wrapped.indexOf('Sé breve.') < wrapped.indexOf('arregla el login'), 'instrucción delante del mensaje');

// Claude Code: --append-system-prompt, con el texto como un solo argumento aunque traiga comillas, $() o saltos de línea.
// El chat del Taller siempre lleva la guía de PyroHorns (preguntas con opciones y maqueta, 2026-12-30); la terminal, solo lo elegido.
check(agentScript('/p', { access: 'ask' }).includes('--append-system-prompt') && agentScript('/p', { access: 'ask' }).includes('```preguntas') && !claudeCommand('/p', { access: 'ask' }).includes('--append-system-prompt'), 'sin instrucción: en el chat solo la guía; en la terminal nada');
check(tallerInstruction({}) === GUIA_TALLER && tallerInstruction({ prompt: 'code' }).startsWith(PROMPT_PRESETS.find((p) => p.id === 'code')!.text), 'la guía va detrás de lo elegido');
check(agentScript('/p', { access: 'edits', prompt: 'debug' }, 'ses-1').includes('--append-system-prompt ') && agentScript('/p', { access: 'edits', prompt: 'debug' }, 'ses-1').includes('--resume ses-1'), 'el chat del Taller la pasa y sigue la sesión');
const tricky = "Di 'hola' y \"adiós\"; $(rm -rf /tmp/x) `id`\nSegunda línea";
const dir = mkdtempSync(join(tmpdir(), 'prompt-sistema-'));
try {
  writeFileSync(join(dir, 'claude'), '#!/bin/sh\nfor a in "$@"; do printf "[%s]\\n" "$a"; done\n');
  chmodSync(join(dir, 'claude'), 0o755);
  const run = (script: string) => execFileSync('sh', ['-c', script], { encoding: 'utf8', env: { ...process.env, PATH: `${dir}:${process.env.PATH ?? ''}` } });
  const out = run(agentScript(dir, { access: 'full', prompt: 'custom', promptCustom: tricky }, 'ses-1'));
  check(out.includes(`[--append-system-prompt]\n[${tricky}\n\n${GUIA_TALLER}]\n`) && out.includes('[--resume]\n[ses-1]'), 'el texto llega entero y sin ejecutarse (chat)');
  const term = run(`git() { :; }; ${claudeCommand(dir, { access: 'ask', prompt: 'custom', promptCustom: tricky })}`);
  check(term.includes(`[--append-system-prompt]\n[${tricky}]\n`), 'el texto llega entero y sin ejecutarse (terminal)');
} finally {
  rmSync(dir, { recursive: true, force: true });
}

// Nube y Agente local: se suma al final de sus reglas, que no cambian.
const base = systemPrompt('/p', 'edits', false);
const withText = systemPrompt('/p', 'edits', false, 'Usa TypeScript estricto.');
check(withText.startsWith(base) && withText.endsWith('Usa TypeScript estricto.') && systemPrompt('/p', 'edits', false, '  ') === base, 'Nube: al final y sin tocar lo demás');
const localBase = localSystemPrompt('/p', 'plan', false);
check(localSystemPrompt('/p', 'plan', false, 'Usa TypeScript estricto.').startsWith(localBase) && localSystemPrompt('/p', 'plan', false, 'Usa TypeScript estricto.').endsWith('Usa TypeScript estricto.'), 'Agente local: al final');

// Nivel de razonamiento con nombres como en and-code.
check(EFFORTS.map((e) => EFFORT_LABEL[e]).join(',') === 'Bajo,Medio,Alto,Muy alto,Máximo', 'nombres del razonamiento');
done();
