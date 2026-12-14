/** Qué modelos se pueden elegir para generar la materia extra: los del teléfono ya descargados y los de la nube con llave guardada (o sin llave), con los gratuitos marcados. */
import { CLOUD_COMPANIES } from '@/data/cloud-catalog';
import { CLOUD_MODELS, LOCAL_MODELS, canChat, modelById } from '@/data/models';
import { getCloudKey } from '@/lib/cloud';
import { isFree } from '@/lib/materia-nube';
import { locateModel } from '@/lib/native';

export interface Choice {
  id: string;
  label: string;
  /** Lo que se escribe sale del teléfono. */
  cloud: boolean;
  free: boolean;
  /** Empresa (para agrupar). */
  group: string;
}

export async function availableChoices(): Promise<Choice[]> {
  const out: Choice[] = LOCAL_MODELS.filter((m) => canChat(m) && locateModel(m.file)).map((m) => ({ id: m.id, label: m.name, cloud: false, free: true, group: 'En el teléfono' }));
  for (const c of CLOUD_COMPANIES) {
    if (!c.keyless && !(await getCloudKey(c.id).catch(() => null))) continue;
    for (const m of CLOUD_MODELS.filter((x) => x.cloud?.provider === c.id)) out.push({ id: m.id, label: m.name, cloud: true, free: isFree(m, c.keyless), group: c.name });
  }
  return out;
}

/** Cómo se llama el modelo guardado (aunque ya no esté disponible). */
export const choiceName = (id: string): string => (id ? modelById(id).name : 'El del chat');
