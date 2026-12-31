// Integración de T7: botón flotante de salto en el Taller y en el chat general, rueda de modelos en el selector,
// aprobaciones y preguntas del selector en ventanas modales, y orden por capacidad en el salto del chat general.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  buildChatHandoff,
  canTriggerChatRelief,
  chatCapabilityScores,
  jumpIsCloud,
  pickNextChatAgent,
  type ChatReliefCandidate,
} from '../src/lib/chat-relief';
import { MAX_RELIEF_HOPS } from '../src/lib/smo/agent-relief';
import { wheelIndexAt, wheelItemHeight, wheelStep } from '../src/lib/model-wheel';

const read = (p: string) => readFileSync(p, 'utf8');

const candidates: ChatReliefCandidate[] = [
  { id: 'bajo', label: 'Modelo sencillo', provider: 'phone', available: true, scores: { coding: 40, reasoning: 40, tools: 40 } },
  { id: 'alto', label: 'Flint 1.1 Free', provider: 'opencode', available: true, scores: { coding: 95, reasoning: 92, tools: 95 } },
  { id: 'medio', label: 'DeepSeek V4.1 Flash Free', provider: 'openrouter', available: true, scores: { coding: 80, reasoning: 75, tools: 70 } },
  { id: 'sin-cupo', label: 'Sin cupo', provider: 'openrouter', available: false, scores: { coding: 100, reasoning: 100, tools: 100 } },
];

test('el botón flotante existe en el Taller y en el chat general y solo se activa cuando el salto está disponible', () => {
  const btn = read('src/components/relief-button.tsx');
  assert.ok(btn.includes('position: \'absolute\''));
  assert.ok(btn.includes('pointerEvents="box-none"'));
  assert.ok(btn.includes('if (!available) {'));
  assert.ok(btn.includes('jump: () => useAgent.getState().manualRelief(path)'));

  const taller = read('src/app/taller-chat.tsx');
  // Pedido del 2026-12-30: el botón ya no queda fijo; solo flota si se enciende en las opciones.
  assert.ok(taller.includes('{jumpFloating ? <WorkshopReliefButton path={key} inline /> : null}'));
  assert.ok(taller.includes('<AgentOptions change={change} path={key} />'));
  // El reloj del botón no puede vivir en la pantalla del chat: la volvería a dibujar entera cada segundo.
  assert.ok(!taller.includes('useWorkshopRelief('));
  assert.ok(btn.includes('relief.jump()') && btn.includes('if (!busy) return;'));

  const chat = read('src/app/chat.tsx');
  assert.ok(chat.includes('{settings.jumpFloating ? <ReliefButton inline'));
  assert.ok(chat.includes('canTriggerChatRelief('));
  assert.ok(chat.includes('pickNextChatAgent('));
});

test('el salto se activa desde las opciones del agente y el panel del chat, y el botón flotante viene apagado', () => {
  const settings = read('src/store/settings.ts');
  assert.ok(settings.includes('jumpFloating: false,'));
  const opts = read('src/components/agent-options.tsx');
  assert.ok(opts.includes('function JumpNow({ path }: { path: string })'));
  assert.ok(opts.includes('useWorkshopRelief(path)') && opts.includes('relief.jump()'));
  assert.ok(opts.includes('{path ? <JumpNow path={path} /> : null}'));
  assert.ok(opts.includes('<ReliefOptions agent={agent} path={path} />'));
  assert.ok(opts.includes('setJumpFloating('));
  const chat = read('src/app/chat.tsx');
  assert.ok(chat.includes('emoji="🔀"') && chat.includes('if (relief.available) void jump();'));
  assert.ok(chat.includes('setJumpFloating(!settings.jumpFloating)'));
});

