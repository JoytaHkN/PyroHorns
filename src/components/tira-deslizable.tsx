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
  return (
    <View style={{ flexGrow: 0, flexShrink: 0 }} onLayout={(e: LayoutChangeEvent) => setVisible(e.nativeEvent.layout.width)}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap, paddingRight: 28 }}
        scrollEventThrottle={32}
        onContentSizeChange={(w) => setContenido(w)}
        onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => setX(e.nativeEvent.contentOffset.x)}
      >
        {children}
      </ScrollView>
      {mas ? (
        <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: look.chip, borderRadius: 13 }}>
          <T size={18} weight="bold" tone="muted">›</T>
        </View>
      ) : null}
    </View>
  );
}
