import { useEffect, useRef, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Collapsible } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { usePalette } from '@/theme/use-palette';
import { pedirPermisoUbicacion, pickAllPhotoLocations, pickAllFromFiles, mapsUrl, type PhotoLocationResult, type PhotoPickItem } from '@/lib/photo-location';
import { ETIQUETA_CONFIANZA, PASOS_GEO, formatRadio, osmUrlDeCoordenadas, type GeoDeduccion } from '@/lib/geo-sleuth';
import { deducirUbicacionSinGps } from '@/lib/geo-sleuth-run';
import { errorSummary } from '@/lib/log';
import { DescribirFotoSheet } from '@/components/describir-foto-sheet';

function LocationCard({ r, onDescribir }: { r: PhotoLocationResult; onDescribir: (uri: string) => void }) {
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

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <T size={12} tone="muted">📌 Trae ubicación GPS</T>
      </View>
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
      {r.uri ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Pill small label="✨ Describir la foto" onPress={() => onDescribir(r.uri!)} />
        </View>
      ) : null}
    </Glass>
  );
}

function PasosEnVivo({ paso, terminado }: { paso: number; terminado: boolean }) {
  const { muted } = usePalette();
  return (
    <View style={{ gap: 5 }}>
      {PASOS_GEO.map((texto, i) => {
        const hecho = terminado || i < paso;
        const actual = !terminado && i === paso;
        return (
          <View key={texto} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T size={13} weight="semibold" style={{ color: hecho || actual ? '#1f7a4d' : muted, width: 16 }}>{hecho ? '✓' : actual ? '…' : '○'}</T>
            <T size={13} style={{ flex: 1 }} tone={hecho || actual ? undefined : 'muted'}>{texto}</T>
          </View>
        );
      })}
    </View>
  );
}

function Razones({ res }: { res: GeoDeduccion }) {
  return (
    <View style={{ gap: 8, marginTop: 4 }}>
      {res.reasons.length > 0 ? (
        <View style={{ gap: 5 }}>
          {res.reasons.map((r, i) => (
            <T key={`${i}-${r.slice(0, 12)}`} size={13}>• {r}</T>
          ))}
        </View>
      ) : (
        <T size={13} tone="muted">El agente no detalló las pistas en el archivo de resultado.</T>
      )}
      {res.alternatives.length > 0 && (
        <View style={{ gap: 4 }}>
          <T size={12} weight="semibold" tone="muted">Otras posibilidades que quedaron detrás</T>
          {res.alternatives.map((a, i) => <T key={`alt-${i}`} size={12} tone="muted">• {a}</T>)}
        </View>
      )}
      {res.missing ? <T size={12} tone="muted">Para afinar: {res.missing}</T> : null}
      <T size={11} tone="muted">Es una deducción por pistas de la imagen, no una lectura GPS: puede equivocarse.</T>
    </View>
  );
}

