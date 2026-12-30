// P010 (28/12, revisado el 30/12): los demás agentes del Taller también cuentan lo que hacen, como Claude Code. Datos inventados.
import { readFileSync } from 'node:fs';
import { toolDetail } from '@/lib/agent-chat';
import { GUIA_TALLER, GUIA_TRAYECTO } from '@/lib/bloques-chat';
import { openCodeToolEvent } from '@/lib/workshop-agents';
import { check, done } from './helpers';

// OpenCode manda el nombre de la herramienta solo en el primer aviso: los siguientes no deben pisarlo con «herramienta».
const inicio = openCodeToolEvent({ id: 't1', name: 'read', status: 'running', input: { filePath: 'src/app/notas.tsx' } });
const fin = openCodeToolEvent({ id: 't1', status: 'done', output: 'ok' });
check(inicio.kind === 'tool' && inicio.name === 'read' && inicio.detail === 'src/app/notas.tsx', 'el primer aviso trae nombre y archivo (filePath)');
check(fin.kind === 'tool' && fin.name === '' && fin.detail === '', 'el aviso final va sin nombre ni detalle, para no pisarlos');
check(toolDetail({ filePath: 'a.ts' }) === 'a.ts' && toolDetail({ description: 'Lista los archivos' }) === 'Lista los archivos', 'detalle legible de OpenCode');

const store = readFileSync('src/store/agent.ts', 'utf8');
check(store.includes("name: ev.name || 'herramienta'") && store.includes('ev.name || x.name'), 'el chat conserva el nombre de la herramienta entre avisos');

// Todos los agentes del Taller reciben la indicación de narrar sus pasos (una vez por sesión, no en cada mensaje).
check(GUIA_TALLER.startsWith(GUIA_TRAYECTO) && GUIA_TRAYECTO.includes('frase corta en español'), 'la guía del Taller pide contar cada paso');
check(store.includes("instructionFor('opencode'") && store.includes("instructionFor('agy'") && store.includes("instructionFor('dsh'"), 'OpenCode, Antigravity y DeepSeek la reciben');
check(!store.includes('withInstruction(wire, currentInstruction())'), 'ya no se repite delante de cada mensaje');
check(store.includes('instruction: workshopInstruction(useSettings.getState().workshop)'), 'el modelo del teléfono solo recibe el prompt elegido');
done();
