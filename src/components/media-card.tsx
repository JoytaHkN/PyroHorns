/**
 * Piezas «premium» para listas de archivos (descargas de videos e imágenes, historiales): miniatura grande con relieve y ▶,
 * insignia de estado con color, metadatos en fichas, acción principal con degradado y «quitar» como botón de icono de 48 dp.
 * Comparten el vidrio, los relieves y la paleta del resto de la app (pedido P086).
 */
import { useState, type ReactNode } from 'react';
import { Image, Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Glass, useGlass } from '@/components/glass';
import { Icon, IconTile, type IconName } from '@/components/icons';
import { T } from '@/components/text';
import { usePalette, useTheme } from '@/theme/use-palette';

export type Tone = 'ok' | 'error' | 'warn' | 'info' | 'muted';
const TONE: Record<Tone, string> = { ok: '#22C55E', error: '#EF4444', warn: '#F59E0B', info: '#3B82F6', muted: '#94A3B8' };

/** Insignia con punto de color y fondo teñido («Guardado», «No se pudo»…). */
export function StatusBadge({ tone, label }: { tone: Tone; label: string }) {
  const c = TONE[tone];
  return (
    <View accessible accessibilityLabel={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: `${c}26`, borderWidth: 1, borderColor: `${c}55` }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c, boxShadow: `0 0 6px ${c}` }} />
      <T size={12} weight="semibold" maxScale={1.3} style={{ color: c }}>{label}</T>
    </View>
  );
}

/** Ficha pequeña de un dato (calidad, formato, fecha). */
export function MetaChip({ icon, label }: { icon?: IconName; label: string }) {
  const pal = usePalette();
  const look = useGlass();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: look.chip, borderWidth: 1, borderColor: look.border }}>
      {icon ? <Icon name={icon} size={12} color={pal.muted} /> : null}
      <T size={11} tone="muted" maxScale={1.3}>{label}</T>
    </View>
  );
}

/** Botón redondo de solo icono, con el toque de 48 dp. */
export function IconAction({ icon, label, onPress, danger }: { icon: IconName; label: string; onPress: () => void; danger?: boolean }) {
  const pal = usePalette();
  const look = useGlass();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: look.chip, borderWidth: 1, borderColor: look.border, borderTopColor: look.shine, opacity: pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] })}>
      <Icon name={icon} size={19} color={danger ? pal.error : pal.muted} />
    </Pressable>
  );
}

/** Acción con texto: la principal lleva el degradado del tema; las demás, vidrio. */
export function ActionButton({ icon, label, onPress, primary }: { icon: IconName; label: string; onPress: () => void; primary?: boolean }) {
  const pal = usePalette();
  const look = useGlass();
  const theme = useTheme();
  const color = primary ? theme.onPlasma : pal.text;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      <View style={{ minHeight: 44, borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: primary ? 'rgba(255,255,255,0.35)' : look.border, borderTopColor: primary ? 'rgba(255,255,255,0.6)' : look.shine, backgroundColor: primary ? undefined : look.chip, boxShadow: primary ? `0 6px 18px ${pal.glow}` : '0 2px 6px rgba(0,0,0,0.10)' }}>
        {primary ? <LinearGradient colors={theme.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} /> : null}
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 16, paddingVertical: 9 }}>
          <Icon name={icon} size={16} color={color} />
          <T size={14} weight="semibold" maxScale={1.3} style={{ color }}>{label}</T>
        </View>
      </View>
    </Pressable>
  );
}

/** Miniatura con esquinas redondas, relieve y un ▶ encima (o una baldosa si no hay imagen). */
export function MediaThumb({ uri, play = true, width = 104, height = 64, fallback = 'image' }: { uri?: string | null; play?: boolean; width?: number; height?: number; fallback?: IconName }) {
  const pal = usePalette();
  return (
    <View style={{ width, height, borderRadius: 16, boxShadow: '0 6px 14px rgba(0,0,0,0.28)' }}>
      <View style={{ flex: 1, borderRadius: 16, overflow: 'hidden', backgroundColor: pal.surface2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' }}>
        {uri ? <Image source={{ uri }} resizeMode="cover" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} /> : <IconTile name={fallback} size={34} />}
        {uri ? <LinearGradient pointerEvents="none" colors={['transparent', 'rgba(0,0,0,0.35)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%' }} /> : null}
        {play && uri ? (
          <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.55)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)', alignItems: 'center', justifyContent: 'center' }}>
            <T size={10} style={{ color: '#fff', marginLeft: 2 }}>▶</T>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Tarjeta de un archivo: miniatura, título, estado, datos, ruta y acciones. */
export function MediaCard({ thumb, title, badge, meta, place, children, footer }: { thumb: ReactNode; title: string; badge?: ReactNode; meta?: ReactNode; place?: string; children?: ReactNode; footer?: ReactNode }) {
  const pal = usePalette();
  return (
    <Glass raised style={{ borderRadius: 24, padding: 14, gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        {thumb}
        <View style={{ flex: 1, gap: 6 }}>
          <T size={15} weight="semibold" numberOfLines={2}>{title}</T>
          {badge}
        </View>
      </View>
      {meta ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{meta}</View> : null}
      {place ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="folder" size={14} color={pal.muted} />
          <T size={12} tone="muted" style={{ flex: 1 }} numberOfLines={2}>{place}</T>
        </View>
      ) : null}
      {children}
      {footer ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>{footer}</View> : null}
    </Glass>
  );
}

/** Un mensaje de error en cristiano y, plegado, el texto técnico tal cual. */
export function ErrorNote({ summary, detail }: { summary: string; detail?: string }) {
  const [open, setOpen] = useState(false);
  const pal = usePalette();
  return (
    <View style={{ gap: 6, borderRadius: 16, padding: 12, backgroundColor: `${TONE.error}14`, borderWidth: 1, borderColor: `${TONE.error}40` }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
        <T size={14}>⚠️</T>
        <T size={13} style={{ flex: 1 }}>{summary}</T>
      </View>
      {detail ? (
        <>
          <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={8} style={{ minHeight: 32, justifyContent: 'center' }}>
            <T size={12} weight="semibold" style={{ color: pal.muted }}>{open ? 'Ocultar el detalle técnico ▴' : 'Ver el detalle técnico ▾'}</T>
          </Pressable>
          {open ? <T size={11} tone="muted" selectable>{detail}</T> : null}
        </>
      ) : null}
    </View>
  );
}

/** Fila de una lista de ajustes: baldosa de icono, título, subtítulo, insignia y una acción a la derecha. */
export function RouteRow({ icon, title, subtitle, badge, action }: { icon: IconName; title: string; subtitle?: string; badge?: string; action?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
      <IconTile name={icon} size={40} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <T size={15} weight="semibold">{title}</T>
          {badge ? <StatusBadge tone="info" label={badge} /> : null}
        </View>
        {subtitle ? <T size={12} tone="muted">{subtitle}</T> : null}
      </View>
      {action}
    </View>
  );
}

/** Nota informativa suave, con una chispa a la izquierda. */
export function InfoNote({ children }: { children: string }) {
  const look = useGlass();
  return (
    <View style={{ flexDirection: 'row', gap: 10, borderRadius: 18, padding: 12, backgroundColor: look.chip, borderWidth: 1, borderColor: look.border }}>
      <T size={14}>✨</T>
      <T size={12} tone="muted" style={{ flex: 1 }}>{children}</T>
    </View>
  );
}
