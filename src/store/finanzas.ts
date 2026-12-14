/** Ajustes de Finanzas (se guardan sin cifrar: no llevan plata ni nombres). */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AutoAgent, Entry } from '@/lib/finanzas-auto';
import { LOG_MAX } from '@/lib/finanzas-auto';
import { persistStorage } from './storage';

interface State {
  /** Mostrar puntos en lugar de saldos y totales. */
  hide: boolean;
  setHide: (hide: boolean) => void;
  /** Aviso a la hora elegida si ese día no anotaste nada. */
  eveningNudge: boolean;
  nudgeTime: string;
  /** Aviso diario para revisar que los saldos coinciden. */
  balanceCheck: boolean;
  checkTime: string;
  /** Avisos de los vencimientos de préstamos. */
  dueReminders: boolean;
  /** Avisos programados por Finanzas, para quitar los que ya no corresponden. */
  noticeIds: string[];
  /** Última vez que se confirmó la revisión de saldos (AAAA-MM-DD). */
  lastCheck: string;
  /** Copia diaria en una carpeta elegida. */
  autoBackup: boolean;
  backupFolder: string;
  lastBackup: string;
  /** Categorías que agregaste tú. */
  customCategories: { gasto: string[]; ingreso: string[] };
  /** Con qué período se abre el inicio. */
  homeSpan: 'dia' | 'mes' | 'anio';
  /** Día del mes en que empieza tu período (el día de pago): 1 = el mes del calendario. */
  payDay: number;
  /** Qué períodos busca «Obtener»: el actual, el anterior o los dos. */
  fetchSpan: 'actual' | 'anterior' | 'ambos';
  /** Qué se ve en el centro de la dona. */
  donutCenter: 'gastado' | 'queda' | 'entro';
  /** Vibración corta al guardar y al tocar una categoría. */
  haptics: boolean;
  hapticStrength: 'suave' | 'normal' | 'fuerte';
  /** Actualizar sola al abrir la app: con Claude Code, con Codex o nada. */
  autoFetch: AutoAgent;
  /** Hasta cuándo ya se pidió todo (0: aún no se pidió el año). */
  coveredUntil: number;
  lastTry: number;
  failures: number;
  /** Las últimas peticiones, de la más nueva a la más vieja. */
  fetchLog: Entry[];
  /** Si las reglas no entienden un aviso del correo, un modelo lo lee. */
  modelParser: boolean;
  /** Qué modelo: vacío = el del chat (si es del teléfono); si no, el elegido (puede ser de la nube). */
  parserModel: string;
  note: (entry: Entry) => void;
  set: (patch: Partial<Omit<State, 'set' | 'setHide' | 'note'>>) => void;
}

export const useFinanzas = create<State>()(
  persist(
    (set) => ({
      hide: false,
      setHide: (hide) => set({ hide }),
      eveningNudge: false,
      nudgeTime: '21:00',
      balanceCheck: true,
      checkTime: '09:00',
      dueReminders: true,
      noticeIds: [],
      lastCheck: '',
      autoBackup: false,
      backupFolder: '',
      lastBackup: '',
      customCategories: { gasto: [], ingreso: [] },
      homeSpan: 'mes',
      payDay: 1,
      fetchSpan: 'actual',
      donutCenter: 'gastado',
      haptics: true,
      hapticStrength: 'normal',
      autoFetch: 'claude',
      coveredUntil: 0,
      lastTry: 0,
      failures: 0,
      fetchLog: [],
      modelParser: true,
      parserModel: '',
      note: (entry) => set((s) => ({ fetchLog: [entry, ...s.fetchLog].slice(0, LOG_MAX) })),
      set: (patch) => set(patch),
    }),
    { name: 'pyrohorns-finanzas', storage: persistStorage, version: 1 },
  ),
);
