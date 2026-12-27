// SMO-9: Validación integral del Smart Model Orchestrator.
// Reescrito con la firma real de check(condition, message).

import { check, done } from './helpers';

// === A: CostGuard — estructura y reservas ===

import { costGuard } from '@/lib/smo/cost-guard';

const ga = costGuard.getGlobalAuth();
check(typeof ga.enabled === 'boolean', 'CostGuard: getGlobalAuth().enabled es boolean');
check(typeof ga.spentTodayUsd === 'number', 'CostGuard: getGlobalAuth().spentTodayUsd es number');
check(typeof ga.dailyBudgetUsd === 'number', 'CostGuard: getGlobalAuth().dailyBudgetUsd es number');

const reservas = costGuard.activeReservations();
check(Array.isArray(reservas), 'CostGuard: activeReservations devuelve array');

// === B: Orchestrator — fachada ===

import { orchestrator } from '@/lib/smo/orchestrator';

check(typeof orchestrator.preSend === 'function', 'Orchestrator: preSend es función');
check(typeof orchestrator.settle === 'function', 'Orchestrator: settle es función');
check(typeof orchestrator.recordUsage === 'function', 'Orchestrator: recordUsage es función');
check(typeof orchestrator.onExecutionError === 'function', 'Orchestrator: onExecutionError es función');

// settle con id inexistente no debe lanzar
let settleOk = true;
try { orchestrator.settle('inexistente-123', null); } catch { settleOk = false; }
check(settleOk, 'Orchestrator: settle no lanza con id inexistente');

// recordUsage no lanza
let usageOk = true;
try {
  orchestrator.recordUsage({
    agent: 'chat', provider: 'pollinations', model: 'turbo',
    projectPath: undefined, inputTokens: 10, outputTokens: 20,
  });
} catch { usageOk = false; }
check(usageOk, 'Orchestrator: recordUsage registra sin error');

// === C: Failover ===

import { failoverManager } from '@/lib/smo/failover';

const foResult = failoverManager.attempt('anthropic', 'anthropic:claude-sonnet', 'server_error');
check(typeof foResult.found === 'boolean', 'Failover: attempt().found es boolean');
check(typeof foResult.reason === 'string', 'Failover: attempt().reason es string');
check(typeof foResult.requiresAuth === 'boolean', 'Failover: attempt().requiresAuth es boolean');
const foCloud = failoverManager.attempt('openrouter', 'openrouter:x', 'rate_limit', { excludeProviders: ['pollinations'], cloudOnly: true, estimatedContext: 10000, strict: true });
check(!foCloud.alternative || (foCloud.alternative.provider !== 'pollinations' && foCloud.alternative.provider !== 'local' && foCloud.alternative.provider !== 'mipc'), 'Failover nube: excluye Pollinations y modelos locales/Mi PC');
import { classifyHttpError } from '@/lib/smo/quota';
check(classifyHttpError(413) === 'payload_too_large', 'Quota: 413 se clasifica como payload_too_large');

// === D: Recovery ===

import { freeTierRecovery } from '@/lib/smo/recovery';

const recov = freeTierRecovery.checkRecoverable('pollinations', 'turbo');
check(recov === null || typeof recov === 'object', 'Recovery: checkRecoverable devuelve null u objeto');

// === E: Continuidad — checkpoints ===

import { taskContinuity } from '@/lib/smo/continuity';

const cp1 = taskContinuity.createCheckpoint({
  agent: 'cloud', provider: 'pollinations', model: 'turbo', projectPath: '/test',
});
check(typeof cp1.id === 'string' && cp1.id.length > 0, 'Continuidad: checkpoint tiene id');
check(cp1.status === 'running', 'Continuidad: estado inicial es running');

taskContinuity.complete(cp1.id);
const cp1After = taskContinuity.get(cp1.id);
check(cp1After !== null && cp1After.status === 'completed', 'Continuidad: complete marca como completed');

const cp2 = taskContinuity.createCheckpoint({
  agent: 'claude', provider: 'anthropic', model: 'sonnet', projectPath: '/test2',
});
taskContinuity.fail(cp2.id);
const cp2After = taskContinuity.get(cp2.id);
check(cp2After !== null && cp2After.status === 'failed', 'Continuidad: fail marca como failed');

const cp3 = taskContinuity.createCheckpoint({
  agent: 'cloud', provider: 'pollinations', model: 'turbo', projectPath: '/test3',
});
taskContinuity.interrupt(cp3.id);
const cp3After = taskContinuity.get(cp3.id);
check(cp3After !== null && cp3After.status === 'interrupted', 'Continuidad: interrupt marca como interrupted');

