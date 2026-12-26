/** Línea de tiempo horizontal deslizable para el artefacto «tiempo» (antes, texto plano sin estructura). */
import { forwardRef, type ComponentRef } from 'react';
import { ScrollView, View } from 'react-native';
import { parseTimeline } from '@/lib/cuaderno-timeline';
import { Glass } from '@/components/glass';
import { T } from '@/components/text';
import { useTheme } from '@/theme/use-palette';

const CARD_W = 180;

export const Timeline = forwardRef<ComponentRef<typeof View>, { text: string; subject: string }>(function Timeline({ text, subject }, ref) {
  const theme = useTheme();
  const events = parseTimeline(text);
  const colors = theme.orb;
  if (!events.length) return <T size={13} tone="muted">No se pudo armar la línea de tiempo; prueba a crearla de nuevo.</T>;
  return (
    <View ref={ref} collapsable={false}>
      <T size={12} tone="muted" style={{ marginBottom: 8 }}>{subject}</T>
      <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 10, paddingHorizontal: 6 }}>
        {events.map((e, i) => {
          const color = colors[i % colors.length]!;
          return (
            <View key={i} style={{ width: CARD_W, marginRight: i === events.length - 1 ? 0 : 18 }}>
              <View style={{ height: 3, backgroundColor: color, borderRadius: 2, marginBottom: 10, opacity: i === 0 ? 0 : 1 }} />
              <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: color, alignSelf: 'flex-start', marginTop: -17, marginBottom: 6 }} />
              <Glass raised style={{ borderRadius: 16, padding: 12, gap: 6, borderTopWidth: 3, borderTopColor: color, minHeight: 110 }}>
                <T size={15} weight="bold" style={{ color }} numberOfLines={1}>{e.when}</T>
                <T size={12}>{e.text}</T>
              </Glass>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
});
