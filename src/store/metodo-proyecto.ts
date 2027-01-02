/**
 * «Método de proyecto» (P109): los ajustes globales («Cuándo se usa» y «Paradas») y, por proyecto del Taller, el interruptor de
 * «Solo donde lo active» y el método en curso (fase y carpeta `specs/NNN-nombre`). Se guarda en el teléfono, en su propio
 * almacén: la app no escribe nada en el proyecto (los archivos los escribe el agente) ni toca el bloque de la Metodología en
 * AGENTS.md.
 *
 * La clave es la ruta del proyecto (la misma que usa el chat del Taller). Etapa 2: el chat general podrá usar otra clave
 * (p. ej. «chat:<id>») con las mismas funciones; etapa 3: al cambiar de fase se podría cambiar de agente aquí mismo.
 *
 * `metodoEnvio` y `metodoTrasTurno` las llama el store del Taller (`store/agent.ts`); este archivo no lo importa, para no
 * crear un ciclo.
 */
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { Directory, File } from 'expo-file-system';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { hostPath } from '@/lib/attachments';
import {
  actua,
  agenteDeFase,
  aprobar,
  avanceDeTareas,
  avisoFin,
  debeEmpezar,
  envolver,
  esCompacto,
  esFase,
  limpiarConfig,
  METODO_PREDETERMINADO,
  rutas,
  saltar,
  siguienteCarpeta,
  trasTurno,
  volver,
  type Avance,
  type Fase,
  type MetodoConfig,
} from '@/lib/metodo-proyecto';
import { tallerRoute } from '@/lib/notice-route';
import { phoneNotice } from '@/lib/phone-notice';
import { persistStorage } from './storage';

export interface MetodoEnCurso {
  fase: Fase;
  /** «specs/001-app-notas», relativa al proyecto. */
  carpeta: string;
  desde: number;
  /** Turnos que Hacer siguió solo, sin mensaje del usuario. */
  seguidos: number;
}

export interface ProyectoMetodo {
  /** Interruptor del proyecto (solo cuenta con «Solo donde lo active»). */
  activo?: boolean;
  /** «Empezar con mi próximo mensaje»: el siguiente mensaje empieza un método aunque no lo parezca. */
  armado?: boolean;
  metodo?: MetodoEnCurso;
}

/**
 * De dónde viene un mensaje: «usuario» (lo escribió o lo eligió: puede empezar un método), «seguir» (la app sigue con algo:
 * botones del método, relevo, vuelta del cupo; va con la fase si hay método, pero no empieza uno) o «app» (órdenes como
 * «/understand»: van tal cual).
 */
export type MetodoVia = 'usuario' | 'seguir' | 'app';

interface State {
  config: MetodoConfig;
  proyectos: Record<string, ProyectoMetodo>;
  /** Lo último leído de tasks.md, por proyecto (no se guarda: se vuelve a leer). */
  avance: Record<string, Avance | null>;
  setConfig: (patch: Partial<MetodoConfig>) => void;
  setActivo: (clave: string, activo: boolean) => void;
  armar: (clave: string, armado: boolean) => void;
  setFase: (clave: string, fase: Fase) => void;
  /** Deja el método (los archivos quedan en el proyecto). */
  terminar: (clave: string) => void;
  /** Vuelve a leer tasks.md del método en curso. */
  leerAvance: (clave: string) => Avance | null;
}

/** Turno del método que está corriendo en cada proyecto: su fase y cuántas tareas había marcadas al mandarlo. */
const pendientes = new Map<string, { fase: Fase; hechasAntes: number }>();

/** La carpeta del proyecto vista desde la app (las de /workspace viven dentro de los datos de Debian). */
const raiz = (path: string) => `file://${hostPath(path, linuxState('debian').workspace)}`;

/** Nombres de las carpetas de `specs/` del proyecto (vacío si no hay). */
function carpetasSpecs(path: string): string[] {
  try {
    const dir = new Directory(`${raiz(path)}/specs`);
    if (!dir.exists) return [];
    return dir.list().filter((e) => e instanceof Directory).map((e) => e.name);
  } catch {
    return [];
  }
}

function leerTareas(path: string, carpeta: string): Avance | null {
  try {
    const file = new File(`${raiz(path)}/${rutas(carpeta).tareas}`);
    return file.exists ? avanceDeTareas(file.textSync()) : null;
  } catch {
    return null;
  }
}

