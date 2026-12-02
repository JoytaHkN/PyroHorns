/** Lo que devuelve el módulo nativo al buscar una app por su nombre. Puro. */
export interface FoundApp {
  package: string;
  label: string;
}

export function parseFoundApp(raw: string): FoundApp | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<FoundApp>;
    return typeof d.package === 'string' && d.package ? { package: d.package, label: typeof d.label === 'string' ? d.label : d.package } : null;
  } catch {
    return null;
  }
}

