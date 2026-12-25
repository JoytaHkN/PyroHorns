// SMO-3: CostGuard — protección económica, reservas atómicas y autorizaciones.
// Estados de una operación: not_sent → sent → (done | error | stopped).
// Reserva: active → settled (costo real o pending_reconciliation) | released (no se envió).

import AsyncStorage from '@react-native-async-storage/async-storage';
import { costEstimator, type CostEstimate } from './cost';

export type AuthMode = 'per_operation' | 'per_project' | 'global';

export type ReservationStatus = 'active' | 'settled' | 'released' | 'pending_reconciliation';

export interface Reservation {
  id: string;
  authId: string;
  providerId: string;
  modelId: string;
  reservedUsd: number;
  actualCostUsd: number | null;
  status: ReservationStatus;
  createdAt: number;
  settledAt: number | null;
  taskId: string | null;
  operationId: string | null;
  projectPath: string | null;
}

export interface OperationAuth {
  taskId: string;
  operationId: string;
  providerId: string;
  modelId: string;
  approvedLimit: number;
  createdAt: number;
  consumed: number;
  revoked: boolean;
}

export interface ProjectBudget {
  projectPath: string;
  budgetUsd: number;
  spentUsd: number;
  enabled: boolean;
}

export interface GlobalAuth {
  enabled: boolean;
  dailyBudgetUsd: number;
  spentTodayUsd: number;
  lastResetDate: string;
  revoked: boolean;
}

export type GuardDecision =
  | { allowed: true; authId: string; reservationId: string; reserveUsd: number }
  | { allowed: false; reason: string; needsAuth: boolean };

const MIN_UNKNOWN_RESERVE = 0.01;
/** Reservas ya cerradas (liquidadas o liberadas) que se conservan para consulta; el resto se descarta: su gasto ya está en los saldos. */
export const MAX_FINISHED_RESERVATIONS = 200;
const STORAGE_KEY = 'pyrohorns-smo-reservations';

let reservationSeq = 0;
const reservations = new Map<string, Reservation>();
const operationAuths = new Map<string, OperationAuth>();
const projectBudgets = new Map<string, ProjectBudget>();
let persistQueued = false;

// Cola de exclusión mutua para operaciones pagadas: garantiza que check+create+persist
// sea atómico — una segunda llamada no entra hasta que la primera termine o falle.
let checkQueue: Promise<void> = Promise.resolve();
function serialized<T>(fn: () => Promise<T>): Promise<T> {
  const prev = checkQueue;
  let resolve!: () => void;
  checkQueue = new Promise<void>((r) => { resolve = r; });
  return prev.then(fn).finally(resolve);
}

let globalAuth: GlobalAuth = {
  enabled: false,
  dailyBudgetUsd: 0,
  spentTodayUsd: 0,
  lastResetDate: todayStr(),
  revoked: false,
};

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function resetGlobalDailyIfNeeded(): void {
  const today = todayStr();
  if (globalAuth.lastResetDate !== today) {
    globalAuth = { ...globalAuth, spentTodayUsd: 0, lastResetDate: today };
  }
}

// --- Persistencia ---

interface PersistedState {
  reservations: Reservation[];
  globalAuth: GlobalAuth;
  projectBudgets: ProjectBudget[];
  operationAuths: OperationAuth[];
  reservationSeq: number;
}

function buildPersistedState(): string {
  const state: PersistedState = {
    reservations: [...reservations.values()],
    globalAuth,
    projectBudgets: [...projectBudgets.values()],
    operationAuths: [...operationAuths.values()],
    reservationSeq,
  };
  return JSON.stringify(state);
}

/** Persistencia asíncrona diferida: para mutaciones no críticas (settle, release, config). */
function schedulePersist(): void {
  if (persistQueued) return;
  persistQueued = true;
  queueMicrotask(() => {
    persistQueued = false;
    AsyncStorage.setItem(STORAGE_KEY, buildPersistedState()).catch(() => {});
  });
}

/** Persistencia síncrona-await: DEBE completarse antes de iniciar una operación pagada.
 *  Devuelve true si se persistió; false si falló (el llamador debe bloquear el envío). */
async function persistNow(): Promise<boolean> {
  persistQueued = false;
  try {
    await AsyncStorage.setItem(STORAGE_KEY, buildPersistedState());
    return true;
  } catch {
    return false;
  }
}

