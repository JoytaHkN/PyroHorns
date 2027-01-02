/** Avance de lo que arma un agente: cuenta atrás, barra que se vacía y mensajes de lo que está haciendo. Ver `lib/mensajes-creacion.ts`. */
import { View } from 'react-native';
import { Pill } from '@/components/premium';
import { Spinner } from '@/components/spinner';
import { T } from '@/components/text';
import { BarraViva } from '@/components/vivo';
import { mensajeProactivo, restante, type TipoCreacion } from '@/lib/mensajes-creacion';

export function ProgresoCreacion({ tipo, titulo, quien, segundos, linea, onStop }: { tipo: TipoCreacion; titulo: string; quien?: string; segundos: number; linea?: string; onStop: () => void }) {
  const r = restante(tipo, segundos);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Spinner />
        <View style={{ flex: 1 }}>
          <T size={13} weight="semibold">{quien ? `${titulo} con ${quien}` : titulo}</T>
          <T size={12} tone="muted">{r.texto}</T>
        </View>
        <Pill small label="Detener" onPress={onStop} />
      </View>
      <BarraViva percent={r.porcentaje} />
      <T size={12}>{mensajeProactivo(tipo, segundos)}</T>
      {linea && linea !== 'Preparando…' ? <T size={11} tone="muted" numberOfLines={1}>{linea}</T> : null}
    </View>
  );
}
