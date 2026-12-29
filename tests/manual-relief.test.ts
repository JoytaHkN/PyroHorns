import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildManualHandoff, canTriggerManualRelief, pickManualRelief } from '../src/lib/manual-relief';
import { MAX_RELIEF_HOPS } from '../src/lib/smo/agent-relief';

test('manual relief no se dispara mientras el agente trabaja sin límite', () => {
  const res = canTriggerManualRelief({ busy: true, hops: 0, limitHit: false });
  assert.equal(res.available, false);
  assert.ok(res.reason?.includes('sigue trabajando'));
});

test('manual relief no se dispara si ya se alcanzaron 3 saltos', () => {
  const res = canTriggerManualRelief({ busy: false, hops: MAX_RELIEF_HOPS, limitHit: true });
  assert.equal(res.available, false);
  assert.ok(res.reason?.includes('3'));
});

test('manual relief está disponible cuando hay límite y menos de 3 saltos', () => {
  const res = canTriggerManualRelief({ busy: false, hops: 1, limitHit: true });
  assert.equal(res.available, true);
  assert.equal(res.reason, undefined);
});

test('pickManualRelief elige el siguiente agente listo sin repetir excluidos', async () => {
  const pick = await pickManualRelief(['codex', 'agy', 'opencode'], ['codex'], async (agent) => ({
    agent,
    ready: agent === 'opencode',
    cost: 'free',
    quotaOk: true,
    modelLabel: 'modelo-prueba',
  }));
  assert.equal(pick.choice?.agent, 'opencode');
  assert.equal(pick.skipped.some((s) => s.agent === 'codex'), false);
});

test('buildManualHandoff conserva el pedido pendiente y la carpeta', () => {
  const msg = buildManualHandoff({
    from: 'Codex',
    request: 'Arreglar prueba unitaria',
    work: { steps: ['leer archivo'], files: [], lastText: 'Revisé el módulo' },
    project: '/workspace/proyecto-ejemplo',
  });
  assert.ok(msg.includes('Arreglar prueba unitaria'));
  assert.ok(msg.includes('/workspace/proyecto-ejemplo'));
  assert.ok(msg.includes('Revisé el módulo'));
});
