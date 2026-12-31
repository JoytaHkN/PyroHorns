import { openFiles } from '@/lib/files-app';
import { abrirPantallaPc } from '@/lib/pantalla-pc';

/** Las acciones especiales de Explorar (`Herramienta.accionEspecial`), las mismas en la pantalla, el panel lateral y los favoritos. */
export const accionesHerramienta = {
  openFiles,
  /** P064: «Ver la pantalla del PC» abre RustDesk con el PC. */
  pantallaPc: () => void abrirPantallaPc(),
};
