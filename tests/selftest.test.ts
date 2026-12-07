// P38, P39: la autoprueba sin teléfono. Nombres inventados.
import { readFileSync } from 'node:fs';
import { GROUPS, itemById, ITEMS } from '@/lib/selftest/checklist';
import { combine, listsResults, wordHits } from '@/lib/selftest/measure';
import { formatSelfTest, itemMark, summary, type SelfTestRun, isPriorityPending, priorityItems } from '@/lib/selftest/report';
import { fillContact, needsContact, parseScript, partOf, redact } from '@/lib/selftest/script';
import { passes, simulateStep, type SimDeps } from '@/lib/selftest/simulate';
import { check, done } from './helpers';

(async () => {
  // Toda casilla vigente del documento está en la Autoprueba, y al revés; «[–]» es obsoleta.
  const documented = [...readFileSync('docs/pruebas-movil.md', 'utf8').matchAll(/^(\d+)\. \[(.)\]/gm)]
    .filter((m) => m[2] !== '–')
    .map((m) => Number(m[1]))
    .sort((x, y) => x - y);
  const ids = ITEMS.map((i) => i.id);
  check(documented.length >= 60 && documented.join() === ids.join(), `la Autoprueba cubre las casillas del documento (${documented.length})`);
  check(GROUPS.flatMap((g) => g.ids).sort((x, y) => x - y).join() === ids.join(), 'cada casilla está en un solo grupo');
  check(ITEMS.every((i) => i.auto || i.manual), 'cada casilla se comprueba de alguna forma');
  const steps = ITEMS.flatMap((i) => parseScript(i.auto?.steps ?? ''));
  check(steps.length >= 15 && steps.every((s) => s.expect), 'cada frase tiene lo esperado');
  const first = parseScript(itemById(60).auto!.steps!)[0];
  check(first?.forbid === 'no tengo acceso' && first.expect === 'respuesta' && first.phrase === '¿Puedes llamar por teléfono?', 'lo prohibido se lee');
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

  const results = [{ title: 'Los 40 comandos básicos de Linux | Blog', url: 'https://a.example', snippet: '' }, { title: 'Guía de la terminal para principiantes', url: 'https://b.example', snippet: '' }];
  check(!listsResults('Los más usados son:\n- ls\n- cd\n- grep, según [1].', results), 'una lista de comandos no es enumerar resultados');
  check(listsResults('1. [1] Una página\n2. [2] Otra', results) && listsResults('Los 40 comandos básicos de Linux y la Guía de la terminal para principiantes.', results), 'enumerar los resultados o sus títulos');
  check(listsResults('Hay listas como [1] "60 comandos" de Tal, [2] «40 comandos» de Cual.', results), 'enumerarlos seguidos en una línea (visto en el móvil)');
  check(!listsResults('Linux es un sistema libre [1] que usan muchos servidores [2].', results), 'citar sin enumerar está bien');
  check(wordHits('para el para', 'Para el.').hits === 2 && wordHits('niño', 'nino').hits === 1, 'palabras oídas');
  check(combine([true, true]) === true && combine([true, null]) === null && combine([null, false]) === false && combine([]) === null, 'junta comprobaciones');

  const state: SelfTestRun = {
    app: 'PyroHorns 0.1.0',
    at: new Date(2026, 10, 29, 9, 0, 0).getTime(),
    voice: 'base',
    auto: { 19: { ok: true, lines: ['0.1.0'] }, 5: { ok: true, lines: ['abriría el Reloj'] }, 12: { ok: false, lines: ['NO seguía cargado'] } },
    manual: { 11: 'ok' },
    custom: [{ ok: false, lines: ['hola → modelo: …'] }],
  };
  check(itemMark(itemById(19), state) === '✓' && itemMark(itemById(12), state) === '✗' && itemMark(itemById(11), state) === '✓', 'marcas: app o a mano');
  check(itemMark(itemById(5), state) === '·' && itemMark(itemById(16), state) === '–', 'falta a mano, o sin comprobar');
  check(itemMark(itemById(5), { ...state, manual: { 5: 'fail' } }) === '✗', 'a mano manda si falla');
  check(summary(state).startsWith('2 bien · 1 fallan') && summary(state).endsWith('1 fallan en tu guion'), 'resumen');
  const report = formatSelfTest(state);
  check(report.includes('✓ 19. Versión instalada') && report.includes('a mano: sin probar') && report.includes('== Tu guion') && report.includes('62. Datos') && report.includes('solo se abrió con 000'), 'informe por casillas');
  const carried = formatSelfTest({ ...state, app: 'PyroHorns 0.1.0 (compilación 220 · abc · 2026-12-02)', manual: { 15: 'ok' }, manualApp: { 15: 'PyroHorns 0.1.0 (compilación 212 · def · 2026-12-01)' } });
  check(carried.includes('a mano: ✓ (marcada en compilación 212)') && !formatSelfTest({ ...state, manual: { 15: 'ok' }, manualApp: { 15: state.app } }).includes('marcada en'), 'una marca de otra compilación lo dice');
  const withNote = formatSelfTest({ ...state, manual: { 11: 'fail' }, notes: { 11: 'no sale el menú\n al escribir @' } });
  check(withNote.includes('qué pasó: no sale el menú al escribir @') && !formatSelfTest({ ...state, manual: { 11: 'ok' }, notes: { 11: 'x' } }).includes('qué pasó'), 'lo que cuenta el usuario va en el informe solo si la casilla falla');
  // Pendientes prioritarios (P69): arriba hasta que el usuario los marca; si se piden de nuevo, vuelven.
  const want = { id: 900, title: 'x', manual: 'haz esto', priority: 230 };
  const at = (n: number) => `PyroHorns 0.1.0 (compilación ${n} · abc · 2026-12-02)`;
  check(isPriorityPending(want, { manual: {} }), 'sin marca: pendiente');
  check(!isPriorityPending(want, { manual: { 900: 'ok' }, manualApp: { 900: at(230) } }), 'marcada en la compilación pedida: ya no');
  check(isPriorityPending(want, { manual: { 900: 'ok' }, manualApp: { 900: at(222) } }), 'marca de antes de lo pedido: vuelve');
  check(isPriorityPending(want, { manual: { 900: 'ok' } }), 'marca antigua sin compilación: vuelve');
  check(isPriorityPending({ ...want, priority: undefined }, { manual: {} }), 'toda casilla a mano sin marcar va arriba, tenga o no prioridad');
  check(isPriorityPending({ ...want, priority: undefined }, { manual: { 900: 'fail' }, manualApp: { 900: at(230) } }), 'una marcada como fallo sigue arriba hasta marcarla bien');
  check(!isPriorityPending({ ...want, priority: undefined }, { manual: { 900: 'ok' } }) && !isPriorityPending({ id: 901, title: 'y', priority: 5 }, { manual: {} }), 'marcada sin prioridad, o sin parte manual: no');
  const before = priorityItems({ manual: {} });
  check(before.some((i) => i.id === 36) && before.some((i) => i.id === 97), 'las casillas esenciales sin marcar salen arriba');
  const after = priorityItems({ manual: { 36: 'ok' }, manualApp: { 36: at(223) } });
  check(!after.some((i) => i.id === 36) && after.some((i) => i.id === 65), 'al marcar una sale de arriba y las demás siguen');
  const top = formatSelfTest({ ...state, manual: {} });
  check(top.indexOf('★ Pendientes prioritarios') < top.indexOf('== Instalación y datos ==') && top.includes('36. Modo voz completo'), 'el informe empieza por los pendientes');
  const everything = Object.fromEntries(ITEMS.filter((i) => i.manual).map((i) => [i.id, 'ok' as const]));
  const builds = Object.fromEntries(Object.keys(everything).map((id) => [id, at(999)]));
  const moved = formatSelfTest({ ...state, manual: everything, manualApp: builds });
  check(!moved.includes('★ Pendientes prioritarios') && moved.includes('36. Modo voz completo'), 'sin pendientes no hay sección y cada una vuelve a su grupo');
  check(priorityItems({ manual: { 65: 'fail' }, manualApp: { 65: at(225) } }).some((i) => i.id === 65), 'la 65 marcada en la 225 se pide de nuevo (cambió en la 227)');
  const order = priorityItems({ manual: {} }).map((i) => i.id);
  const newest = Math.max(...ITEMS.map((i) => i.priority ?? 0));
  check(ITEMS.find((i) => i.id === order[0])?.priority === newest, 'lo pedido más recientemente sale primero');
  check(order.includes(15) && order.includes(1) && !priorityItems({ manual: { 15: 'ok' } }).some((i) => i.id === 15), 'las casillas antiguas sin marcar también salen, hasta que se marcan');
  done();
})();
