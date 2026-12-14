/** Las carpetas de Drive que la app vigila para tu materia: qué se vio la última vez y qué material extra ya se generó. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ArtifactId } from '@/lib/estudio';
import type { Mode } from '@/lib/materia-nube';
import { persistStorage } from './storage';

export interface DriveLink {
  id: string;
  name: string;
  folderId: string;
  key: string;
  mode: Mode;
  /** La asignatura (o biblioteca) donde va todo, o la de los archivos sueltos en el modo «subcarpetas». */
  library: string;
  generators: ArtifactId[];
  /** Vacío: el modelo que tengas en el chat (solo si es del teléfono). Si no, un modelo elegido (puede ser de la nube). */
  modelId: string;
  /** Revisar sola, cargando y con wifi. */
  auto: boolean;
  /** Ruta → firma de la última versión leída. */
  seen: Record<string, string>;
  /** Lo ya generado (claves de `madeKey`). */
  made: Record<string, 1>;
  last: number;
  report: string;
}

interface State {
  links: DriveLink[];
  add: (link: Omit<DriveLink, 'id' | 'seen' | 'made' | 'last' | 'report'>) => string;
  patch: (id: string, change: Partial<DriveLink>) => void;
  remove: (id: string) => void;
}

/** Tope de claves guardadas de lo generado (las más viejas se sueltan). */
export const MAX_MADE = 3000;

export const useMateriaNube = create<State>()(
  persist(
    (set) => ({
      links: [],
      add: (link) => {
        const id = `${Date.now()}`;
        set((s) => ({ links: [...s.links, { ...link, id, seen: {}, made: {}, last: 0, report: '' }] }));
        return id;
      },
      patch: (id, change) => set((s) => ({ links: s.links.map((l) => (l.id === id ? { ...l, ...change } : l)) })),
      remove: (id) => set((s) => ({ links: s.links.filter((l) => l.id !== id) })),
    }),
    { name: 'pyrohorns-materia-nube', storage: persistStorage, version: 1 },
  ),
);
