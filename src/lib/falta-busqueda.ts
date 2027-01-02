/** Aviso único cuando falta el modelo de búsqueda (P116): ofrece bajarlo ahí mismo, en vez de mandar a «Crear biblioteca». */
import { Alert } from '@/components/dialog';
import { EMBED_MODEL_ID } from '@/lib/documents';
import { downloadModel } from '@/store/downloads';

export const TEXTO_FALTA_BUSQUEDA =
  'Hace falta para buscar en tus textos y archivos. Son 219 MB, se bajan una sola vez y después funciona sin internet.';

/** Muestra el aviso. `alTerminar` se llama cuando el modelo ya está descargado (para seguir con lo que se estaba haciendo). */
export function avisarFaltaModeloBusqueda(alTerminar?: () => void): void {
  Alert.alert('Falta el modelo de búsqueda', TEXTO_FALTA_BUSQUEDA, [
    { text: 'Ahora no', style: 'cancel' },
    {
      text: 'Descargar (219 MB)',
      onPress: () => {
        void downloadModel(EMBED_MODEL_ID)
          .then(() => {
            Alert.notice('Modelo de búsqueda', 'Listo: ya puedes agregar textos y archivos.');
            alTerminar?.();
          })
          .catch((e: unknown) => Alert.alert('No se pudo descargar', e instanceof Error ? e.message : 'Revisa tu conexión y vuelve a intentarlo.'));
      },
    },
  ]);
}