function NoGpsCard({ uri, date, why, onDescribir }: { uri: string; date: string | null; why?: string | undefined; onDescribir: (uri: string) => void }) {
  const pal = usePalette();
  const [res, setRes] = useState<GeoDeduccion | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showWhy, setShowWhy] = useState(false);
  const [paso, setPaso] = useState(0);
  const [agente, setAgente] = useState<string | null>(null);
  const [detalle, setDetalle] = useState<string | null>(null);
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => () => ctrl.current?.abort(), []);

  const deducir = async () => {
    if (busy) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setBusy(true);
    setError(null);
    setShowWhy(false);
    setPaso(0);
    setAgente(null);
    setDetalle(null);
    try {
      const r = await deducirUbicacionSinGps(uri, {
        signal: c.signal,
        onTurno: (a) => setAgente(a),
        onPaso: (p) => setPaso(p),
        onDetalle: (d) => setDetalle(d),
      });
      if (c.signal.aborted) return;
      setRes(r);
      if (!r.ok) setShowWhy(true);
    } catch (e) {
      if (!c.signal.aborted) setError(errorSummary(e));
    } finally {
      if (ctrl.current === c) {
        setBusy(false);
        ctrl.current = null;
      }
    }
  };

  const cancelar = () => {
    ctrl.current?.abort();
    ctrl.current = null;
    setBusy(false);
    setDetalle(null);
  };

  return (
    <Glass style={{ padding: 16, borderRadius: 16, gap: 10 }}>
      {uri ? <Image source={{ uri }} style={{ width: '100%', height: 140, borderRadius: 12 }} resizeMode="cover" /> : null}

      <View style={{ gap: 2 }}>
        <T size={15} weight="semibold">Esta foto no trae ubicación.</T>
        <T size={12} tone="muted">{why ?? 'Se puede deducir el lugar por las pistas de la imagen.'}{date ? ` · 📅 ${date}` : ''}</T>
      </View>

      {!res && !busy && (
        <>
          <T size={11} tone="muted">
            Usa geo-sleuth con OpenCode o Claude Code en Debian (si falta geo-sleuth o `uv` los instala fijados). Para buscar pistas, la foto o recortes se envían a buscadores de imágenes externos (Baidu/Yandex) y se consultan mapas públicos: úsalo con tus propias fotos.
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <Pill primary label="✨ Deducir ubicación con IA" onPress={() => void deducir()} />
            <Pill label="✨ Describir la foto" onPress={() => onDescribir(uri)} />
          </View>
        </>
      )}

      {busy && (
        <View style={{ gap: 10, borderRadius: 12, padding: 12, backgroundColor: pal.surface2 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <T size={12} tone="muted" style={{ flex: 1 }}>{agente ? `Trabajando con ${agente}` : 'Preparando Debian…'}</T>
            <Pill small label="Cancelar" onPress={cancelar} />
          </View>
          <PasosEnVivo paso={paso} terminado={false} />
          {detalle ? <T size={11} tone="muted" numberOfLines={2}>{detalle}</T> : null}
          <T size={11} tone="muted">Puede tardar varios minutos (la primera vez instala dependencias de Python). Sigue en segundo plano; el aviso de trabajo te trae de vuelta.</T>
        </View>
      )}

      {res && !busy && (
        <View style={{ gap: 10 }}>
          <PasosEnVivo paso={PASOS_GEO.length - 1} terminado />
          <View style={{ borderRadius: 12, padding: 12, backgroundColor: pal.surface2, gap: 8 }}>
            {res.ok && res.lat != null && res.lon != null ? (
              <>
                <T size={16} weight="semibold">{res.place}</T>
                <T size={12} tone="muted">
                  Confianza {ETIQUETA_CONFIANZA[res.confidence]} · {res.level} · radio {formatRadio(res.radiusMeters)} · lo hizo {res.agent}
                </T>
                <T size={11} tone="muted">🌐 {res.lat.toFixed(5)}, {res.lon.toFixed(5)}</T>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 }}>
                  <Pill primary small label="🗺 Ver en el mapa" onPress={() => void Linking.openURL(osmUrlDeCoordenadas(res.lat!, res.lon!))} />
                  <Pill small label={showWhy ? 'Ocultar por qué' : 'Por qué cree esto'} onPress={() => setShowWhy((v) => !v)} />
                  <Pill small label="Repetir" onPress={() => void deducir()} />
                </View>
                {showWhy && <Razones res={res} />}
              </>
            ) : (
              <>
                <T size={15} weight="semibold">No pude fijar un punto con seguridad</T>
                <T size={12} tone="muted">Lo intentó {res.agent} y prefirió no inventar coordenadas{res.level ? ` (nivel estimado: ${res.level})` : ''}.</T>
                {res.missing ? <T size={13}>{res.missing}</T> : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Pill small label={showWhy ? 'Ocultar detalle' : 'Pistas y detalle'} onPress={() => setShowWhy((v) => !v)} />
                  <Pill small label="Intentar de nuevo" onPress={() => void deducir()} />
                </View>
                {showWhy && <Razones res={res} />}
              </>
            )}
          </View>
        </View>
      )}

      {error && !busy ? (
        <View style={{ gap: 8, borderRadius: 12, padding: 12, backgroundColor: pal.surface2 }}>
          <T size={13} tone="error" selectable>{error}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Pill small primary label="Reintentar" onPress={() => void deducir()} />
          </View>
        </View>
      ) : null}
    </Glass>
  );
}

