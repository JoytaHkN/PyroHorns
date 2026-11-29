// P38: la autoprueba sin teléfono. Nombres inventados.
import { formatSelfTest } from '@/lib/selftest/report';
import { DEFAULT_SCRIPT, fillContact, needsContact, parseScript, partOf, redact } from '@/lib/selftest/script';
import { passes, simulateStep, type SimDeps } from '@/lib/selftest/simulate';
import { check, done } from './helpers';

(async () => {
  const steps = parseScript(DEFAULT_SCRIPT);
  check(steps.length >= 15 && steps.every((s) => s.expect), 'el guion incluido tiene lo esperado en cada frase');
  const [first] = steps;
  check(first?.forbid === 'no tengo acceso' && first.expect === 'modelo' && first.phrase === '¿Puedes llamar por teléfono?', 'lo prohibido se lee');
  check(parseScript('globo: x => internet\n# nada\nvoz: y').map((s) => `${s.web},${s.voice}`).join() === 'true,false,false,true', 'marcas de globo y voz');
  check(partOf('Pala Fer') === 'Pal' && partOf('Ana') === 'An', '«parte» no llega a la palabra entera');
  check(fillContact('llama a <parte> o <contacto>', 'Pala Fer') === 'llama a Pal o Pala Fer', 'rellena las marcas');
  check(redact('Marcaría a Pala Fer', 'Pala Fer') === 'Marcaría a <contacto>', 'el informe no lleva el nombre');
  check(needsContact(parseScript('llama a <parte>')[0]!) && !needsContact(parseScript('llama a P')[0]!), 'qué frases necesitan contacto');

  const book = [
    { name: 'Pala Fer', phones: ['1'], emails: [] },
    { name: 'Palmira', phones: ['2'], emails: [] },
  ];
  const asked: string[] = [];
  const deps: SimDeps = {
    contacts: async (name) => book.filter((c) => c.name.toLowerCase().startsWith(name.toLowerCase())),
    generate: async (messages) => {
      asked.push(messages.map((m) => m.content).join(' '));
      return { text: 'Puedo ayudarte.\n```accion\ntipo: evento\ntitulo: Reunión\ninicio: 2031-01-03 10:00\n```', firstMs: 400, ms: 2000, tokens: 30 };
    },
    search: async () => [{ title: 't', url: 'https://a.example', snippet: 's' }],
    now: () => new Date(2026, 10, 29, 10, 0),
  };
  const run = async (line: string, contact: string | null = 'Pala Fer') => {
    const step = parseScript(line)[0]!;
    const outcome = await simulateStep(step, contact, 'lfm3-1.7b', deps);
    return { step, outcome, ok: passes(step, outcome) };
  };
  const full = await run('puedes llamar a <contacto> => llamada');
  check(full.outcome.kind === 'llamada' && full.ok === true && !full.outcome.detail.includes('Pala'), 'nombre completo: marcaría directo, sin nombre en el informe');
  const part = await run('llama a <parte> => elegir');
  check(part.outcome.kind === 'elegir' && part.ok === true && part.outcome.detail === 'preguntaría entre 2', 'una parte: preguntaría');
  check((await run('llama a P => pregunta', null)).ok === true, 'una letra: pregunta a quién');
  const event = await run('voz: agenda dentista mañana a las 10. => evento', null);
  check(event.ok === true && event.outcome.detail.startsWith('crearía «dentista»'), 'evento: dice qué crearía, sin crear');
  const model = await run('necesito que organices una reunión el viernes => modelo', null);
  check(model.outcome.detail.includes('propone: event') && asked.at(-1)!.includes('Pregunta: necesito'), 'al modelo, con las instrucciones del asistente');
  const web = await run('voz: busca en internet qué es Linux => internet', null);
  check(web.outcome.kind === 'internet' && web.outcome.detail.startsWith('1 resultados') && asked.at(-1)!.includes('qué es Linux'), 'internet por voz');
  const forbidden = await run('hola => modelo !puedo ayudarte', null);
  check(forbidden.ok === false, 'lo prohibido hace fallar la frase');

  const report = formatSelfTest('PyroHorns 0.1.0', new Date(2026, 10, 29, 9, 0, 0), [{ name: 'Base', ok: true, detail: 'ok' }], [full, forbidden], 'guion incluido');
  check(report.includes('2 bien · 1 fallan') && report.includes('✓ Base: ok') && report.includes('No se llamó'), 'informe con resumen');
  done();
})();
