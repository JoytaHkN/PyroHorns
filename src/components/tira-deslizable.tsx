/**
 * Una tira horizontal de chips o pestañas que se desliza. Mientras quede algo por ver a la derecha, muestra un «›» en el borde:
 * antes las tiras se cortaban («Mapa c», «Patrimonio» casi fuera) sin dar señal de que había más (probadores Olga, Malik y Grace).
 */
import { useState, type ReactNode } from 'react';
import { ScrollView, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { quedaALaDerecha } from '@/lib/tira-deslizable';
import { useGlass } from './glass';
import { T } from './text';

export function TiraDeslizable({ children, gap = 6 }: { children: ReactNode; gap?: number }) {
  const look = useGlass();
  const [visible, setVisible] = useState(0);
  const [contenido, setContenido] = useState(0);
  const [x, setX] = useState(0);
  const mas = visible > 0 && quedaALaDerecha(contenido, visible, x);
  // El «›» tiene su propio hueco a la derecha (no se pone encima): antes tapaba la última pestaña o filtro.
  return (
    <View style={{ flexGrow: 0, flexShrink: 0, flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ flex: 1, minWidth: 0 }} onLayout={(e: LayoutChangeEvent) => setVisible(e.nativeEvent.layout.width)}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap, paddingRight: 8 }}
          scrollEventThrottle={32}
          onContentSizeChange={(w) => setContenido(w)}
          onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => setX(e.nativeEvent.contentOffset.x)}
        >
          {children}
        </ScrollView>
      </View>
      <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={{ width: 22, height: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: look.chip, borderRadius: 11, opacity: mas ? 1 : 0 }}>
        <T size={18} weight="bold" tone="muted" maxScale={1.2}>›</T>
      </View>
    </View>
  );
}
