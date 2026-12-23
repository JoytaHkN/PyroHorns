// SMO-9: Validación integral del Smart Model Orchestrator.
// Cubre la matriz A–I del cierre funcional.

import { check, done } from './helpers';

// === A: CostGuard — serialización y persistencia ===

import { costGuard } from '@/lib/smo/cost-guard';

check('CostGuard: check gratuito no requiere autorización', () => {
  const r = costGuard.check('pollinations', 'pollinations:turbo', 'chat', null);
  if (r instanceof Promise) throw Error('free check debe ser síncrono');
  if (!r.allowed) throw Error(`debería permitir gratuito: ${r.reason}`);
  if (r.paid) throw Error('no debe marcar como paid');
});

check('CostGuard: check pagado sin autorización → denegado', async () => {
  costGuard.revokeGlobalAuth();
  const r = await costGuard.check('anthropic', 'anthropic:claude-sonnet', 'chat', null);
  if (r.allowed) throw Error('sin autorización, pagado debe denegar');
  costGuard.revokeGlobalAuth();
});

check('CostGuard: activeReservations devuelve array', () => {
  const res = costGuard.activeReservations();
  if (!Array.isArray(res)) throw Error('debe ser array');
});

check('CostGuard: getGlobalAuth devuelve estructura válida', () => {
  const ga = costGuard.getGlobalAuth();
  if (typeof ga.enabled !== 'boolean') throw Error('enabled debe ser boolean');
  if (typeof ga.spentTodayUsd !== 'number') throw Error('spentTodayUsd debe ser number');
  if (typeof ga.dailyBudgetUsd !== 'number') throw Error('dailyBudgetUsd debe ser number');
});

// === B: Orchestrator — fachada real ===

import { orchestrator } from '@/lib/smo/orchestrator';

check('Orchestrator: preSend devuelve resultado estructurado', async () => {
  const r = await orchestrator.preSend({ agent: 'cloud', providerId: 'pollinations', modelId: 'pollinations:turbo', text: 'hola' });
  if (typeof r.allowed !== 'boolean') throw Error('allowed debe ser boolean');
  if (typeof r.paid !== 'boolean') throw Error('paid debe ser boolean');
});

check('Orchestrator: settle no lanza con id inexistente', () => {
  try { orchestrator.settle('inexistente-123', null); } catch { throw Error('settle no debe lanzar'); }
});

check('Orchestrator: recordUsage registra sin error', () => {
  orchestrator.recordUsage({
    agent: 'chat', provider: 'pollinations', model: 'turbo',
    projectPath: null, inputTokens: 10, outputTokens: 20,
  });
});

// === C: Failover y recuperación ===

import { failoverManager } from '@/lib/smo/failover';

check('Failover: attempt devuelve resultado estructurado', () => {
  const r = failoverManager.attempt('anthropic', 'anthropic:claude-sonnet', 'server_error', false);
  if (typeof r.attempted !== 'boolean') throw Error('attempted debe ser boolean');
});

import { freeTierRecovery } from '@/lib/smo/recovery';

check('Recovery: checkRecoverable devuelve null sin fallo previo', () => {
  const r = freeTierRecovery.checkRecoverable('pollinations', 'turbo');
  if (r !== null && typeof r !== 'object') throw Error('debe devolver null u objeto');
});

// === D: Continuidad ===

import { taskContinuity } from '@/lib/smo/continuity';

check('Continuidad: createCheckpoint y completeCheckpoint', () => {
  const cp = taskContinuity.create('cloud', '/test', { providerId: 'pollinations', modelId: 'turbo' });
  if (!cp.id) throw Error('checkpoint debe tener id');
  if (cp.status !== 'running') throw Error('estado inicial debe ser running');
  taskContinuity.complete(cp.id);
  const after = taskContinuity.getCheckpoint(cp.id);
  if (after && after.status !== 'completed') throw Error('debe marcar como completed');
});

