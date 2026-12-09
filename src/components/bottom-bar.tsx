/** La barra de abajo (diseño A): volver o nueva conversación y el menú, donde llega el pulgar. */
import { router, usePathname } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useLayout } from '@/theme/use-layout';
import { useGlass } from './glass';
import { Icon, type IconName } from './icons';
import { T } from './text';

export function BarButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const look = useGlass();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: look.chip, paddingHorizontal: 16, paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}
    >
      <Icon name={icon} size={18} />
      <T size={13} weight="semibold">
        {label}
      </T>
    </Pressable>
  );
}

/** En las pantallas que no son el chat: volver a la izquierda, menú a la derecha. */
export function BackBar({ onMenu }: { onMenu: () => void }) {
  const path = usePathname();
  const { sidebar } = useLayout();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/chat'));
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12, paddingTop: 6 }}>
      {path === '/chat' ? <View /> : <BarButton icon="back" label="Volver" onPress={back} />}
      {sidebar ? null : <BarButton icon="menu" label="Menú" onPress={onMenu} />}
    </View>
  );
}