function restoreFromPersisted(raw: unknown): void {
  if (!raw || typeof raw !== 'object') return;
  const s = raw as Record<string, unknown>;
  if (Array.isArray(s.reservations)) {
    for (const r of s.reservations as Reservation[]) {
      if (r && r.id && r.status) reservations.set(r.id, r);
    }
  }
  if (s.globalAuth && typeof s.globalAuth === 'object') {
    globalAuth = s.globalAuth as GlobalAuth;
  }
  if (Array.isArray(s.projectBudgets)) {
    for (const b of s.projectBudgets as ProjectBudget[]) {
      if (b && b.projectPath) projectBudgets.set(b.projectPath, b);
    }
  }
  if (Array.isArray(s.operationAuths)) {
    for (const a of s.operationAuths as OperationAuth[]) {
      if (a && a.taskId != null && a.operationId != null) {
        operationAuths.set(`${a.taskId}:${a.operationId}`, a);
      }
    }
  }
  if (typeof s.reservationSeq === 'number') reservationSeq = s.reservationSeq;
  // Lo que dejaron versiones anteriores (miles de reservas gratuitas «pendientes»): las de 0 USD no concilian nada.
  for (const r of [...reservations.values()]) {
    if (r.status === 'pending_reconciliation' && r.authId === 'free') reservations.set(r.id, { ...r, status: 'settled', actualCostUsd: 0 });
  }
  pruneFinished();
}

// --- Cálculos de saldo ---

function activeReservedGlobal(): number {
  let total = 0;
  for (const r of reservations.values()) {
    if (r.status === 'active' || r.status === 'pending_reconciliation') {
      total += r.reservedUsd;
    }
  }
  return total;
}

function activeReservedProject(path: string): number {
  let total = 0;
  for (const r of reservations.values()) {
    if (r.projectPath === path && (r.status === 'active' || r.status === 'pending_reconciliation')) {
      total += r.reservedUsd;
    }
  }
  return total;
}

function activeReservedOperation(authId: string): number {
  let total = 0;
  for (const r of reservations.values()) {
    if (r.authId === authId && (r.status === 'active' || r.status === 'pending_reconciliation')) {
      total += r.reservedUsd;
    }
  }
  return total;
}

function remainingGlobal(): number | null {
  if (!globalAuth.enabled || globalAuth.revoked) return null;
  if (globalAuth.dailyBudgetUsd === 0) return null;
  return Math.max(0, globalAuth.dailyBudgetUsd - globalAuth.spentTodayUsd - activeReservedGlobal());
}

function remainingProject(path: string): number | null {
  const b = projectBudgets.get(path);
  if (!b || !b.enabled) return null;
  if (b.budgetUsd === 0) return null;
  return Math.max(0, b.budgetUsd - b.spentUsd - activeReservedProject(path));
}

function createReservationSync(
  authId: string, providerId: string, modelId: string, reservedUsd: number,
  context: { taskId?: string; operationId?: string; projectPath?: string },
): Reservation {
  const id = `rsv_${++reservationSeq}_${Date.now()}`;
  const r: Reservation = {
    id, authId, providerId, modelId, reservedUsd,
    actualCostUsd: null, status: 'active', createdAt: Date.now(), settledAt: null,
    taskId: context.taskId ?? null, operationId: context.operationId ?? null,
    projectPath: context.projectPath ?? null,
  };
  reservations.set(id, r);
  return r;
}

/** Sin esto el mapa solo crecía: cada mensaje añadía una reserva y todo se serializaba entero en cada liquidación. */
function pruneFinished(): void {
  const finished: Reservation[] = [];
  for (const r of reservations.values()) if (r.status === 'settled' || r.status === 'released') finished.push(r);
  if (finished.length <= MAX_FINISHED_RESERVATIONS) return;
  finished.sort((a, b) => (a.settledAt ?? a.createdAt) - (b.settledAt ?? b.createdAt));
  for (const r of finished.slice(0, finished.length - MAX_FINISHED_RESERVATIONS)) reservations.delete(r.id);
}

