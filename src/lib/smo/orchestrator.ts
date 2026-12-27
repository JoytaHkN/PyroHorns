// SMO-7: Orchestrator — fachada principal del Smart Model Orchestrator.
// Coordina todos los componentes sin duplicar lógica.
// No reescribe store/agent.ts; se integra como capa superior.
// Usado por engine.ts (Chat) y store/agent.ts (Taller).

import type { ErrorCategory } from './types';
import type { WorkshopAgent } from '../../store/agent';
import { smartRouter } from './router';
import { costGuard } from './cost-guard';
import { failoverManager, type FailoverOptions, type FailoverResult } from './failover';
import { freeTierRecovery, type RecoveryCandidate } from './recovery';
import { healthCheck, type HealthLevel, type HealthReport } from './health';
import { degradedMode } from './degraded';
import { notificationManager } from './notifications';
import { usageAnalytics } from './analytics';
import { availabilityMonitor } from './availability';
import { taskContinuity, type TaskCheckpoint } from './continuity';
import { permissionBridge } from './permissions';
import { quotaManager } from './quota';
import { transferManager, type TransferPackage } from './transfer';
import { useSmoConfig } from '../../store/smo-config';

const fsRestored = new Set<string>();

// --- Pre-send: selección + autorización ---

export interface PreSendRequest {
  text: string;
  context: 'chat' | 'workshop';
  agent: WorkshopAgent | 'chat';
  projectPath?: string;
  fixedProvider?: string;
  fixedModel?: string;
}

export interface PreSendResult {
  allowed: boolean;
  reservationId: string | null;
  providerId: string | null;
  modelId: string | null;
  reason: string | null;
  paid: boolean;
}

