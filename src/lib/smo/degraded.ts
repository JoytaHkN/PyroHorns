// SMO-7: DegradedMode — gestión de modos degradados y transiciones entre niveles (§11).

import { healthCheck, type HealthLevel } from './health';
import { notificationManager } from './notifications';

export interface DegradedState {
  level: HealthLevel;
  since: number;
  reason: string;
  capabilities: {
    chat: boolean;
    workshop: boolean;
    cloudProviders: boolean;
    localModels: boolean;
    webSearch: boolean;
    tools: boolean;
  };
}

const LEVEL_CAPABILITIES: Record<HealthLevel, DegradedState['capabilities']> = {
  0: { chat: true, workshop: true, cloudProviders: true, localModels: true, webSearch: true, tools: true },
  1: { chat: true, workshop: true, cloudProviders: true, localModels: true, webSearch: true, tools: true },
  2: { chat: true, workshop: true, cloudProviders: false, localModels: true, webSearch: true, tools: true },
  3: { chat: true, workshop: true, cloudProviders: false, localModels: true, webSearch: false, tools: true },
  4: { chat: false, workshop: false, cloudProviders: false, localModels: false, webSearch: false, tools: false },
};

const LEVEL_REASONS: Record<HealthLevel, string> = {
  0: 'Todos los proveedores disponibles.',
  1: 'Un proveedor ha fallado; usando alternativa.',
  2: 'Sin proveedores de pago disponibles; solo gratuitos.',
  3: 'Sin conexión remota; solo modelos locales y Debian.',
  4: 'Sin modelos ni conexión; solo notas, agenda y archivos.',
};

let currentState: DegradedState = {
  level: 0,
  since: Date.now(),
  reason: LEVEL_REASONS[0],
  capabilities: LEVEL_CAPABILITIES[0],
};

export const degradedMode = {
  current(): DegradedState {
    return { ...currentState };
  },

  transition(newLevel: HealthLevel, reason?: string): void {
    if (newLevel === currentState.level) return;
    const msg = reason ?? LEVEL_REASONS[newLevel];
    currentState = {
      level: newLevel,
      since: Date.now(),
      reason: msg,
      capabilities: LEVEL_CAPABILITIES[newLevel],
    };
    healthCheck.updateLevel(newLevel, msg);
    if (newLevel > 0) notificationManager.degradedMode(newLevel, msg);
  },

  canChat(): boolean {
    return currentState.capabilities.chat;
  },

  canUseWorkshop(): boolean {
    return currentState.capabilities.workshop;
  },

  canUseCloudProviders(): boolean {
    return currentState.capabilities.cloudProviders;
  },

  hasLocalModels(): boolean {
    return currentState.capabilities.localModels;
  },

  capabilitiesFor(level: HealthLevel): DegradedState['capabilities'] {
    return { ...LEVEL_CAPABILITIES[level] };
  },
};