const recovery = taskContinuity.recoveryInfo(cp3.id);
check(recovery !== null, 'Continuidad: recoveryInfo devuelve info para checkpoint interrupted');
check(recovery !== null && typeof recovery.resumeStrategy === 'string', 'Continuidad: recoveryInfo tiene resumeStrategy');

taskContinuity.recordOperation(cp1.id, 'test-op');
check(taskContinuity.hasOperation(cp1.id, 'test-op'), 'Continuidad: recordOperation y hasOperation funcionan');

const interrupted = taskContinuity.interrupted();
check(Array.isArray(interrupted), 'Continuidad: interrupted() devuelve array');

// === F: Analítica ===

import { usageAnalytics } from '@/lib/smo/analytics';

const recordId = usageAnalytics.record({
  agent: 'chat', provider: 'pollinations', model: 'turbo',
  projectPath: null, inputTokens: 100, outputTokens: 50,
  estimatedCostUsd: null, reservationId: null,
  durationMs: 500, result: 'ok',
});
check(typeof recordId === 'string' && recordId.length > 0, 'Analytics: record devuelve id');

const summary = usageAnalytics.summary();
check(summary.totalRecords >= 1, 'Analytics: summary tiene al menos 1 registro');
check(summary.successCount >= 1, 'Analytics: successCount incrementa');

// === G: Notificaciones ===

import { notificationManager } from '@/lib/smo/notifications';

notificationManager.providerError('testprov', 'timeout');
const recent = notificationManager.recent(20);
check(recent.length >= 1, 'Notifications: providerError genera notificación');

notificationManager.providerError('testprov', 'timeout');
const recent2 = notificationManager.recent(20);
const provErrors = recent2.filter((n) => n.type === 'provider_error' && n.message.includes('testprov'));
check(provErrors.length <= 1, 'Notifications: deduplicación de errores consecutivos');

// === H: Modo degradado ===

import { degradedMode } from '@/lib/smo/degraded';

const deg = degradedMode.current();
check(typeof deg.level === 'number' && deg.level >= 0 && deg.level <= 4, 'Degraded: level en rango 0-4');
check(typeof deg.capabilities === 'object', 'Degraded: capabilities es objeto');
check(typeof deg.capabilities.cloudProviders === 'boolean', 'Degraded: cloudProviders es boolean');

degradedMode.transition(0, 'test');
const deg0 = degradedMode.current();
check(deg0.capabilities.cloudProviders === true, 'Degraded: nivel 0 permite cloud');
check(deg0.capabilities.chat === true, 'Degraded: nivel 0 permite chat');

// === I: Permisos ===

import { permissionBridge } from '@/lib/smo/permissions';

const perm = permissionBridge.check({ agent: 'claude', wantedAccess: 'full' });
check(typeof perm.allowed === 'boolean', 'Permissions: check().allowed es boolean');
check(typeof perm.effectiveAccess === 'string', 'Permissions: check().effectiveAccess es string');

// === J: Health y Availability ===

import { healthCheck } from '@/lib/smo/health';
import { availabilityMonitor } from '@/lib/smo/availability';

const report = healthCheck.report();
check(Array.isArray(report.providers), 'Health: report.providers es array');
check(typeof report.localServersRunning === 'number', 'Health: localServersRunning es number');

availabilityMonitor.recordSuccess('pollinations');
check(availabilityMonitor.isAvailable('pollinations'), 'Availability: tras success, disponible');

// === K: Quota ===

import { quotaManager } from '@/lib/smo/quota';

const quota = quotaManager.get('pollinations');
check(typeof quota.status === 'string', 'Quota: get().status es string');
check(quota.status === 'available' || quota.status === 'unknown' || quota.status === 'limited' || quota.status === 'exhausted', 'Quota: status es un valor válido');

// === L: Supervisión preventiva de cuota ===

const defaultThresholds = quotaManager.getThresholds();
check(defaultThresholds.warning === 80, 'Quota: umbral warning por defecto es 80');
check(defaultThresholds.critical === 95, 'Quota: umbral critical por defecto es 95');

quotaManager.recordClaudePercent(50, null);
check(quotaManager.usagePercent('anthropic') === 50, 'Quota: usagePercent refleja 50%');
check(quotaManager.alertLevel('anthropic') === 'none', 'Quota: 50% es none');

