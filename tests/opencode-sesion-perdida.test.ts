// Spec 003 (área C): la sesión de OpenCode guardada para un proyecto puede ya no existir (se borró, o se cambió de cuenta: cada
// cuenta guarda sus sesiones aparte, spec 002). Antes, poner el modelo respondía 404 antes de llegar a la recuperación y el turno
// fallaba con «OpenCode respondió 404»; ahora se crea una sesión nueva y el turno sigue.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { packSession, runOpenCodeTurn } from '@/lib/opencode-local';
import { sessionOf, saveSession } from '@/store/local-agents';
import { check, done } from './helpers';

const calls: string[] = [];
let stream: ServerResponse | null = null;
let promptSession = '';

const server = createServer((req: IncomingMessage, res: ServerResponse) => {
  const url = req.url ?? '';
  calls.push(`${req.method} ${url}`);
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    if (url === '/api/event') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write('data: {"type":"server.connected","data":{}}\n\n');
      stream = res;
      return;
    }
    if (url === '/api/session' && req.method === 'POST') return void res.end(JSON.stringify({ id: 'nueva' }));
    const m = /^\/api\/session\/([^/]+)\/(model|prompt|agent)$/.exec(url);
    if (m && m[1] === 'vieja') {
      res.writeHead(404);
      return void res.end('{"error":"not found"}');
    }
    if (m && m[2] === 'prompt') {
      promptSession = m[1] ?? '';
      res.end('{}');
      // El agente contesta y termina.
      setTimeout(() => {
        stream?.write(`data: {"type":"session.text.delta","data":{"sessionID":"${promptSession}","delta":"hola"}}\n\n`);
        stream?.write(`data: {"type":"session.execution.succeeded","data":{"sessionID":"${promptSession}"}}\n\n`);
        stream?.end();
      }, 10);
      return;
    }
    res.end('{}');
  });
});

await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const port = (server.address() as AddressInfo).port;
(globalThis as { __agentShim?: unknown }).__agentShim = {
  installed: () => true,
  run: () => Promise.resolve('0\n'),
  ocStatus: () => ({ running: true, port, username: 'opencode', password: 'clave-de-ejemplo' }),
  ocStart: () => Promise.resolve({ port, username: 'opencode', password: 'clave-de-ejemplo' }),
};

// Una sesión guardada que el servidor ya no tiene (por ejemplo, de la otra cuenta).
const key = 'taller:/workspace/proyecto-de-ejemplo';
saveSession('opencode', key, packSession('vieja', '/workspace/proyecto-de-ejemplo'));
const old = sessionOf('opencode', key);
let text = '';
let error = '';
try {
  await runOpenCodeTurn({
    ref: { provider: 'opencode', model: 'modelo-de-ejemplo' } as Parameters<typeof runOpenCodeTurn>[0]['ref'],
    prompt: 'pedido de ejemplo',
    sessionKey: key,
    directory: '/workspace/proyecto-de-ejemplo',
    sink: { text: (t: string) => (text += t) } as Parameters<typeof runOpenCodeTurn>[0]['sink'],
  });
} catch (e) {
  error = e instanceof Error ? e.message : String(e);
} finally {
  server.close();
}

check(typeof old === 'string' && old.startsWith('vieja@'), 'la prueba parte de una sesión guardada de este proyecto');
check(calls.some((c) => c.includes('/api/session/vieja/')), 'se intentó usar la sesión guardada');
check(error === '', `el turno no falla con la sesión perdida${error ? ` (falló: ${error})` : ''}`);
check(calls.includes('POST /api/session') && promptSession === 'nueva', 'se crea una sesión nueva y el pedido va a ella');
check(text === 'hola', 'la respuesta llega');
check(String(sessionOf('opencode', key)).includes('nueva'), 'queda guardada la sesión nueva para el próximo mensaje');

done();
