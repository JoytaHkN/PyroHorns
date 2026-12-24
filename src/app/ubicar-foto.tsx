import { useState } from 'react';
import { Pressable, ScrollView } from 'react-native';
import { Glass } from '@/components/glass';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { usePalette } from '@/theme/use-palette';
import { pickPhotoLocation, formatLocation, type PhotoLocationResult } from '@/lib/photo-location';
import { errorSummary } from '@/lib/log';

export default function UbicarFoto() {
  const { text, muted, ink } = usePalette();
  const [result, setResult] = useState<PhotoLocationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const pick = async () => {
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const r = await pickPhotoLocation();
      if (!r) {
        setError('La foto no tiene datos de ubicación (GPS) en sus metadatos, o se canceló la selección.');
        return;
      }
      setResult(r);
    } catch (e) {
      setError(errorSummary(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <BackHeader title="Ubicar foto" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 16 }}>
        <Glass style={{ padding: 16, borderRadius: 12, gap: 8 }}>
          <T style={{ color: text, fontSize: 15 }}>
            Elige una foto de la galería para ver dónde fue tomada. Se leen los datos GPS de la imagen (EXIF); no se sube nada a internet.
          </T>
          <Pressable
            onPress={() => void pick()}
            disabled={loading}
            accessibilityRole="button"
            style={{ alignSelf: 'center', marginTop: 8, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12, backgroundColor: ink, opacity: loading ? 0.5 : 1 }}
          >
            <T style={{ color: '#fff', fontWeight: '600', fontSize: 15 }}>
              {loading ? 'Leyendo…' : '📷 Elegir foto'}
            </T>
          </Pressable>
        </Glass>

        {error && (
          <Glass style={{ padding: 16, borderRadius: 12 }}>
            <T style={{ color: muted, fontSize: 14 }}>{error}</T>
          </Glass>
        )}

        {result && (
          <Glass style={{ padding: 16, borderRadius: 12, gap: 8 }}>
            <T style={{ color: text, fontWeight: '600', fontSize: 16, marginBottom: 4 }}>Ubicación encontrada</T>
            {formatLocation(result).split('\n').map((line, i) => (
              <T key={i} style={{ color: i === 0 ? text : muted, fontSize: i === 0 ? 15 : 13 }}>{line}</T>
            ))}
          </Glass>
        )}

        <Glass style={{ padding: 16, borderRadius: 12 }}>
          <T style={{ color: muted, fontSize: 12 }}>
            No todas las fotos tienen ubicación. Las apps de cámara pueden desactivar el GPS, y las fotos descargadas o editadas suelen perder estos datos. Las capturas de pantalla nunca incluyen ubicación.
          </T>
        </Glass>
      </ScrollView>
    </Screen>
  );
}