/** ¿Existe este archivo del proyecto? (null si no se pudo mirar: entonces no se frena el método). */
export function existeEnProyecto(path: string, rel: string): boolean | null {
  try {
    return new File(`${raiz(path)}/${rel}`).exists;
  } catch {
    return null;
  }
}

export const useMetodo = create<State>()(
  persist(
    (set, get) => {
      const cambiar = (clave: string, patch: (p: ProyectoMetodo) => ProyectoMetodo) =>
        set((s) => ({ proyectos: { ...s.proyectos, [clave]: patch(s.proyectos[clave] ?? {}) } }));
      return {
        config: METODO_PREDETERMINADO,
        proyectos: {},
        avance: {},
        setConfig: (patch) => set((s) => ({ config: limpiarConfig({ ...s.config, ...patch }) })),
        setActivo: (clave, activo) => cambiar(clave, (p) => ({ ...p, activo })),
        armar: (clave, armado) => cambiar(clave, (p) => ({ ...p, armado })),
        setFase: (clave, fase) => cambiar(clave, (p) => (p.metodo ? { ...p, metodo: { ...p.metodo, fase, seguidos: 0 } } : p)),
        terminar: (clave) => {
          pendientes.delete(clave);
          cambiar(clave, (p) => {
            const rest = { ...p };
            delete rest.metodo;
            return rest;
          });
        },
        leerAvance: (clave) => {
          const m = get().proyectos[clave]?.metodo;
          const a = m ? leerTareas(clave, m.carpeta) : null;
          const prev = get().avance[clave] ?? null;
          if (JSON.stringify(prev) !== JSON.stringify(a)) set((s) => ({ avance: { ...s.avance, [clave]: a } }));
          return a;
        },
      };
    },
    {
      name: 'pyrohorns-metodo-proyecto',
      storage: persistStorage,
      version: 1,
      partialize: (s) => ({ config: s.config, proyectos: s.proyectos }),
      // Lo guardado puede venir viejo o dañado: se limpia al leerlo.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as { config?: unknown; proyectos?: unknown };
        const proyectos: Record<string, ProyectoMetodo> = {};
        for (const [k, v] of Object.entries(p.proyectos && typeof p.proyectos === 'object' ? p.proyectos : {})) {
          if (!v || typeof v !== 'object') continue;
          const x = v as ProyectoMetodo;
          const m = x.metodo && esFase(x.metodo.fase) && typeof x.metodo.carpeta === 'string' && /^specs\/[\w.-]+$/.test(x.metodo.carpeta) ? x.metodo : undefined;
          proyectos[k] = {
            ...(x.activo ? { activo: true } : {}),
            ...(x.armado ? { armado: true } : {}),
            ...(m ? { metodo: { fase: m.fase, carpeta: m.carpeta, desde: Number(m.desde) || 0, seguidos: Number(m.seguidos) || 0 } } : {}),
          };
        }
        return { ...current, config: limpiarConfig(p.config), proyectos };
      },
    },
  ),
);

/** El método en curso que guía ahora este proyecto (null si no hay, si terminó o si el ajuste no lo deja actuar aquí). */
export function metodoActivo(s: Pick<State, 'config' | 'proyectos'>, clave: string): MetodoEnCurso | null {
  const p = s.proyectos[clave];
  if (!p?.metodo || !actua(s.config.cuando, p.activo)) return null;
  return p.metodo;
}

/**
 * Antes de mandar un mensaje del Taller: decide si empieza un método y, si hay uno en curso, devuelve lo que recibe el agente
 * (la instrucción de la fase y el mensaje). Si no, el mismo texto. En el chat se sigue viendo solo el texto.
 */
