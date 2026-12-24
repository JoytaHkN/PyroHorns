import { useState } from 'react';
import { Image, Linking, Pressable, ScrollView, View } from 'react-native';
import { Glass } from '@/components/glass';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { usePalette } from '@/theme/use-palette';
import { pickPhotoLocations, mapsUrl, type PhotoLocationResult } from '@/lib/photo-location';
import { errorSummary } from '@/lib/log';

function LocationCard({ r }: { r: PhotoLocationResult }) {
  const { text, muted, ink } = usePalette();
  const coords = `${r.gps.lat.toFixed(6)}, ${r.gps.lon.toFixed(6)}`;

  const openMaps = () => {
    void Linking.openURL(mapsUrl(r.gps));
  };

  return (
    <Glass style={{ padding: 16, borderRadius: 16, gap: 10 }}>
      {r.uri ? (
        <Image source={{ uri: r.uri }} style={{ width: '100%', height: 160, borderRadius: 10 }} resizeMode="cover" />
      ) : null}

      {r.near.length > 0 && (
        <View style={{ gap: 4 }}>
          {r.near.map((p, i) => (
            <View key={`${p.name}-${i}`} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <T size={14} style={{ color: i === 0 ? text : muted }}>
                {i === 0 ? '📍 ' : '   '}{p.name} ({p.cc}) — {p.km.toFixed(1)} km {p.dir}
              </T>
            </View>
          ))}
        </View>
      )}

      <Pressable onPress={openMaps} accessibilityRole="link" accessibilityHint="Abrir en mapas" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <T size={14} style={{ color: ink }}>🌐 {coords}</T>
        <T size={11} style={{ color: ink, textDecorationLine: 'underline' }}>Abrir en mapas</T>
      </Pressable>

      {r.date && <T size={13} style={{ color: muted }}>📅 {r.date}</T>}
    </Glass>
  );
}

export default function UbicarFoto() {
  const { text, muted, ink } = usePalette();
  const [results, setResults] = useState<PhotoLocationResult[]>([]);
  const [noGps, setNoGps] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const pick = async () => {
    setError(null);
    setResults([]);
    setNoGps(0);
    setLoading(true);
    try {
      const r = await pickPhotoLocations();
      if (r.length === 0) {
        setError('Ninguna foto seleccionada tiene datos de ubicación (GPS) en sus metadatos, o se canceló la selección.');
        return;
      }
      setResults(r);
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
        <Glass style={{ padding: 16, borderRadius: 16, gap: 8 }}>
          <T style={{ color: text, fontSize: 15 }}>
            Elige una o varias fotos de la galería para ver dónde fueron tomadas. Se leen los datos GPS de la imagen (EXIF); no se sube nada a internet.
          </T>
          <Pressable
            onPress={() => void pick()}
            disabled={loading}
            accessibilityRole="button"
            style={{ alignSelf: 'center', marginTop: 8, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12, backgroundColor: ink, opacity: loading ? 0.5 : 1 }}
          >
            <T style={{ color: '#fff', fontWeight: '600', fontSize: 15 }}>
              {loading ? 'Leyendo…' : '📷 Elegir fotos'}
            </T>
          </Pressable>
        </Glass>

        {error && (
          <Glass style={{ padding: 16, borderRadius: 12 }}>
            <T style={{ color: muted, fontSize: 14 }}>{error}</T>
          </Glass>
        )}

        {results.length > 0 && (
          <T weight="semibold" size={14} style={{ color: text }}>
            {results.length === 1 ? 'Ubicación encontrada' : `${results.length} fotos con ubicación`}
            {noGps > 0 ? ` · ${noGps} sin GPS` : ''}
          </T>
        )}

        {results.map((r, i) => <LocationCard key={`${r.gps.lat}-${r.gps.lon}-${i}`} r={r} />)}

        <Glass style={{ padding: 16, borderRadius: 12 }}>
          <T style={{ color: muted, fontSize: 12 }}>
            No todas las fotos tienen ubicación. Las apps de cámara pueden desactivar el GPS, y las fotos descargadas o editadas suelen perder estos datos. Las capturas de pantalla nunca incluyen ubicación.{'\n\n'}WhatsApp, Telegram y otras apps de mensajería eliminan los datos GPS al enviar fotos. Si necesitas conservar la ubicación, envía la foto como archivo (documento) en vez de como imagen.
          </T>
        </Glass>
      </ScrollView>
    </Screen>
  );
}