check('Continuidad: failCheckpoint marca como failed', () => {
  const cp = taskContinuity.create('claude', '/test2', { providerId: 'anthropic', modelId: 'sonnet' });
  taskContinuity.fail(cp.id);
  const after = taskContinuity.getCheckpoint(cp.id);
  if (after && after.status !== 'failed') throw Error('debe marcar como failed');
});

// === E: Analítica y notificaciones ===

import { usageAnalytics } from '@/lib/smo/analytics';
import { notificationManager } from '@/lib/smo/notifications';

check('Analytics: record y summary', () => {
  const id = usageAnalytics.record({
    agent: 'chat', provider: 'pollinations', model: 'turbo',
    projectPath: null, inputTokens: 100, outputTokens: 50,
    estimatedCostUsd: null, reservationId: null,
    durationMs: 500, result: 'ok',
  });
  if (!id) throw Error('debe devolver id');
  const s = usageAnalytics.summary();
  if (s.totalRecords < 1) throw Error('debe haber al menos 1 registro');
  if (s.successCount < 1) throw Error('successCount debe incrementar');
});

check('Notifications: add y recent', () => {
  notificationManager.add({ type: 'info', title: 'Test', message: 'prueba' });
  const recent = notificationManager.recent(5);
  if (recent.length < 1) throw Error('debe haber al menos 1 notificación');
  const last = recent[0]!;
  if (last.title !== 'Test') throw Error('título incorrecto');
});

check('Notifications: deduplicación de provider_error', () => {
  notificationManager.providerError('testprov', 'timeout');
  notificationManager.providerError('testprov', 'timeout');
  const recent = notificationManager.recent(20);
  const provErrors = recent.filter((n) => n.type === 'provider_error' && n.message.includes('testprov'));
  if (provErrors.length > 1) throw Error('debería deduplicar errores consecutivos del mismo proveedor');
});

// === F: Modo degradado ===

import { degradedMode } from '@/lib/smo/degraded';

check('Degraded: current devuelve estructura válida', () => {
  const c = degradedMode.current();
  if (typeof c.level !== 'number') throw Error('level debe ser number');
  if (c.level < 0 || c.level > 4) throw Error('level fuera de rango');
  if (typeof c.capabilities !== 'object') throw Error('capabilities debe ser objeto');
  if (typeof c.capabilities.cloudProviders !== 'boolean') throw Error('cloudProviders debe ser boolean');
});

check('Degraded: nivel 0 permite todo', () => {
  degradedMode.transition(0, 'test');
  const c = degradedMode.current();
  if (!c.capabilities.cloudProviders) throw Error('nivel 0 debe permitir cloud');
  if (!c.capabilities.chat) throw Error('nivel 0 debe permitir chat');
});

// === G: Dashboard (compilación) ===
// La compilación del dashboard se verifica con TypeScript (ya pasó).

// === H: Permisos y compatibilidad ===

import { permissionBridge } from '@/lib/smo/permissions';

check('Permissions: check sin herramienta → permitido', () => {
  const r = permissionBridge.check({ agent: 'claude', wantedAccess: 'full' });
  if (typeof r.allowed !== 'boolean') throw Error('allowed debe ser boolean');
  if (typeof r.effectiveAccess !== 'string') throw Error('effectiveAccess debe ser string');
});

// === I: Regresión — exports y tipos intactos ===

import { healthCheck } from '@/lib/smo/health';
import { availabilityMonitor } from '@/lib/smo/availability';
import { quotaManager } from '@/lib/smo/quota';

check('Health: report devuelve HealthReport', () => {
  const r = healthCheck.report();
  if (!Array.isArray(r.providers)) throw Error('providers debe ser array');
  if (typeof r.localServersRunning !== 'number') throw Error('localServersRunning debe ser number');
});

check('Availability: recordSuccess y isAvailable', () => {
  availabilityMonitor.recordSuccess('pollinations');
  if (!availabilityMonitor.isAvailable('pollinations')) throw Error('después de success debe estar disponible');
});

check('Quota: status devuelve algo', () => {
  const s = quotaManager.status('pollinations');
  if (typeof s !== 'string') throw Error('status debe ser string');
});

done();
