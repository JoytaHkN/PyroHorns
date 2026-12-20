import { View } from 'react-native';
import { Chips } from '@/components/chips';
import { Item } from '@/components/list';
import { useAppLock, type LockAfter } from '@/store/app-lock';

const LOCK_OPTIONS: { id: string; label: string; after?: LockAfter }[] = [
  { id: 'no', label: 'Desactivada' },
  { id: 'inicio', label: 'Solo al abrir', after: 'inicio' },
  { id: '15', label: 'Tras 15 min', after: 15 },
  { id: '5', label: 'Tras 5 min', after: 5 },
  { id: '1', label: 'Tras 1 min', after: 1 },
];

/** «Huella para entrar»: ahora vive en Mi perfil → Privacidad de mi información. */
export function AppLockItem() {
  const { enabled, after, set } = useAppLock();
  return (
    <Item first icon="lock" title="Huella para entrar" subtitle="«Solo al abrir»: mirar otra app no la bloquea. También sirve la clave de tu teléfono.">
      <View style={{ marginTop: 10 }}>
        <Chips
          values={LOCK_OPTIONS}
          value={enabled ? String(after) : 'no'}
          onPick={(id) => {
            const picked = LOCK_OPTIONS.find((o) => o.id === id)!.after;
            set(picked === undefined ? { enabled: false } : { enabled: true, after: picked });
          }}
        />
      </View>
    </Item>
  );
}
