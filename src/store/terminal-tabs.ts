/** Las pestañas de la terminal de cada sistema (cada una es su propia sesión). No se guardan: las sesiones mueren al cerrar la app. */
import { create } from 'zustand';

/** La primera pestaña es la sesión de siempre (`debian`); las otras, `debian#t2`, `debian#t3`… */
export const tabKey = (distro: string, n: number): string => (n === 1 ? distro : `${distro}#t${n}`);

export const MAX_TABS = 6;

interface Tabs {
  ids: number[];
  active: number;
  next: number;
}

interface State {
  byDistro: Record<string, Tabs>;
  open: (distro: string) => void;
  select: (distro: string, n: number) => void;
  /** Quita la pestaña; devuelve la clave de su sesión para cerrarla. La última no se quita (se reinicia desde fuera). */
  close: (distro: string, n: number) => string;
}

const initial = (): Tabs => ({ ids: [1], active: 1, next: 2 });

export const useTerminalTabs = create<State>((set, get) => ({
  byDistro: {},
  open: (distro) =>
    set((s) => {
      const t = s.byDistro[distro] ?? initial();
      if (t.ids.length >= MAX_TABS) return s;
      return { byDistro: { ...s.byDistro, [distro]: { ids: [...t.ids, t.next], active: t.next, next: t.next + 1 } } };
    }),
  select: (distro, n) =>
    set((s) => {
      const t = s.byDistro[distro] ?? initial();
      return t.ids.includes(n) ? { byDistro: { ...s.byDistro, [distro]: { ...t, active: n } } } : s;
    }),
  close: (distro, n) => {
    const t = get().byDistro[distro] ?? initial();
    if (t.ids.length > 1) {
      const ids = t.ids.filter((i) => i !== n);
      const active = t.active === n ? ids[Math.max(0, t.ids.indexOf(n) - 1)]! : t.active;
      set((s) => ({ byDistro: { ...s.byDistro, [distro]: { ...t, ids, active } } }));
    }
    return tabKey(distro, n);
  },
}));

export const tabsOf = (distro: string): Tabs => useTerminalTabs.getState().byDistro[distro] ?? initial();
