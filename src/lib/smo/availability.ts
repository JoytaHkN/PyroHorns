// SMO-3: AvailabilityMonitor — seguimiento de disponibilidad de proveedores con circuit breaker.

export type AvailabilityStatus = 'available' | 'degraded' | 'unavailable' | 'unknown';

export interface ProviderAvailability {
  providerId: string;
  status: AvailabilityStatus;
  consecutiveFailures: number;
  lastSuccess: number | null;
  lastFailure: number | null;
  lastCheck: number | null;
  cooldownUntil: number | null;
  circuitOpen: boolean;
}

const FAILURE_THRESHOLD = 3;
const CIRCUIT_OPEN_MS = 60_000;
const DEGRADED_THRESHOLD = 1;
const COOLDOWN_BASE_MS = 5_000;
const COOLDOWN_MAX_MS = 300_000;

const providers = new Map<string, ProviderAvailability>();

function empty(providerId: string): ProviderAvailability {
  return {
    providerId,
    status: 'unknown',
    consecutiveFailures: 0,
    lastSuccess: null,
    lastFailure: null,
    lastCheck: null,
    cooldownUntil: null,
    circuitOpen: false,
  };
}

function deriveStatus(p: ProviderAvailability): AvailabilityStatus {
  if (p.circuitOpen) return 'unavailable';
  if (p.consecutiveFailures >= FAILURE_THRESHOLD) return 'unavailable';
  if (p.consecutiveFailures >= DEGRADED_THRESHOLD) return 'degraded';
  if (p.lastSuccess !== null) return 'available';
  return 'unknown';
}

function cooldownFor(failures: number): number {
  return Math.min(COOLDOWN_BASE_MS * Math.pow(2, failures - 1), COOLDOWN_MAX_MS);
}

export const availabilityMonitor = {
  get(providerId: string): ProviderAvailability {
    return providers.get(providerId) ?? empty(providerId);
  },

  recordSuccess(providerId: string): void {
    const now = Date.now();
    const existing = providers.get(providerId) ?? empty(providerId);
    providers.set(providerId, {
      ...existing,
      status: 'available',
      consecutiveFailures: 0,
      lastSuccess: now,
      lastCheck: now,
      cooldownUntil: null,
      circuitOpen: false,
    });
  },

  recordFailure(providerId: string): void {
    const now = Date.now();
    const existing = providers.get(providerId) ?? empty(providerId);
    const failures = existing.consecutiveFailures + 1;
    const circuitOpen = failures >= FAILURE_THRESHOLD;
    const cooldownUntil = circuitOpen ? now + CIRCUIT_OPEN_MS : now + cooldownFor(failures);
    const updated: ProviderAvailability = {
      ...existing,
      consecutiveFailures: failures,
      lastFailure: now,
      lastCheck: now,
      cooldownUntil,
      circuitOpen,
    };
    updated.status = deriveStatus(updated);
    providers.set(providerId, updated);
  },

  isAvailable(providerId: string): boolean {
    const p = this.get(providerId);
    if (p.circuitOpen) {
      if (p.cooldownUntil && Date.now() >= p.cooldownUntil) {
        return true;
      }
      return false;
    }
    if (p.cooldownUntil && Date.now() < p.cooldownUntil) return false;
    return p.status !== 'unavailable';
  },

  /** Intenta la recuperación progresiva: si el circuit breaker lleva abierto suficiente tiempo, permite un intento. */
  tryHalfOpen(providerId: string): boolean {
    const p = providers.get(providerId);
    if (!p || !p.circuitOpen) return true;
    if (!p.cooldownUntil || Date.now() < p.cooldownUntil) return false;
    providers.set(providerId, { ...p, circuitOpen: false, cooldownUntil: null });
    return true;
  },

  shouldCheck(providerId: string): boolean {
    const p = this.get(providerId);
    if (!p.lastCheck) return true;
    if (p.cooldownUntil && Date.now() < p.cooldownUntil) return false;
    return true;
  },

  all(): ProviderAvailability[] {
    return [...providers.values()];
  },

  clear(providerId: string): void {
    providers.delete(providerId);
  },

  reset(providerId: string): void {
    providers.set(providerId, empty(providerId));
  },
};