test('los botones sobre el cuadro de escribir van en una fila y no se tapan (captura del 2026-12-30)', () => {
  const taller = read('src/app/taller-chat.tsx');
  const chat = read('src/app/chat.tsx');
  for (const src of [taller, chat]) {
    const dock = src.slice(src.indexOf('<ChatDock>'), src.indexOf('</ChatDock>'));
    assert.ok(dock.includes('↓ Ir al final') && dock.includes('Relief'), 'Ir al final y el salto en la misma fila');
  }
  const host = read('src/components/local-preview.tsx');
  assert.ok(host.includes('!current && !docked &&'), 'los «Ver …» no flotan donde hay fila');
  assert.ok(host.includes('useFocusEffect(useCallback(() => useLocalServers.getState().dock(), []))'), 'la fila se anuncia solo mientras está a la vista');
  const btn = read('src/components/relief-button.tsx');
  assert.ok(btn.includes("inline ? { alignItems: 'flex-end', gap: 6 } : { position: 'absolute'"), 'en la fila, el salto no flota');
});

test('R10: las aprobaciones del agente se presentan en ventana con opciones, no como botones en el chat', () => {
  const taller = read('src/app/taller-chat.tsx');
  assert.ok(taller.includes('<AgentQuestionModal'));
  assert.ok(taller.includes("options={[{ id: 'allow', label: 'Permitir' }, { id: 'deny', label: 'No' }]}"));
  // La fila de herramienta ya no pinta «Permitir» / «No» dentro de la conversación.
  const row = taller.slice(taller.indexOf('function Row('), taller.indexOf('export default'));
  assert.ok(!row.includes('label="Permitir"'));
  assert.ok(!row.includes('label="No"'));
});

test('R6, R7 y R11: el selector muestra una rueda con flechas arriba/abajo y una ventana para configurarlo', () => {
  const picker = read('src/components/agent-picker.tsx');
  assert.ok(picker.includes('<ModelWheelPicker'));
  assert.ok(picker.includes('sortModelsByCapability('));
  assert.ok(picker.includes('<AutoSelectorConfigModal'));
  assert.ok(picker.includes('s.setAutoSelector({ mode, providers })'));

  const wheel = read('src/components/model-wheel.tsx');
  assert.ok(wheel.includes('snapToInterval={item}'));
  assert.ok(wheel.includes('scrollTo({ y:'));
  // Como las fechas: girar con el dedo elige la del centro; las flechas pasan a la anterior o la siguiente.
  assert.ok(wheel.includes('onMomentumScrollEnd={settle}') && wheel.includes('onScrollBeginDrag'));
  assert.ok(wheel.includes("accessibilityLabel=\"Modelo anterior\"") && wheel.includes("accessibilityLabel=\"Modelo siguiente\""));
  // También en el Taller (la lista larga de la captura del 2026-12-28), no solo en el chat general. P072 (decisión B): ahora el
  // Taller usa ModelGroupPicker, que con ≤ 8 modelos cae en esta misma rueda y con más muestra el desplegable por grupos.
  const opts = read('src/components/agent-options.tsx');
  assert.ok(opts.includes('<ModelGroupPicker title="" options={models}'));
  assert.ok(!opts.includes('<Rows values={models}'));
  const group = read('src/components/model-group-picker.tsx');
  assert.ok(group.includes('options.length <= WHEEL_MAX') && group.includes('<ModelWheelPicker'));
  const settings = read('src/store/settings.ts');
  assert.ok(settings.includes('autoSelector: { mode: \'auto\''));
});

test('R1 y R5: el botón del chat general respeta turno en curso, ausencia de pedido y el máximo de 3 saltos', () => {
  assert.equal(canTriggerChatRelief({ busy: true, hops: 0, limitHit: false, hasRequest: true }).available, false);
  assert.equal(canTriggerChatRelief({ busy: false, hops: 0, limitHit: true, hasRequest: false }).available, false);
  assert.equal(canTriggerChatRelief({ busy: false, hops: MAX_RELIEF_HOPS, limitHit: true, hasRequest: true }).available, false);
  assert.equal(canTriggerChatRelief({ busy: false, hops: 1, limitHit: true, hasRequest: true }).available, true);
});