function applySettlement(r: Reservation, cost: number): void {
  if (r.authId.startsWith('project:')) {
    const path = r.authId.slice(8);
    const b = projectBudgets.get(path);
    if (b) projectBudgets.set(path, { ...b, spentUsd: b.spentUsd + cost });
    globalAuth = { ...globalAuth, spentTodayUsd: globalAuth.spentTodayUsd + cost };
    return;
  }
  if (r.authId === 'global') {
    globalAuth = { ...globalAuth, spentTodayUsd: globalAuth.spentTodayUsd + cost };
    return;
  }
  if (r.authId === 'free') return;
  const auth = operationAuths.get(r.authId);
  if (auth) {
    operationAuths.set(r.authId, { ...auth, consumed: auth.consumed + cost });
    globalAuth = { ...globalAuth, spentTodayUsd: globalAuth.spentTodayUsd + cost };
  }
}

function computeReserve(estimate: CostEstimate, mode: AuthMode, context: {
  taskId?: string; operationId?: string; projectPath?: string;
}): number {
  if (estimate.totalCostUsd !== null) return estimate.totalCostUsd;
  if (mode === 'per_operation') {
    const opKey = `${context.taskId ?? ''}:${context.operationId ?? ''}`;
    const auth = operationAuths.get(opKey);
    if (auth) return auth.approvedLimit - auth.consumed - activeReservedOperation(opKey);
  }
  if (mode === 'per_project' && context.projectPath) {
    const projRem = remainingProject(context.projectPath);
    const globRem = remainingGlobal();
    if (projRem !== null && globRem !== null) return Math.min(projRem, globRem);
    if (projRem !== null) return projRem;
    if (globRem !== null) return globRem;
  }
  if (mode === 'global') {
    const globRem = remainingGlobal();
    if (globRem !== null) return globRem;
  }
  return MIN_UNKNOWN_RESERVE;
}