quotaManager.recordClaudePercent(85, null);
check(quotaManager.alertLevel('anthropic') === 'warning', 'Quota: 85% es warning');

quotaManager.recordClaudePercent(96, null);
check(quotaManager.alertLevel('anthropic') === 'critical', 'Quota: 96% es critical');

quotaManager.recordClaudePercent(100, null);
check(quotaManager.alertLevel('anthropic') === 'exhausted', 'Quota: 100% es exhausted');

quotaManager.clear('anthropic');

// === I: TransferManager — preparar, seleccionar, ejecutar, completar ===

import { transferManager } from '@/lib/smo/transfer';

const pkg = transferManager.prepare({
  reason: 'quota_critical',
  fromAgent: 'claude',
  projectPath: '/test',
  context: { taskDescription: 'prueba', operationsCompleted: ['op1'] },
});
check(pkg.id.startsWith('xfer_'), 'Transfer: prepare devuelve id con prefijo xfer_');
check(pkg.status === 'preparing', 'Transfer: prepare pone status preparing');
check(pkg.fromAgent === 'claude', 'Transfer: prepare conserva fromAgent');
check(pkg.context.taskDescription === 'prueba', 'Transfer: prepare conserva contexto');
check(pkg.context.operationsCompleted.length === 1, 'Transfer: prepare conserva operationsCompleted');
check(pkg.toAgent === null, 'Transfer: prepare sin toAgent inicialmente');

const candidates = transferManager.findCandidates('claude');
check(Array.isArray(candidates), 'Transfer: findCandidates devuelve array');
check(candidates.length > 0, 'Transfer: findCandidates tiene candidatos');
check(!candidates.find((c) => c.agent === 'claude'), 'Transfer: findCandidates excluye agente origen');
check(candidates[0]!.score >= candidates[candidates.length - 1]!.score, 'Transfer: candidatos ordenados por score');

const target = transferManager.selectTarget(pkg.id);
check(target !== null, 'Transfer: selectTarget elige un agente');
check(pkg.status === 'ready', 'Transfer: selectTarget pone status ready');
check(pkg.toAgent === target, 'Transfer: selectTarget asigna toAgent');

check(transferManager.execute(pkg.id) === true, 'Transfer: execute retorna true');
check(pkg.status === 'executing', 'Transfer: execute pone status executing');

transferManager.complete(pkg.id);
check(pkg.status === 'completed', 'Transfer: complete pone status completed');
check(pkg.completedAt !== null, 'Transfer: complete asigna completedAt');

check(transferManager.active().length === 0, 'Transfer: active no incluye completadas');
check(transferManager.history().length >= 1, 'Transfer: history incluye la transferencia');

const pkg2 = transferManager.prepare({ reason: 'execution_error', fromAgent: 'dsh', projectPath: null });
transferManager.cancel(pkg2.id);
check(pkg2.status === 'cancelled', 'Transfer: cancel pone status cancelled');

check(transferManager.execute(pkg2.id) === false, 'Transfer: execute de cancelada retorna false');

// === J: ContinuityFs — carga sin filesystem real ===

import { continuityFs } from '@/lib/smo/continuity-fs';

check(typeof continuityFs.saveCheckpoint === 'function', 'ContinuityFs: saveCheckpoint existe');
check(typeof continuityFs.saveTransfer === 'function', 'ContinuityFs: saveTransfer existe');
check(typeof continuityFs.hasGit === 'function', 'ContinuityFs: hasGit existe');

const loadedCp = await continuityFs.loadCheckpoints('/nonexistent');
check(Array.isArray(loadedCp) && loadedCp.length === 0, 'ContinuityFs: loadCheckpoints sin FS devuelve []');

const loadedXfer = await continuityFs.loadTransfers('/nonexistent');
check(Array.isArray(loadedXfer) && loadedXfer.length === 0, 'ContinuityFs: loadTransfers sin FS devuelve []');

check(continuityFs.hasGit('/nonexistent') === false, 'ContinuityFs: hasGit sin directorio devuelve false');

// === K: Continuity restoreFromFs ===

const restoredCp = await taskContinuity.restoreFromFs('/nonexistent');
check(Array.isArray(restoredCp) && restoredCp.length === 0, 'Continuity: restoreFromFs sin FS devuelve []');

const restoredXfer = await transferManager.restoreFromFs('/nonexistent');
check(Array.isArray(restoredXfer) && restoredXfer.length === 0, 'Transfer: restoreFromFs sin FS devuelve []');

