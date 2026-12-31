// P071 (parte 2, «explicar-diagnostico»): explicar el informe de Diagnóstico con un agente. Datos inventados.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AgentModelEntry } from '@/lib/local-agents';
import { FUNCION_A_ACTIVIDAD, modeloGoDeFuncion } from '@/lib/smo/reparto';
import { APARTADOS, apartadosQueFaltan, informeLlevaTextos, limpiarExplicacion, recortarInforme, scriptExplicar, textoPedidoExplicar } from '@/lib/explicar-informe';
import { check, done } from './helpers';

// === 1. ¿El informe lleva textos? ===
const marca = '== Textos (interruptor «Incluir textos») ==';
check(informeLlevaTextos(`PyroHorns · informe completo\n\n${marca}\n10:00 hola de ejemplo\n`), 'reconoce la sección de textos del informe');
check(!informeLlevaTextos('PyroHorns · informe completo\n\n== App y equipo ==\nEjemplo\n'), 'sin la sección de textos: no lleva textos');
check(!informeLlevaTextos('Incluye lo dictado, mensajes y respuestas porque activaste «Incluir textos». Revísalo antes de compartirlo.\n\n== Ajustes ==\nmodo=ejemplo\n'), 'el aviso de la cabecera no cuenta como sección de textos');

// === 2. Recorte por secciones ===
const linea = (c: string, n: number) => c.repeat(n);
function informeSintetico(largo: number): string {
  return [
    'PyroHorns · informe completo · 2026-12-31 10:00',
    'Sin conversaciones ni contactos. Revísalo antes de compartirlo.',
    '',
    '== App y equipo ==',
    'v0.0.0-ejemplo · Teléfono de ejemplo · Android 0',
    '',
    '== Ajustes ==',
    'modo=equilibrado · modeloManual=automático',
    '',
    '== Rastro del último cierre inesperado ==',
    `FATAL EXCEPTION de ejemplo\n${linea('a', largo)}`,
    '',
    '== App: eventos de esta sesión ==',
    linea('b', largo),
    '',
    `== Textos (interruptor «Incluir textos») ==`,
    `10:00 dictado de ejemplo\n${linea('c', largo)}`,
    '',
  ].join('\n');
}
{
  const corto = informeSintetico(200);
  const r = recortarInforme(corto);
  check(r.recortado === 0 && r.texto === corto.trim(), 'informe corto: va entero y sin recortes');
}
{
  const largo = informeSintetico(80_000);
  const r = recortarInforme(largo, 30_000);
  check(r.recortado > 0 && r.texto.length <= 30_000 + 60, `informe largo: se recorta al tope (${r.texto.length} letras)`);
  check(r.texto.startsWith('PyroHorns · informe completo') && r.texto.includes('== App y equipo ==\nv0.0.0-ejemplo') && r.texto.includes('== Ajustes ==\nmodo=equilibrado · modeloManual=automático'), 'la cabecera y las secciones cortas (equipo, ajustes) van enteras');
  check(r.texto.includes('FATAL EXCEPTION de ejemplo'), 'de un registro largo conserva el principio (donde está el rastro del cierre)');
  check(r.texto.includes('se omiten') && r.texto.includes('letras de este registro para que quepa'), 'marca con una nota dónde se omitieron letras');
  check(r.texto.trimEnd().endsWith(linea('c', 50)), 'y conserva el final de cada registro (lo más reciente)');
  check(informeLlevaTextos(r.texto), 'el informe recortado sigue trayendo la sección de textos (el aviso de Claude sigue funcionando)');
  // Si el tope es absurdo, no revienta y devuelve algo corto.
  const minimo = recortarInforme(largo, 2000);
  check(minimo.texto.length <= 2200 && minimo.texto.includes('PyroHorns · informe completo'), 'tope mínimo: no revienta y conserva la cabecera');
}