async function checkPaid(
  modelId: string, providerId: string, mode: AuthMode, estimate: CostEstimate,
  context: { taskId?: string; operationId?: string; projectPath?: string },
): Promise<GuardDecision> {
  const reserveNeeded = computeReserve(estimate, mode, context);
  if (reserveNeeded <= 0 && estimate.confidence === 'unknown') {
    return { allowed: false, reason: `No queda presupuesto disponible para el modelo «${modelId}» (costo desconocido).`, needsAuth: true };
  }

  if (mode === 'per_operation') {
    const opKey = `${context.taskId ?? ''}:${context.operationId ?? ''}`;
    const auth = operationAuths.get(opKey);
    if (!auth || auth.revoked) {
      return { allowed: false, reason: `El modelo «${modelId}» requiere autorización económica por operación (costo ${estimate.confidence === 'unknown' ? 'desconocido' : `estimado: ${(estimate.totalCostUsd ?? MIN_UNKNOWN_RESERVE).toFixed(4)} USD`}).`, needsAuth: true };
    }
    if (auth.providerId !== providerId || auth.modelId !== modelId) {
      return { allowed: false, reason: 'La autorización no corresponde a este proveedor o modelo.', needsAuth: true };
    }
    const available = auth.approvedLimit - auth.consumed - activeReservedOperation(opKey);
    const toReserve = estimate.totalCostUsd ?? available;
    if (toReserve > available) {
      return { allowed: false, reason: `Límite aprobado insuficiente (disponible: ${available.toFixed(4)} USD de ${auth.approvedLimit.toFixed(4)} USD).`, needsAuth: true };
    }
    if (available < MIN_UNKNOWN_RESERVE && estimate.confidence === 'unknown') {
      return { allowed: false, reason: `Disponibilidad insuficiente para costo desconocido (mínimo ${MIN_UNKNOWN_RESERVE} USD).`, needsAuth: true };
    }
    const globalRem = remainingGlobal();
    if (globalRem !== null && toReserve > globalRem) {
      return { allowed: false, reason: `Presupuesto global insuficiente (disponible: ${globalRem.toFixed(4)} USD).`, needsAuth: false };
    }
    const r = createReservationSync(opKey, providerId, modelId, toReserve, context);
    if (!await persistNow()) {
      reservations.delete(r.id);
      return { allowed: false, reason: 'No se pudo persistir la reserva. Operación bloqueada por seguridad.', needsAuth: false };
    }
    return { allowed: true, authId: opKey, reservationId: r.id, reserveUsd: toReserve };
  }

  if (mode === 'per_project') {
    const path = context.projectPath;
    if (!path) return { allowed: false, reason: 'Falta la ruta del proyecto para autorización por proyecto.', needsAuth: true };
    const budget = projectBudgets.get(path);
    if (!budget || !budget.enabled) {
      return { allowed: false, reason: 'El proyecto no tiene presupuesto configurado.', needsAuth: true };
    }
    if (budget.budgetUsd === 0) {
      return { allowed: false, reason: 'El presupuesto del proyecto es cero: no se permiten gastos.', needsAuth: false };
    }
    const projRem = remainingProject(path)!;
    const globalRem = remainingGlobal();
    const cap = globalRem !== null ? Math.min(projRem, globalRem) : projRem;
    const toReserve = estimate.totalCostUsd ?? cap;
    if (toReserve > projRem) {
      return { allowed: false, reason: `Presupuesto del proyecto insuficiente (disponible: ${projRem.toFixed(4)} USD de ${budget.budgetUsd.toFixed(2)} USD).`, needsAuth: false };
    }
    if (cap < MIN_UNKNOWN_RESERVE && estimate.confidence === 'unknown') {
      return { allowed: false, reason: `Disponibilidad insuficiente para costo desconocido (mínimo ${MIN_UNKNOWN_RESERVE} USD).`, needsAuth: false };
    }
    if (globalRem !== null && toReserve > globalRem) {
      return { allowed: false, reason: `Presupuesto global insuficiente (disponible: ${globalRem.toFixed(4)} USD).`, needsAuth: false };
    }
    const r = createReservationSync(`project:${path}`, providerId, modelId, toReserve, context);
    if (!await persistNow()) {
      reservations.delete(r.id);
      return { allowed: false, reason: 'No se pudo persistir la reserva. Operación bloqueada por seguridad.', needsAuth: false };
    }
    return { allowed: true, authId: `project:${path}`, reservationId: r.id, reserveUsd: toReserve };
  }

  // global
  if (!globalAuth.enabled || globalAuth.revoked) {
    return { allowed: false, reason: 'No hay autorización económica global vigente.', needsAuth: true };
  }
  const globalRem = remainingGlobal();
  if (globalRem !== null) {
    const toReserve = estimate.totalCostUsd ?? globalRem;
    if (toReserve > globalRem) {
      return { allowed: false, reason: `Presupuesto global insuficiente (disponible: ${globalRem.toFixed(4)} USD de ${globalAuth.dailyBudgetUsd.toFixed(2)} USD diarios).`, needsAuth: false };
    }
    if (globalRem < MIN_UNKNOWN_RESERVE && estimate.confidence === 'unknown') {
      return { allowed: false, reason: `Disponibilidad insuficiente para costo desconocido (mínimo ${MIN_UNKNOWN_RESERVE} USD).`, needsAuth: false };
    }
    const r = createReservationSync('global', providerId, modelId, toReserve, context);
    if (!await persistNow()) {
      reservations.delete(r.id);
      return { allowed: false, reason: 'No se pudo persistir la reserva. Operación bloqueada por seguridad.', needsAuth: false };
    }
    return { allowed: true, authId: 'global', reservationId: r.id, reserveUsd: toReserve };
  }
  const toReserve = estimate.totalCostUsd ?? MIN_UNKNOWN_RESERVE;
  const r = createReservationSync('global', providerId, modelId, toReserve, context);
  if (!await persistNow()) {
    reservations.delete(r.id);
    return { allowed: false, reason: 'No se pudo persistir la reserva. Operación bloqueada por seguridad.', needsAuth: false };
  }
  return { allowed: true, authId: 'global', reservationId: r.id, reserveUsd: toReserve };
}