// Regresión: sin ventanas de cuota no es «available»; 3 errores seguidos la dejan «limited».
quotaManager.clear('prov-sin-datos');
quotaManager.recordSuccess('prov-sin-datos');
check(quotaManager.get('prov-sin-datos').status === 'unknown', 'Quota: sin ventanas el estado es unknown');
for (let i = 0; i < 3; i++) quotaManager.recordError('prov-sin-datos', 500);
check(quotaManager.get('prov-sin-datos').status === 'limited', 'Quota: 3 errores seguidos dejan limited');
quotaManager.clear('prov-sin-datos');

// Regresión: tras bajar a «none» la alerta de aviso vuelve a poder emitirse.
let avisos = 0;
const offAvisos = notificationManager.onNotification(() => { avisos++; });
quotaManager.recordClaudePercent(85, null);
const tras1 = avisos;
quotaManager.recordClaudePercent(10, null);
quotaManager.recordClaudePercent(85, null);
check(avisos === tras1 + 1, 'Quota: el aviso se rearma tras volver a none');
offAvisos();

// Regresión: el nivel 2 («solo gratuitos») conserva la nube gratuita; los niveles 3 y 4 no.
check(degradedMode.capabilitiesFor(2).cloudProviders === true, 'Degraded: nivel 2 permite nube gratuita');
check(degradedMode.capabilitiesFor(3).cloudProviders === false, 'Degraded: nivel 3 sin nube');

// Regresión: las cabeceras de una respuesta fallida no borran el contador de errores.
quotaManager.clear('prov-cab');
for (let i = 0; i < 3; i++) {
  quotaManager.updateFromHeaders('prov-cab', {});
  quotaManager.recordError('prov-cab', 500);
}
check(quotaManager.get('prov-cab').consecutiveErrors === 3, 'Quota: updateFromHeaders conserva consecutiveErrors');
quotaManager.updateFromHeaders('prov-cab', { 'x-ratelimit-limit-requests': '100', 'x-ratelimit-remaining-requests': '10' });
check(quotaManager.usagePercent('prov-cab') === 90, 'Quota: lee cabeceras x-ratelimit-*-requests');
quotaManager.clear('prov-cab');

import { headersToRecord } from '@/providers/cloud';
const hdrs = new Headers({ 'X-RateLimit-Limit-Requests': '50' });
check(headersToRecord(hdrs)['x-ratelimit-limit-requests'] === '50', 'Cloud: Headers reales pasan a diccionario en minúsculas');
check(headersToRecord({ 'Retry-After': '3' })['retry-after'] === '3', 'Cloud: un diccionario también se normaliza');

// Regresión: un agente con la cuota de su proveedor agotada no se ofrece como destino de transferencia.
quotaManager.recordClaudePercent(100, null);
check(transferManager.findCandidates('codex').find((c) => c.agent === 'claude')?.quotaOk === false, 'Transfer: claude con cuota agotada no es destino válido');
quotaManager.clear('anthropic');
check(transferManager.findCandidates('codex').find((c) => c.agent === 'claude')?.quotaOk === true, 'Transfer: claude vuelve a ser válido al restablecerse');

// Regresión: las reservas gratuitas no se acumulan. Cada mensaje del chat reserva, liquida con `null` y no debe dejar rastro pendiente.
import { MAX_FINISHED_RESERVATIONS } from '@/lib/smo/cost-guard';
const freeIds: string[] = [];
for (let n = 0; n < MAX_FINISHED_RESERVATIONS + 50; n++) {
  const d = await costGuard.check('lfm3-1.7b', 'local', 'per_operation', {});
  if (d.allowed) {
    freeIds.push(d.reservationId);
    costGuard.settle(d.reservationId, null);
  }
}
check(freeIds.length === MAX_FINISHED_RESERVATIONS + 50, 'CostGuard: el modelo local gratuito siempre se permite');
check(costGuard.getReservation(freeIds.at(-1)!)?.status === 'settled', 'CostGuard: liquidar una reserva gratuita con null la deja settled, no pendiente');
check(costGuard.activeReservations().every((r) => r.authId !== 'free'), 'CostGuard: ninguna reserva gratuita queda activa o pendiente');
check(costGuard.getReservation(freeIds[0]!) === null && costGuard.getReservation(freeIds.at(-1)!) !== null, 'CostGuard: se descartan las reservas cerradas más antiguas y se conservan las recientes');

done();