export default function UbicarFoto() {
  const [items, setItems] = useState<PhotoPickItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [describir, setDescribir] = useState<string | null>(null);
  const [verInfo, setVerInfo] = useState(false);

  const pick = async (desdeArchivos = false) => {
    setError(null);
    setItems([]);
    setLoading(true);
    try {
      // P121: si Android no da el permiso (sobre todo si ya lo negaste antes, y entonces ni muestra el diálogo), se dice y se lleva a Ajustes.
      if (!(await pedirPermisoUbicacion())) {
        const seguir = await new Promise<boolean>((resolve) =>
          Alert.alert(
            'Falta el permiso «Ubicación de multimedia»',
            'Sin él, Android borra el GPS de las fotos y aquí no se puede leer.\n\nAjustes → Permisos → «Fotos y videos» (Permitir todo) y «Ubicación de multimedia» (Permitir). En Huawei sale dentro de «Localización»: «Permitir solo durante el uso» y «Ubicación precisa» activada. Luego vuelve y elige la foto.',
            [
              { text: 'Seguir sin él', style: 'cancel', onPress: () => resolve(true) },
              { text: 'Abrir Ajustes', onPress: () => { void Linking.openSettings(); resolve(false); } },
            ],
          ),
        );
        if (!seguir) return;
      }
      const r = await (desdeArchivos ? pickAllFromFiles() : pickAllPhotoLocations());
      if (r.canceled) return;
      if (r.items.length === 0) {
        setError('No elegiste ninguna foto.');
        return;
      }
      setItems(r.items);
    } catch (e) {
      setError(errorSummary(e));
    } finally {
      setLoading(false);
    }
  };

  const conGps = items.filter((i) => !i.noGps && i.gps).length;
  const sinGps = items.length - conGps;

  return (
    <Screen>
      <BackHeader title="Ubicar foto" subtitle="Dónde se tomó, por su GPS o por pistas de la imagen" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 14 }}>
        {/* P097: manda «elige fotos»; el porqué de las fotos sin ubicación queda en «ℹ». */}
        <Glass raised fire style={{ padding: 16, borderRadius: 26, gap: 10 }}>
          <T size={11} weight="bold" tone="muted" style={{ letterSpacing: 1.4 }}>ELIGE UNA O VARIAS FOTOS</T>
          <T size={13}>Si traen GPS, las leo al momento y busco la localidad cercana sin internet. Si no lo traen, puedes pedir que deduzca el lugar por pistas de la imagen.</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Pill primary label={loading ? 'Leyendo…' : '📷 Elegir fotos'} disabled={loading} onPress={() => void pick()} />
            <Pill label="📂 Archivos" disabled={loading} onPress={() => void pick(true)} />
          </View>
          <T size={11} tone="muted">«Archivos» conserva la ubicación del archivo original, por si el selector de fotos la borra.</T>
        </Glass>

        {error && (
          <Glass style={{ padding: 16, borderRadius: 12 }}>
            <T size={14} tone="muted" selectable>{error}</T>
          </Glass>
        )}

        {items.length > 0 && (
          <T weight="semibold" size={14}>
            {items.length === 1 ? (conGps ? 'Ubicación GPS encontrada' : '1 foto sin GPS') : `${items.length} fotos: ${conGps} con GPS · ${sinGps} sin GPS`}
          </T>
        )}

        {items.map((it, i) =>
          it.gps && !it.noGps ? (
            <LocationCard key={`gps-${it.gps.lat}-${it.gps.lon}-${i}`} r={{ gps: it.gps, near: it.near, date: it.date, uri: it.uri }} onDescribir={setDescribir} />
          ) : (
            <NoGpsCard key={`nogps-${it.uri}-${i}`} uri={it.uri} date={it.date} why={it.why} onDescribir={setDescribir} />
          ),
        )}

        <Collapsible title="ℹ ¿Por qué mi foto no trae ubicación?" open={verInfo} onToggle={() => setVerInfo(!verInfo)}>
          <View style={{ padding: 12 }}>
            <T size={12} tone="muted">
              No todas las fotos tienen ubicación. Las apps de cámara pueden desactivar el GPS, y las fotos descargadas o editadas suelen perder estos datos. Las capturas de pantalla nunca incluyen ubicación.{'\n\n'}WhatsApp, Telegram y otras apps de mensajería eliminan los datos GPS al enviar fotos. Si necesitas conservar la ubicación exacta, envía la foto como archivo (documento) en vez de como imagen; o usa «Deducir ubicación con IA» como estimación aproximada.
          </T>
          </View>
        </Collapsible>
      </ScrollView>
      <DescribirFotoSheet uri={describir} onClose={() => setDescribir(null)} />
    </Screen>
  );
}
