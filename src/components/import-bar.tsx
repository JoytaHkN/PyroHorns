/**
 * La barra de avance de una carga de archivos (Cuadernos, Materia, Escáner, Mis documentos): lo que está haciendo,
 * botón de detener, barra, porcentaje y «archivo k de N». Sin fracción (null) solo se ve el indicador y el texto.
 */
import { View } from 'react-native';
import { percent } from '@/lib/import-progress';
import { Glass } from './glass';
import { ProgressBar } from './list';
import { Pill } from './premium';
import { T } from './text';
import { Spinner } from './spinner';

export function ImportBar({
  text,
  fraction,
  file = 0,
  files = 0,
  onStop,
  stopLabel = 'Detener',
}: {
  text: string;
  fraction: number | null;
  file?: number;
  files?: number;
  onStop?: () => void;
  stopLabel?: string;
}) {
  return (
    <Glass style={{ borderRadius: 18, padding: 12, gap: 4 }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Spinner />
        <T size={13} style={{ flex: 1 }} numberOfLines={2}>{text}</T>
        {onStop ? <Pill small label={stopLabel} onPress={onStop} /> : null}
      </View>
      {fraction !== null ? (
        <>
          <ProgressBar value={fraction} />
          <T size={11} tone="muted" accessibilityLabel={`Avance ${percent(fraction)}`}>
            {`${percent(fraction)}${files > 1 && file ? ` · archivo ${file} de ${files}` : ''}`}
          </T>
        </>
      ) : null}
    </Glass>
  );
}