export const costGuard = {
  async check(
    modelId: string,
    providerId: string,
    mode: AuthMode,
    context: { taskId?: string; operationId?: string; projectPath?: string; inputTokens?: number; outputTokens?: number },
  ): Promise<GuardDecision> {
    resetGlobalDailyIfNeeded();
    const estimate = costEstimator.estimate(modelId, context.inputTokens ?? 0, context.outputTokens ?? 0);

    // Operaciones gratuitas: reserva de $0, persistencia diferida (no bloquea), sin serialización.
    if (estimate.tier === 'free_confirmed' || (estimate.tier === 'free_limited' && estimate.confidence !== 'unknown')) {
      const r = createReservationSync('free', providerId, modelId, 0, context);
      schedulePersist();
      return { allowed: true, authId: 'free', reservationId: r.id, reserveUsd: 0 };
    }

    // Operaciones pagadas: serializadas para evitar condiciones de carrera entre await.
    return serialized(() => checkPaid(modelId, providerId, mode, estimate, context));
  },

  settle(reservationId: string, actualCostUsd: number | null): void {
    resetGlobalDailyIfNeeded();
    const r = reservations.get(reservationId);
    if (!r || (r.status !== 'active' && r.status !== 'pending_reconciliation')) return;
    if (r.status === 'pending_reconciliation' && actualCostUsd === null) return;

    // Una operación gratuita no tiene nada que conciliar: sin esto, cada mensaje dejaba una reserva «pendiente» para siempre.
    if (actualCostUsd === null && r.authId === 'free') {
      reservations.set(reservationId, { ...r, actualCostUsd: 0, status: 'settled', settledAt: Date.now() });
      pruneFinished();
      schedulePersist();
      return;
    }
    if (actualCostUsd === null) {
      reservations.set(reservationId, { ...r, status: 'pending_reconciliation', settledAt: Date.now() });
      schedulePersist();
      return;
    }

    reservations.set(reservationId, { ...r, actualCostUsd, status: 'settled', settledAt: Date.now() });
    applySettlement(r, actualCostUsd);
    pruneFinished();
    schedulePersist();
  },

  release(reservationId: string): void {
    const r = reservations.get(reservationId);
    if (!r || (r.status !== 'active' && r.status !== 'pending_reconciliation')) return;
    reservations.set(reservationId, { ...r, status: 'released', settledAt: Date.now(), actualCostUsd: 0 });
    pruneFinished();
    schedulePersist();
  },

  getReservation(id: string): Readonly<Reservation> | null {
    const r = reservations.get(id);
    return r ? { ...r } : null;
  },

  activeReservations(): Reservation[] {
    return [...reservations.values()].filter((r) => r.status === 'active' || r.status === 'pending_reconciliation');
  },

  async restore(): Promise<void> {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) restoreFromPersisted(JSON.parse(raw));
    } catch { /* corrupto o inexistente */ }
  },

  // --- Gestión de autorizaciones ---

  authorizeOperation(auth: Omit<OperationAuth, 'consumed' | 'revoked' | 'createdAt'>): string {
    const key = `${auth.taskId}:${auth.operationId}`;
    operationAuths.set(key, { ...auth, consumed: 0, revoked: false, createdAt: Date.now() });
    schedulePersist();
    return key;
  },

  revokeOperation(authId: string): boolean {
    const auth = operationAuths.get(authId);
    if (!auth) return false;
    operationAuths.set(authId, { ...auth, revoked: true });
    schedulePersist();
    return true;
  },

  setProjectBudget(projectPath: string, budgetUsd: number): void {
    const existing = projectBudgets.get(projectPath);
    projectBudgets.set(projectPath, {
      projectPath,
      budgetUsd,
      spentUsd: existing?.spentUsd ?? 0,
      enabled: true,
    });
    schedulePersist();
  },

  disableProjectBudget(projectPath: string): void {
    const b = projectBudgets.get(projectPath);
    if (b) {
      projectBudgets.set(projectPath, { ...b, enabled: false });
      schedulePersist();
    }
  },

  setGlobalAuth(opts: { enabled: boolean; dailyBudgetUsd?: number }): void {
    resetGlobalDailyIfNeeded();
    globalAuth = {
      ...globalAuth,
      enabled: opts.enabled,
      ...(opts.dailyBudgetUsd !== undefined ? { dailyBudgetUsd: opts.dailyBudgetUsd } : {}),
      revoked: false,
    };
    schedulePersist();
  },

  revokeGlobal(): void {
    globalAuth = { ...globalAuth, revoked: true };
    schedulePersist();
  },

  getGlobalAuth(): Readonly<GlobalAuth> {
    resetGlobalDailyIfNeeded();
    return { ...globalAuth };
  },

  getProjectBudget(path: string): Readonly<ProjectBudget> | null {
    const b = projectBudgets.get(path);
    return b ? { ...b } : null;
  },

  getOperationAuth(authId: string): Readonly<OperationAuth> | null {
    const a = operationAuths.get(authId);
    return a ? { ...a } : null;
  },

  get defaultMode(): AuthMode {
    return 'per_operation';
  },
};
