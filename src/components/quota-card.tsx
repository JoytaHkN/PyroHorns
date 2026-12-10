/** El cupo se agotó: cuándo vuelve y, si quieres, que siga solo. */
import { View } from 'react-native';
import { resetText, type QuotaStop } from '@/lib/claude-usage';
import { Glass } from './glass';
import { Pill } from './premium';
import { T } from './text';

export function QuotaCard({ stop, authorized, asks, onAuthorize, onCancel, onNow }: { stop: QuotaStop; authorized: boolean; asks: boolean; onAuthorize: () => void; onCancel: () => void; onNow: () => void }) {
  const now = Date.now();
  const back = stop.resetsAt * 1000 <= now;
  return (
    <Glass raised style={{ marginHorizontal: 8, marginBottom: 6, borderRadius: 18, padding: 12, gap: 8, borderWidth: 1, borderColor: '#F59F00' }}>
      <T size={13} weight="semibold">{back ? '▶️ Tu cupo ya volvió' : authorized ? '⏳ Seguirá solo cuando vuelva el cupo' : `⏸ Se acabó tu cupo ${stop.weekly ? 'de la semana' : 'de 5 horas'}`}</T>
      <T size={12} tone="muted">
        {back ? 'Puedes continuar donde quedó.' : `${resetText(stop.resetsAt, now)}.`}
        {authorized && !back ? ' Deja el teléfono encendido; puedes salir de la app.' : ''}
        {asks && !back ? ' Con acceso «Preguntar» se detendrá a pedirte permiso: para que avance solo usa «Aceptar ediciones».' : ''}
      </T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {back ? <Pill small primary label="Continuar" onPress={onNow} /> : authorized ? <Pill small label="Cancelar" onPress={onCancel} /> : <Pill small primary label="Autorizar que siga solo" onPress={onAuthorize} />}
      </View>
    </Glass>
  );
}
