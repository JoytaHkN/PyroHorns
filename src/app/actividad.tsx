import { useCallback, useState } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { Chips } from '@/components/chips';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { COLOR_ERROR } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';
import { useActividad, type Actividad, type ActividadEstado } from '@/store/actividad';

type Filtro = 'todas' | ActividadEstado;

const FILTROS: { id: Filtro; label: string }[] = [
  { id: 'todas', label: 'Todas' },
  { id: 'ejecutando', label: 'En curso' },
  { id: 'pendiente', label: 'Pendientes' },
  { id: 'completada', label: 'Completadas' },
  { id: 'error', label: 'Errores' },
  { id: 'cancelada', label: 'Canceladas' },
];

const ICONO_ESTADO: Record<ActividadEstado, string> = {
  pendiente: '⏳',
  ejecutando: '▶️',
  completada: '✅',
  error: '❌',
  cancelada: '🚫',
};

const COLOR_ESTADO: Record<ActividadEstado, string | null> = {
  pendiente: null,
  ejecutando: '#3B82F6',
  completada: '#22C55E',
  error: COLOR_ERROR,
  cancelada: null,
};

function formatTiempo(ts: number): string {
  const d = new Date(ts);
  const hoy = new Date();
  const mismodia = d.toDateString() === hoy.toDateString();
  const h = d.getHours().toString().padStart(2, '0');
  const m = d.getMinutes().toString().padStart(2, '0');
  if (mismodia) return `${h}:${m}`;
  return `${d.getDate()}/${d.getMonth() + 1} ${h}:${m}`;
}

function formatDuracion(inicio: number, fin?: number): string | null {
  const ms = (fin ?? Date.now()) - inicio;
  if (ms < 1000) return null;
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const min = Math.floor(s / 60);
  return min < 60 ? `${min} min ${s % 60} s` : `${Math.floor(min / 60)} h ${min % 60} min`;
}

function ItemActividad({ item, onPress }: { item: Actividad; onPress: () => void }) {
  const pal = usePalette();
  const color = COLOR_ESTADO[item.estado];
  return (
    <Pressable hitSlop={8} onPress={onPress} style={{ paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 0.5, borderBottomColor: pal.line }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T size={16}>{ICONO_ESTADO[item.estado]}</T>
        <View style={{ flex: 1 }}>
          <T size={14} weight="semibold" numberOfLines={1}>{item.titulo}</T>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 2 }}>
            <T size={11} tone="muted">{item.origen}</T>
            <T size={11} tone="muted">{formatTiempo(item.inicio)}</T>
            {formatDuracion(item.inicio, item.fin) ? <T size={11} tone="muted">{formatDuracion(item.inicio, item.fin)}</T> : null}
          </View>
        </View>
        {color ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} /> : null}
      </View>
      {item.resultado && item.estado !== 'ejecutando' ? <T size={12} tone="muted" numberOfLines={2} style={{ marginTop: 4, marginLeft: 32 }}>{item.resultado}</T> : null}
      {item.error ? <T size={12} tone="error" style={{ marginTop: 2, marginLeft: 32 }} numberOfLines={2}>{item.error}</T> : null}
    </Pressable>
  );
}

