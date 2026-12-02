/** «Gestor de archivos +» como gestor de archivos por defecto, hasta que haya una solución mejor (pedido del usuario, 2026-12-02). */
import { router } from 'expo-router';
import { parseFoundApp, type FoundApp } from '@/lib/files-app-parse';
import { useSettings } from '@/store/settings';
import { findLauncherApp, launchApp } from '@pyrohorns/llama';

/** Nombres con que aparece en el teléfono (en español y en inglés). */
export const FILE_MANAGER_LABELS = ['Gestor de archivos +', 'Gestor de archivos+', 'File Manager +', 'File Manager+'];

export const findFileManager = (): FoundApp | null => parseFoundApp(findLauncherApp(FILE_MANAGER_LABELS));

/** Abre los archivos: el Gestor de archivos + si se eligió y está instalado; si no, el explorador de PyroHorns. */
export function openFiles(): 'gestor' | 'propio' {
  if (useSettings.getState().filesApp === 'gestor') {
    const app = findFileManager();
    if (app && launchApp(app.package)) return 'gestor';
  }
  router.push('/files');
  return 'propio';
}
