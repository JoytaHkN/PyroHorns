// SMO — Tests de integración: 7 escenarios de continuidad y transferencia.
// Verifica el flujo completo entre los componentes SMO.

import { check, done } from './helpers';
import { taskContinuity } from '@/lib/smo/continuity';
import { transferManager } from '@/lib/smo/transfer';
import { orchestrator } from '@/lib/smo/orchestrator';
import { continuityFs } from '@/lib/smo/continuity-fs';

// === A: Flujo normal — checkpoint se crea, registra operaciones y se completa ===

const cpA = orchestrator.createCheckpoint({ agent: 'claude', provider: 'anthropic', model: 'opus', projectPath: '/test/a' });
check(cpA.status === 'running', 'A: checkpoint inicia en running');
check(cpA.agent === 'claude', 'A: checkpoint tiene agente correcto');

taskContinuity.recordOperation(cpA.id, 'editar archivo');
check(taskContinuity.hasOperation(cpA.id, 'editar archivo'), 'A: operación registrada');

orchestrator.completeCheckpoint(cpA.id);
check(taskContinuity.get(cpA.id)?.status === 'completed', 'A: checkpoint completado');

// === B: Fallo con recuperación — checkpoint falla, recoveryInfo indica estrategia ===

const cpB = orchestrator.createCheckpoint({ agent: 'claude', provider: 'anthropic', projectPath: '/test/b' });
taskContinuity.recordOperation(cpB.id, 'clonar repo');
orchestrator.failCheckpoint(cpB.id);
check(taskContinuity.get(cpB.id)?.status === 'failed', 'B: checkpoint fallido');

const recovery = taskContinuity.recoveryInfo(cpB.id);
check(recovery !== null, 'B: recoveryInfo disponible para checkpoint fallido');
check(recovery!.resumeStrategy === 'full', 'B: claude admite continuidad completa');
check(recovery!.canResume === true, 'B: se puede reanudar');

// === C: Interrupción — checkpoint running se restaura como interrupted ===

const cpC = orchestrator.createCheckpoint({ agent: 'dsh', provider: 'deepseek', projectPath: '/test/c' });
check(cpC.status === 'running', 'C: checkpoint running');

taskContinuity.interrupt(cpC.id);
check(taskContinuity.get(cpC.id)?.status === 'interrupted', 'C: checkpoint interrumpido');

const recC = taskContinuity.recoveryInfo(cpC.id);
check(recC !== null, 'C: recoveryInfo para interrumpido');
check(recC!.resumeStrategy === 'full', 'C: dsh admite continuidad completa');

// === D: Transferencia por cuota — quota critical dispara preparación de transferencia ===

const pkgD = transferManager.prepare({
  reason: 'quota_critical',
  fromAgent: 'cloud',
  projectPath: '/test/d',
  context: { taskDescription: 'compilar proyecto', operationsCompleted: ['análisis'] },
});
check(pkgD.status === 'preparing', 'D: transferencia preparada');
check(pkgD.reason === 'quota_critical', 'D: razón es quota_critical');

const targetD = transferManager.selectTarget(pkgD.id);
check(targetD !== null, 'D: se selecciona un agente destino');
check(pkgD.toAgent !== null, 'D: toAgent asignado');

transferManager.execute(pkgD.id);
check(pkgD.status === 'executing', 'D: transferencia en ejecución');

transferManager.complete(pkgD.id);
check(pkgD.status === 'completed', 'D: transferencia completada');

// === E: Transferencia fallida y cancelación ===

const pkgE = transferManager.prepare({ reason: 'execution_error', fromAgent: 'codex', projectPath: null });
transferManager.selectTarget(pkgE.id);
transferManager.execute(pkgE.id);
transferManager.fail(pkgE.id);
check(pkgE.status === 'failed', 'E: transferencia fallida');

const pkgE2 = transferManager.prepare({ reason: 'agent_unavailable', fromAgent: 'agy', projectPath: null });
transferManager.cancel(pkgE2.id);
check(pkgE2.status === 'cancelled', 'E: transferencia cancelada');
check(transferManager.execute(pkgE2.id) === false, 'E: no se puede ejecutar una cancelada');

// === F: Scoring de candidatos — local_first vs capability_first ===

const candidatesLocal = transferManager.findCandidates('cloud', 'local_first');
const candidatesCap = transferManager.findCandidates('cloud', 'capability_first');
check(candidatesLocal.length > 0, 'F: hay candidatos con local_first');
check(candidatesCap.length > 0, 'F: hay candidatos con capability_first');

const localAgent = candidatesLocal.find((c) => c.agent === 'local');
const localInCap = candidatesCap.find((c) => c.agent === 'local');
if (localAgent && localInCap) {
  check(localAgent.score > localInCap.score, 'F: local_first da más puntos al agente local');
}

const claudeInLocal = candidatesLocal.find((c) => c.agent === 'claude');
const claudeInCap = candidatesCap.find((c) => c.agent === 'claude');
if (claudeInLocal && claudeInCap) {
  check(claudeInCap.score >= claudeInLocal.score, 'F: capability_first favorece agentes con full transfer');
}

// === G: Persistencia FS — sin filesystem real, funciones no lanzan errores ===

continuityFs.saveCheckpoint('/nonexistent/project', cpA);
continuityFs.saveTransfer('/nonexistent/project', pkgD);

const fsCp = await continuityFs.loadCheckpoints('/nonexistent/project');
check(Array.isArray(fsCp), 'G: loadCheckpoints devuelve array');

const fsXfer = await continuityFs.loadTransfers('/nonexistent/project');
check(Array.isArray(fsXfer), 'G: loadTransfers devuelve array');

check(continuityFs.hasGit('/nonexistent/project') === false, 'G: hasGit devuelve false sin FS');

continuityFs.clear('/nonexistent/project');

// === Limpieza ===

taskContinuity.clear();
transferManager.clear();

done();