// === 3. La función usa el modelo de pago de la actividad «depuración» ===
const pago = (modelId: string, name: string): AgentModelEntry => ({ id: `opencode-local:opencode-go/${modelId}`, name, providerId: 'opencode-go', modelId, technical: `opencode-go/${modelId}`, costIn: 1, costOut: 3 });
const models: AgentModelEntry[] = [pago('gpt-6-luna', 'GPT-6 Luna'), pago('deepseek-v4-pro', 'DeepSeek V4 Pro'), pago('hy4-flash', 'Hy4 Flash')];
check(FUNCION_A_ACTIVIDAD['explicar-diagnostico'] === 'depuracion', 'explicar el informe corresponde a la actividad «depuración»');
check((modeloGoDeFuncion(models, 'explicar-diagnostico') ?? '').startsWith('opencode-local:opencode-go/'), 'explicar el informe usa un modelo de pago de Go');
check(modeloGoDeFuncion([], 'explicar-diagnostico') === null, 'sin modelos no devuelve nada (la cadena sigue su curso)');

// === 4. El pedido al agente ===
{
  const pedido = textoPedidoExplicar();
  check(pedido.includes('informe.txt') && pedido.includes('explicacion.md'), 'el pedido dice qué archivo leer y dónde dejar la explicación');
  check(pedido.includes('## En pocas palabras') && pedido.includes('## Posibles problemas') && pedido.includes('## Qué puedes hacer'), 'pide los tres apartados decididos por el usuario');
  check(/nada antes ni después/.test(pedido) && APARTADOS.length === 3, 'exactamente tres apartados');
  check(pedido.includes('No inventes causas') && pedido.includes('no la repitas ni la cites'), 'prohíbe inventar causas y repetir los textos del usuario');
  check(pedido.includes('español') && pedido.includes('no tiene por qué saber de programación'), 'en español y para alguien que no programa');
  check(!/clave|token|contrase/i.test(pedido.replace('Textos (interruptor «Incluir textos»)', '')), 'el pedido no pide claves ni contraseñas');
}

// === 5. El guion de Debian, ejecutado en bash ===
function runBash(script: string): Promise<{ code: number; out: string }> {
  return new Promise((resolve) => {
    const child = spawn('bash', ['-c', script], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), 15_000);
    child.stdout.on('data', (d) => (out += String(d)));
    child.stderr.on('data', (d) => (out += String(d)));
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, out });
    });
  });
}
{
  const base = mkdtempSync(join(tmpdir(), 'explicar-prueba-'));
  // Un «agente» que deja la explicación, como harán OpenCode y Claude Code.
  const agente = `printf '%s\\n' '## En pocas palabras' 'De ejemplo.' '## Posibles problemas' '- Ninguno.' '## Qué puedes hacer' '- Nada.' > explicacion.md`;
  const ok = await runBash(scriptExplicar({ carpeta: join(base, 'uno'), orden: agente }));
  check(ok.code === 0 && /@@EXPL_OK:\/.*\/uno\/explicacion\.md\n?$/m.test(ok.out), 'si el agente deja explicacion.md: avisa con @@EXPL_OK y su ruta');
  const sin = await runBash(scriptExplicar({ carpeta: join(base, 'dos'), orden: 'true' }));
  check(sin.out.includes('@@EXPL_SIN') && !sin.out.includes('@@EXPL_OK'), 'si no la deja: @@EXPL_SIN (nunca una ruta falsa)');
  // Una explicación anterior no vale: se borra antes de correr al agente.
  const carpeta = join(base, 'tres');
  mkdirSync(carpeta);
  writeFileSync(join(carpeta, 'explicacion.md'), '## viejo');
  const repite = await runBash(scriptExplicar({ carpeta, orden: 'true' }));
  check(repite.out.includes('@@EXPL_SIN'), 'borra la explicación de un intento anterior para no devolver una vieja');
  rmSync(base, { recursive: true, force: true });
}

// === 6. Limpieza y apartados ===
check(limpiarExplicacion('```markdown\n## En pocas palabras\nHola\n```') === '## En pocas palabras\nHola', 'limpiarExplicacion quita la valla de código');
check(limpiarExplicacion(null) === '' && limpiarExplicacion('   ') === '', 'sin contenido devuelve vacío');
check(apartadosQueFaltan('## En pocas palabras\nx\n## Posibles problemas\ny\n## Qué puedes hacer\nz').length === 0, 'con los tres apartados no falta ninguno');
check(apartadosQueFaltan('## En pocas palabras\nx\n## Qué puedes hacer\nz').join() === 'Posibles problemas', 'dice qué apartado falta');

done();