export function metodoEnvio(clave: string, texto: string, agente: string, via: MetodoVia = 'usuario'): string {
  pendientes.delete(clave);
  if (via === 'app') return texto;
  const st = useMetodo.getState();
  const p = st.proyectos[clave] ?? {};
  if (!actua(st.config.cuando, p.activo)) return texto;
  let m = p.metodo && p.metodo.fase !== 'hecho' ? p.metodo : undefined;
  if (!m && via === 'usuario' && (p.armado || debeEmpezar(st.config.cuando, texto))) {
    m = { fase: 'idea', carpeta: siguienteCarpeta(carpetasSpecs(clave), texto), desde: Date.now(), seguidos: 0 };
    useMetodo.setState((s) => ({ proyectos: { ...s.proyectos, [clave]: { ...p, armado: false, metodo: m } }, avance: { ...s.avance, [clave]: null } }));
  } else if (m && via === 'usuario' && m.seguidos) {
    // Un mensaje tuyo vuelve a dar cuerda a «sigue solo con las tareas».
    const fresh = { ...m, seguidos: 0 };
    useMetodo.setState((s) => ({ proyectos: { ...s.proyectos, [clave]: { ...p, metodo: fresh } } }));
    m = fresh;
  }
  if (!m) return texto;
  const avance = m.fase === 'hacer' || m.fase === 'tareas' ? st.leerAvance(clave) : null;
  pendientes.set(clave, { fase: m.fase, hechasAntes: avance?.hechas ?? 0 });
  return envolver({ fase: m.fase, carpeta: m.carpeta, paradas: st.config.paradas, texto, compacto: esCompacto(agente), siguiente: avance?.siguiente ?? null });
}

/** P109 etapa 3: el agente pedido para la fase que va a correr con este envío (undefined = no cambiar). */
export function metodoAgenteDelEnvio(clave: string, texto: string, via: MetodoVia = 'usuario'): string | undefined {
  if (via === 'app') return undefined;
  const st = useMetodo.getState();
  const p = st.proyectos[clave] ?? {};
  if (!actua(st.config.cuando, p.activo)) return undefined;
  const m = p.metodo && p.metodo.fase !== 'hecho' ? p.metodo : undefined;
  if (m) return agenteDeFase(st.config, m.fase);
  if (via === 'usuario' && (p.armado || debeEmpezar(st.config.cuando, texto))) return agenteDeFase(st.config, 'idea');
  return undefined;
}

/**
 * Terminó un turno en el proyecto. `fallo`: acabó con un aviso o error, se detuvo, o hay mensajes tuyos en la lista de espera
 * (entonces no se avanza solo). Devuelve el texto del siguiente turno si la app debe mandarlo, o null.
 */
export function metodoTrasTurno(clave: string, fallo: boolean): string | null {
  const pend = pendientes.get(clave);
  pendientes.delete(clave);
  const st = useMetodo.getState();
  const m = metodoActivo(st, clave);
  const avance = m ? st.leerAvance(clave) : null;
  if (!pend || !m || m.fase !== pend.fase || fallo) return null;
  // Idea y Plan solo avanzan si el agente dejó su archivo (spec.md o plan.md).
  const propio = m.fase === 'idea' ? rutas(m.carpeta).spec : m.fase === 'plan' ? rutas(m.carpeta).plan : null;
  const archivo = propio ? existeEnProyecto(clave, propio) : null;
  const r = trasTurno({ fase: m.fase, paradas: st.config.paradas, avance, hechasAntes: pend.hechasAntes, seguidos: m.seguidos, ...(archivo === null ? {} : { archivo }) });
  useMetodo.setState((s) => {
    const p = s.proyectos[clave];
    return p?.metodo ? { proyectos: { ...s.proyectos, [clave]: { ...p, metodo: { ...p.metodo, fase: r.fase, seguidos: r.seguidos } } } } : s;
  });
  if (r.aviso) {
    const nombre = clave.split('/').filter(Boolean).pop() ?? 'proyecto';
    const a = avisoFin(r.aviso, nombre, r.fase, avance);
    phoneNotice(`metodo:${clave}`, a.title, a.text, tallerRoute(clave));
  }
  return r.enviar;
}

/** Botones de la franja: cambian la fase y devuelven el texto que hay que mandar (null si solo cambia la fase). */
export function metodoAccion(clave: string, accion: 'aprobar' | 'volver' | 'saltar'): string | null {
  const st = useMetodo.getState();
  const m = metodoActivo(st, clave);
  if (!m) return null;
  if (accion === 'volver') {
    const prev = volver(m.fase);
    if (prev) st.setFase(clave, prev);
    return null;
  }
  const paso = accion === 'aprobar' ? aprobar(m.fase) : saltar();
  if (!paso) return null;
  st.setFase(clave, paso.fase);
  return paso.enviar;
}
