/**
 * Los «Límites de uso» de la suscripción OpenCode Go, como en opencode.ai/console: periodo de 5 horas, semanal y mensual, cada uno
 * con su % usado y cuándo se reinicia. Los lee con la llave de opencode.ai que la app ya guardó (`lib/opencode-uso.ts`).
 */
import { useCallback, useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { Glass } from '@/components/glass';
import { Pill } from '@/components/premium';
import { T } from '@/components/text';
import { leerUsoGo, masLlena, reinicioEn, usoRecordado, type UsoVentana } from '@/lib/opencode-uso';
import { usePalette, useTheme } from '@/theme/use-palette';

/** Al volver a la pantalla se ve lo último leído y solo se pide de nuevo pasados 5 minutos. */
const FRESCO = 5 * 60_000;

export function UsoOpenCodeGo() {
  const pal = usePalette();
  const theme = useTheme();
  const [uso, setUso] = useState<UsoVentana[] | null>(usoRecordado()?.uso ?? null);
  const [at, setAt] = useState(usoRecordado()?.at ?? 0);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const [ahora, setAhora] = useState(Date.now());

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const nuevo = await leerUsoGo();
      setUso(nuevo);
      setAt(usoRecordado()?.at ?? Date.now());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo leer el uso de OpenCode Go.');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    const last = usoRecordado();
    if (Platform.OS === 'android' && (!last || Date.now() - last.at > FRESCO)) void cargar();
    const t = setInterval(() => setAhora(Date.now()), 60_000);
    return () => clearInterval(t);
  }, [cargar]);

  if (Platform.OS !== 'android') return null;
  const llena = uso ? masLlena(uso) : null;
  return (
    <Glass raised style={{ borderRadius: 22, padding: 14, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T weight="semibold" style={{ flex: 1 }}>Límites de uso · OpenCode Go</T>
        {llena ? <T size={13} tone="muted">{`Go ${llena.percent} %`}</T> : null}
      </View>
      {uso
        ? uso.map((v) => (
            <View key={v.id} style={{ gap: 5 }} accessible accessibilityLabel={`${v.nombre}: ${v.percent} % usado${v.reinicio ? `, se reinicia en ${reinicioEn(v.reinicio, ahora)}` : ''}`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <T size={14} weight="semibold">{v.nombre}</T>
                <View style={{ borderRadius: 8, borderWidth: 1, borderColor: pal.line, paddingHorizontal: 7, paddingVertical: 1 }}>
                  <T size={12} tone="muted">{`${v.percent} % usado`}</T>
                </View>
                {v.reinicio ? <T size={12} tone="muted" style={{ marginLeft: 'auto' }}>{`Se reinicia en ${reinicioEn(v.reinicio, ahora)}`}</T> : null}
              </View>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: pal.surface2, overflow: 'hidden' }}>
                <View style={{ width: `${v.percent}%`, height: '100%', backgroundColor: v.limitada ? '#DC2626' : theme.colors[1] }} />
              </View>
              {v.limitada ? <T size={12} tone="error">Llegó al límite: se usan los modelos gratis hasta el reinicio.</T> : null}
            </View>
          ))
        : cargando
          ? <T size={13} tone="muted">Leyendo el uso de tu suscripción…</T>
          : null}
      {error ? <T size={12} tone="error">{error}</T> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Pill small label={cargando ? 'Leyendo…' : 'Actualizar'} icon="refresh" onPress={() => void cargar()} disabled={cargando} />
        {at ? <T size={11} tone="muted">{`Leído a las ${new Date(at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}`}</T> : null}
      </View>
    </Glass>
  );
}