export default function CentroActividad() {
  const router = useRouter();
  const items = useActividad((s) => s.items);
  const limpiar = useActividad((s) => s.limpiar);
  const eliminar = useActividad((s) => s.eliminar);
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [detalle, setDetalle] = useState<Actividad | null>(null);

  const filtradas = filtro === 'todas' ? items : items.filter((x) => x.estado === filtro);

  const abrirDetalle = useCallback((item: Actividad) => setDetalle(item), []);
  const cerrarDetalle = useCallback(() => setDetalle(null), []);

  const confirmarLimpieza = () =>
    Alert.alert('Limpiar historial', '¿Borrar todas las actividades registradas?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Borrar', style: 'destructive', onPress: limpiar },
    ]);

  const enCurso = items.filter((x) => x.estado === 'ejecutando').length;
  const errores = items.filter((x) => x.estado === 'error').length;

  return (
    <Screen>
      <BackHeader title="Centro de actividad" subtitle={enCurso ? `${enCurso} en curso` : errores ? `${errores} con error` : `${items.length} registradas`} />
      <View style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
        <Chips values={FILTROS} value={filtro} onPick={setFiltro} />
      </View>
      {filtradas.length === 0 ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 }}>
          <T size={14} tone="muted">{filtro === 'todas' ? 'No hay actividades registradas.' : `No hay actividades con estado «${filtro}».`}</T>
        </View>
      ) : (
        <FlatList
          data={filtradas}
          keyExtractor={(x) => x.id}
          renderItem={({ item }) => <ItemActividad item={item} onPress={() => abrirDetalle(item)} />}
          contentContainerStyle={{ paddingBottom: 32 }}
        />
      )}
      {items.length > 0 ? (
        <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
          <Pressable hitSlop={8} onPress={confirmarLimpieza} style={{ alignItems: 'center', paddingVertical: 10 }}>
            <T size={13} tone="muted">Limpiar historial</T>
          </Pressable>
        </View>
      ) : null}
      {detalle ? (
        <DetalleActividad item={detalle} onClose={cerrarDetalle} onDelete={() => { eliminar(detalle.id); cerrarDetalle(); }} onNavigate={detalle.ruta ? () => { cerrarDetalle(); router.push(detalle.ruta!); } : undefined} />
      ) : null}
    </Screen>
  );
}

function DetalleActividad({ item, onClose, onDelete, onNavigate }: { item: Actividad; onClose: () => void; onDelete: () => void; onNavigate?: () => void }) {
  const pal = usePalette();
  return (
    <Pressable onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 }}>
      <Pressable onPress={(e) => e.stopPropagation()} style={{ maxHeight: '80%' }}>
        <Glass style={{ borderRadius: 16, padding: 20, gap: 12, flexShrink: 1 }}>
          {/* Un resultado o un error largos se desplazan; los botones quedan siempre a la vista. */}
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T size={20}>{ICONO_ESTADO[item.estado]}</T>
            <T size={16} weight="bold" style={{ flex: 1 }}>{item.titulo}</T>
          </View>
          {item.descripcion ? <T size={13} tone="muted">{item.descripcion}</T> : null}
          <View style={{ gap: 4 }}>
            <Row label="Origen" value={item.origen} />
            <Row label="Estado" value={item.estado.charAt(0).toUpperCase() + item.estado.slice(1)} />
            <Row label="Inicio" value={formatTiempo(item.inicio)} />
            {item.fin ? <Row label="Fin" value={formatTiempo(item.fin)} /> : null}
            {formatDuracion(item.inicio, item.fin) ? <Row label="Duración" value={formatDuracion(item.inicio, item.fin)!} /> : null}
          </View>
          {item.resultado ? (
            <View>
              <T size={12} weight="semibold" tone="muted">Resultado</T>
              <T size={13} selectable style={{ marginTop: 2 }}>{item.resultado}</T>
            </View>
          ) : null}
          {item.error ? (
            <View>
              <T size={12} weight="semibold" tone="error">Error</T>
              <T size={13} selectable tone="error" style={{ marginTop: 2 }}>{item.error}</T>
            </View>
          ) : null}
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 8, justifyContent: 'flex-end' }}>
            {onNavigate ? (
              <Pressable hitSlop={8} onPress={onNavigate} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, backgroundColor: pal.surface2 }}>
                <T size={13} weight="semibold">Ir al origen</T>
              </Pressable>
            ) : null}
            <Pressable hitSlop={8} onPress={onDelete} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 }}>
              <T size={13} tone="error">Eliminar</T>
            </Pressable>
            <Pressable hitSlop={8} onPress={onClose} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, backgroundColor: pal.surface2 }}>
              <T size={13} weight="semibold">Cerrar</T>
            </Pressable>
          </View>
        </Glass>
      </Pressable>
    </Pressable>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <T size={12} weight="semibold" tone="muted" style={{ width: 70 }}>{label}</T>
      <T size={12} style={{ flex: 1 }}>{value}</T>
    </View>
  );
}
