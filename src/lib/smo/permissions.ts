// SMO-5: PermissionBridge — consulta de permisos de Fase 4 sin modificarlos.
// El SMO es consumidor del sistema de permisos, no modificador (§9.1).

import type { WorkshopAgent } from '../../store/agent';
import type { Access } from '../workshop';
import { accesoEfectivo, verificarPermiso, type PermisosAgente } from '../permisos-agente';
import { usePermisosAgente } from '../../store/permisos-agente';

export interface PermissionQuery {
  agent: WorkshopAgent;
  tool?: string;
  wantedAccess?: Access;
}

export interface PermissionResult {
  allowed: boolean;
  effectiveAccess: Access;
  reason: string | null;
}

export const permissionBridge = {
  check(query: PermissionQuery): PermissionResult {
    const permisos = usePermisosAgente.getState().permisosDe(query.agent);
    const wanted = query.wantedAccess ?? 'full';
    const effective = accesoEfectivo(query.agent, permisos, wanted);

    if (query.tool) {
      const result = verificarPermiso(query.agent, query.tool, permisos, effective);
      return {
        allowed: result.resultado === 'permitido',
        effectiveAccess: effective,
        reason: result.resultado === 'permitido' ? null : `Herramienta «${query.tool}» bloqueada para ${query.agent}.`,
      };
    }

    return {
      allowed: true,
      effectiveAccess: effective,
      reason: null,
    };
  },

  effectiveAccess(agent: WorkshopAgent, wanted: Access): Access {
    const permisos = usePermisosAgente.getState().permisosDe(agent);
    return accesoEfectivo(agent, permisos, wanted);
  },

  agentPermisos(agent: WorkshopAgent): PermisosAgente {
    return usePermisosAgente.getState().permisosDe(agent);
  },
};