export const orchestrator = {
  /** Pre-send: selección de modelo + CostGuard. Devuelve la autorización y reserva. */
  async preSend(req: PreSendRequest): Promise<PreSendResult> {
    // 1. Si es un agente del Taller, comprobar permisos de Fase 4
    if (req.agent !== 'chat') {
      const perm = permissionBridge.check({ agent: req.agent });
      if (!perm.allowed) {
        return { allowed: false, reservationId: null, providerId: null, modelId: null, reason: perm.reason, paid: false };
      }
    }

    // 1b. Modo degradado: si cloud no está permitido, bloquear.
    if (!degradedMode.current().capabilities.cloudProviders) {
      return { allowed: false, reservationId: null, providerId: null, modelId: null, reason: `Modo degradado (nivel ${degradedMode.current().level}): proveedores en la nube no disponibles.`, paid: false };
    }

    // 2. Si hay proveedor/modelo fijado, usarlos directamente
    let providerId = req.fixedProvider ?? null;
    let modelId = req.fixedModel ? `${req.fixedProvider ?? ''}:${req.fixedModel}` : null;

    // 2b. Recuperación gratuita: si el proveedor fijado no es gratuito, comprobar si hay uno gratuito recuperado.
    if (providerId && modelId) {
      const candidate = freeTierRecovery.checkRecoverable(providerId, modelId);
      if (candidate) {
        freeTierRecovery.applyRecovery(candidate, providerId, modelId);
        notificationManager.recovery(candidate.providerId, candidate.modelName);
        providerId = candidate.providerId;
        modelId = candidate.modelId;
      }
    }

    // 3. Si no, usar SmartRouter.suggest() (síncrono, no hace comprobaciones async)
    if (!providerId || !modelId) {
      const agentForRouter: WorkshopAgent = req.agent === 'chat' ? 'cloud' : req.agent;
      const suggestion = smartRouter.suggest(req.text, agentForRouter);
      if (suggestion && !suggestion.paid) {
        providerId = suggestion.providerId;
        modelId = `${suggestion.providerId}:${suggestion.apiModel}`;
      }
    }

    if (!providerId || !modelId) {
      return { allowed: false, reservationId: null, providerId: null, modelId: null, reason: 'No hay modelo disponible con gratuidad confirmada.', paid: false };
    }

    // 4. Comprobar disponibilidad
    if (!availabilityMonitor.isAvailable(providerId)) {
      // Intentar failover
      const fo = failoverManager.attempt(providerId, modelId, 'unavailable');
      if (fo.found && fo.alternative && !fo.requiresAuth) {
        notificationManager.failover(providerId, fo.alternative.provider, 'Proveedor no disponible.');
        providerId = fo.alternative.provider;
        modelId = fo.alternative.id;
      } else {
        return { allowed: false, reservationId: null, providerId, modelId, reason: `El proveedor «${providerId}» no está disponible.`, paid: false };
      }
    }

    // 5. CostGuard
    const authMode = useSmoConfig.getState().economic.defaultAuthMode;
    const decision = await costGuard.check(modelId, providerId, authMode, { projectPath: req.projectPath });
    if (!decision.allowed) {
      // Intentar failover si CostGuard bloquea (ej. proveedor caro → buscar gratuito)
      const fo = failoverManager.attempt(providerId, modelId, 'unavailable');
      if (fo.found && fo.alternative && !fo.requiresAuth) {
        notificationManager.failover(providerId, fo.alternative.provider, decision.reason);
        // Reintentar CostGuard con la alternativa
        const altDecision = await costGuard.check(fo.alternative.id, fo.alternative.provider, authMode, { projectPath: req.projectPath });
        if (altDecision.allowed) {
          return { allowed: true, reservationId: altDecision.reservationId, providerId: fo.alternative.provider, modelId: fo.alternative.id, reason: null, paid: altDecision.reserveUsd > 0 };
        }
      }
      notificationManager.authRequired(modelId, providerId);
      return { allowed: false, reservationId: null, providerId, modelId, reason: decision.reason, paid: true };
    }

    return { allowed: true, reservationId: decision.reservationId, providerId, modelId, reason: null, paid: decision.reserveUsd > 0 };
  },

  // --- Post-send: registrar resultado ---

  /** Operación enviada y terminada (éxito o error conocido). */
  settle(reservationId: string, actualCostUsd: number | null): void {
    costGuard.settle(reservationId, actualCostUsd);
  },

  /** Operación no enviada al proveedor (error antes del envío). */
  release(reservationId: string): void {
    costGuard.release(reservationId);
  },

  /** Registrar uso tras completar una operación. */
  recordUsage(opts: {
    agent: WorkshopAgent | 'chat';
    provider: string;
    model: string;
    projectPath?: string;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd?: number;
    reservationId?: string;
    durationMs?: number;
    result?: 'ok' | 'error' | 'aborted';
  }): void {
    usageAnalytics.record({
      agent: opts.agent,
      provider: opts.provider,
      model: opts.model,
      projectPath: opts.projectPath ?? null,
      inputTokens: opts.inputTokens,
      outputTokens: opts.outputTokens,
      estimatedCostUsd: opts.estimatedCostUsd ?? null,
      reservationId: opts.reservationId ?? null,
      durationMs: opts.durationMs ?? null,
      result: opts.result ?? null,
    });
  },

  // --- Failover en error de ejecución ---

  /** Tras un error de ejecución, buscar alternativa. Si la encuentra, devuelve los datos para reintentar. */
  onExecutionError(
    providerId: string,
    modelId: string,
    errorCategory: ErrorCategory | 'unavailable',
    opts?: FailoverOptions,
  ): FailoverResult {
    availabilityMonitor.recordFailure(providerId);
    const result = failoverManager.attempt(providerId, modelId, errorCategory, opts);
    if (result.found && result.attempt) {
      notificationManager.failover(providerId, result.attempt.toProvider, `Error: ${errorCategory}. Reintentando.`);
    } else {
      notificationManager.providerError(providerId, `Error: ${errorCategory}. Sin alternativas disponibles.`);
    }
    this.refreshDegradedLevel();
    return result;
  },

  // --- Free Tier Recovery ---

  /** Comprobar si hay un proveedor gratuito recuperado (llamar entre turnos). */
  checkRecovery(currentProvider: string, currentModel: string): RecoveryCandidate | null {
    const candidate = freeTierRecovery.checkRecoverable(currentProvider, currentModel);
    if (candidate) {
      notificationManager.recovery(candidate.providerId, candidate.modelName);
    }
    return candidate;
  },

  // --- Continuidad ---

  createCheckpoint(opts: Parameters<typeof taskContinuity.createCheckpoint>[0]): TaskCheckpoint {
    if (opts.projectPath && !fsRestored.has(opts.projectPath)) {
      fsRestored.add(opts.projectPath);
      void taskContinuity.restoreFromFs(opts.projectPath);
      void transferManager.restoreFromFs(opts.projectPath);
    }
    return taskContinuity.createCheckpoint(opts);
  },

  completeCheckpoint(id: string): void {
    taskContinuity.complete(id);
  },

  failCheckpoint(id: string): void {
    taskContinuity.fail(id);
  },

  // --- Health y modo degradado ---

  /** Recalcular el nivel degradado a partir del estado actual de proveedores. */
  refreshDegradedLevel(): void {
    const report = healthCheck.report();
    const newLevel = report.level;
    if (newLevel !== degradedMode.current().level) {
      degradedMode.transition(newLevel);
    }
  },

  healthReport(opts?: Parameters<typeof healthCheck.report>[0]): HealthReport {
    return healthCheck.report(opts);
  },

  currentLevel(): HealthLevel {
    return degradedMode.current().level;
  },

  canUseCloud(): boolean {
    return degradedMode.current().capabilities.cloudProviders;
  },

  checkQuotaHealth(providerId: string): { alert: ReturnType<typeof quotaManager.alertLevel>; percent: number | null; transfer: TransferPackage | null } {
    const alert = quotaManager.checkThresholds(providerId);
    const percent = quotaManager.usagePercent(providerId);
    let transfer: TransferPackage | null = null;

    if (alert === 'critical' || alert === 'exhausted') {
      const active = taskContinuity.active();
      for (const cp of active) {
        if (cp.provider === providerId) {
          taskContinuity.update(cp.id, { status: 'interrupted' });
          const existing = transferManager.active().find((t) => t.checkpoint?.id === cp.id);
          if (!existing) {
            transfer = transferManager.prepare({
              reason: alert === 'exhausted' ? 'quota_exhausted' : 'quota_critical',
              fromAgent: cp.agent,
              projectPath: cp.projectPath,
              checkpointId: cp.id,
            });
            transferManager.selectTarget(transfer.id);
          }
        }
      }
    }

    return { alert, percent, transfer };
  },

  prepareTransfer(opts: Parameters<typeof transferManager.prepare>[0]): TransferPackage {
    const pkg = transferManager.prepare(opts);
    transferManager.selectTarget(pkg.id);
    return pkg;
  },

  executeTransfer(transferId: string): boolean {
    return transferManager.execute(transferId);
  },

  completeTransfer(transferId: string): void {
    transferManager.complete(transferId);
  },

  activeTransfers(): TransferPackage[] {
    return transferManager.active();
  },

  transferHistory(): TransferPackage[] {
    return transferManager.history();
  },
};
