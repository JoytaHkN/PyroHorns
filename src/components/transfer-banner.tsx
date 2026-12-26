/** Aviso de progreso sobre toda la app: cada descarga en curso con su barra y su porcentaje. */
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { progressText } from '@/lib/transfer-text';
import { useEffect } from 'react';
import { useBannerSpace } from '@/store/banner-space';
import { useDownloads } from '@/store/downloads';
import { useTransfers, type Transfer } from '@/store/transfers';
import { modelById } from '@/data/models';
import { Glass } from './glass';
import { ProgressBar } from './list';
import { T } from './text';
import { Spinner } from './spinner';

export function TransferBanner() {
  const insets = useSafeAreaInsets();
  const own = useTransfers((s) => s.items);
  const models = useDownloads((s) => s.active);
  // Los modelos ya llevan su propio avance en `useDownloads`: se muestran aquí también, en el mismo sitio (varios a la vez).
  const items: Transfer[] = [
    ...Object.values(models).map((model) => ({ id: `modelo:${model.id}`, label: model.checking ? 'Comprobando' : `Descargando ${safeName(model.id)}`, done: model.done, total: model.total })),
    ...own,
  ];
  const setSpace = useBannerSpace((s) => s.set);
  useEffect(() => {
    if (!items.length) setSpace(0);
  }, [items.length, setSpace]);
  if (!items.length) return null;
  return (
    <View onLayout={(e) => setSpace(e.nativeEvent.layout.height + 6)} pointerEvents="none" style={{ position: 'absolute', top: insets.top + 4, left: 10, right: 10, zIndex: 100, gap: 6 }}>
      {items.map((t) => (
        <Glass key={t.id} raised style={{ borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 }}>
          <T size={12} weight="semibold" numberOfLines={1}>
            {t.label}
          </T>
          <T size={11} tone="muted" numberOfLines={2}>
            {t.mode === 'percent'
              ? (t.total > 0 ? `${Math.round(t.done)} %` : 'En curso…') + (t.detail ? ` · ${t.detail}` : '')
              : `${progressText(t.done, t.total)}${t.detail ? ` · ${t.detail}` : ''}`}
          </T>
          {t.total > 0 ? <ProgressBar value={t.done / t.total} /> : <Spinner size="small" />}
        </Glass>
      ))}
    </View>
  );
}

function safeName(id: string): string {
  try {
    return `«${modelById(id).name}»`;
  } catch {
    return id;
  }
}