test('R2 y R9: el salto del chat general elige por capacidad y luego disponibilidad, sin repetir excluidos', () => {
  const first = pickNextChatAgent(candidates, [], 0);
  assert.equal(first.picked?.id, 'alto');
  const second = pickNextChatAgent(candidates, ['alto'], 1);
  assert.equal(second.picked?.id, 'medio');
  assert.ok(second.skipped?.includes('alto'));
  assert.equal(pickNextChatAgent(candidates, ['alto', 'medio'], 2).picked?.id, 'bajo');
  assert.equal(pickNextChatAgent(candidates, ['alto', 'medio', 'bajo'], 3).available, false);
  assert.equal(pickNextChatAgent(candidates, [], MAX_RELIEF_HOPS).available, false);
});

test('R3: el traspaso del chat general lleva pedido pendiente, pasos y último mensaje', () => {
  const msg = buildChatHandoff({
    from: 'Flint 1.1 Free',
    request: 'Preparar el informe de ejemplo',
    work: { steps: ['Bash: npm test', 'Edit: src/a.ts'], files: ['src/a.ts'], lastText: 'Falta la última prueba' },
  });
  assert.ok(msg.includes('Preparar el informe de ejemplo'));
  assert.ok(msg.includes('Bash: npm test'));
  assert.ok(msg.includes('Edit: src/a.ts'));
  assert.ok(msg.includes('Falta la última prueba'));
});

test('la puntuación de capacidad refleja razonamiento, herramientas y contexto', () => {
  const plain = chatCapabilityScores({});
  const strong = chatCapabilityScores({ thinking: true, tools: true, defaultCtx: 65536, role: 'Flint coder' });
  assert.ok(strong.coding > plain.coding);
  assert.ok(strong.reasoning > plain.reasoning);
  assert.ok(strong.tools > plain.tools);
});

test('el salto del chat va por la nube solo si el modelo elegido es de la nube (un OpenCode local no)', () => {
  const nube = [{ id: 'opencode:big-pickle' }, { id: 'openrouter:modelo-de-ejemplo' }];
  assert.equal(jumpIsCloud('opencode:big-pickle', nube), true);
  assert.equal(jumpIsCloud('opencode-local:modelo-de-ejemplo', nube), false);
  const chat = read('src/app/chat.tsx');
  assert.ok(chat.includes('cloud: jumpIsCloud(chosen.id, CLOUD_MODELS)'));
  assert.ok(!chat.includes('cloud: CLOUD_COMPANIES.some((c) => c.id === chosen.provider)'));
});

test('R7: la rueda elige la fila del centro y las flechas no se salen de la lista', () => {
  const opts = [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }];
  assert.equal(wheelIndexAt(0, 46, 3), 0);
  assert.equal(wheelIndexAt(46 * 1.4, 46, 3), 1);
  assert.equal(wheelIndexAt(9999, 46, 3), 2);
  assert.equal(wheelIndexAt(-30, 46, 3), 0);
  assert.equal(wheelIndexAt(0, 46, 0), -1);
  assert.equal(wheelStep(opts, 'b', 1)?.id, 'c');
  assert.equal(wheelStep(opts, 'c', 1)?.id, 'c');
  assert.equal(wheelStep(opts, 'a', -1)?.id, 'a');
  assert.equal(wheelStep(opts, null, 1)?.id, 'a');
  assert.equal(wheelStep(opts, null, -1)?.id, 'c');
  assert.equal(wheelStep([], 'a', 1), undefined);
  // Con letra grande la fila crece y el nombre y su pista no se cortan.
  assert.equal(wheelItemHeight(1, 1), 46);
  assert.ok(wheelItemHeight(1.3, 1.2) > 70);
  assert.equal(wheelItemHeight(0.8, 1), 44);
});
