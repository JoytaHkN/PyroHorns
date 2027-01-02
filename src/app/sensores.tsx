import { Accelerometer, Magnetometer } from 'expo-sensors';
import { Directory, File, Paths } from 'expo-file-system';
import { useToast } from 'heroui-native';
import { useEffect, useMemo, useState } from 'react';
import { AppState, Platform, Pressable, ScrollView, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { requestMicrophonePermission, shareFile } from '@pyrohorns/llama';
import { addNativeSensorListener, startNativeSensor, stopNativeSensor } from '@pyrohorns/llama/src/sensors';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { csvSensor, MAX_MUESTRAS_SENSOR, magnitudVectorial, nombreCsvSensor, ACELERACION_GRAVEDAD, type MuestraSensor, type SensorId } from '@/lib/sensores';
import { usePalette } from '@/theme/use-palette';

const TABS: { id: SensorId; icon: string; title: string; subtitle: string; unit: string }[] = [
  { id: 'movimiento', icon: '📳', title: 'Movimiento', subtitle: 'Acelerómetro · x, y, z', unit: 'm/s²' },
  { id: 'sonometro', icon: '🔊', title: 'Sonómetro', subtitle: 'Nivel relativo del micrófono', unit: 'dBFS' },
  { id: 'luxometro', icon: '💡', title: 'Luxómetro', subtitle: 'Luz ambiental', unit: 'lux' },
  { id: 'magnetometro', icon: '🧲', title: 'Magnetómetro', subtitle: 'Campo magnético · x, y, z', unit: 'µT' },
];

const NATIVE_TYPE: Partial<Record<SensorId, 'sound' | 'lux'>> = {
  sonometro: 'sound',
  luxometro: 'lux',
};

function Tab({ selected, icon, title, onPress }: { selected: boolean; icon: string; title: string; onPress: () => void }) {
  const pal = usePalette();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        minWidth: 105,
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: 13,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: selected ? pal.ink : pal.line,
        backgroundColor: selected ? pal.surface2 : pal.surface,
      }}
    >
      <T size={18}>{icon}</T>
      <T size={12} weight={selected ? 'semibold' : 'regular'}>{title}</T>
    </Pressable>
  );
}

function Sparkline({ samples, color }: { samples: readonly MuestraSensor[]; color: string }) {
  const path = useMemo(() => {
    if (samples.length < 2) return '';
    const values = samples.map((x) => x.value);
    let min = Math.min(...values);
    let max = Math.max(...values);
    if (min === max) { min -= 1; max += 1; }
    const width = 320;
    const height = 88;
    const inset = 5;
    return samples.map((sample, i) => {
      const x = inset + (i / (samples.length - 1)) * (width - inset * 2);
      const y = height - inset - ((sample.value - min) / (max - min)) * (height - inset * 2);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
  }, [samples]);
  return (
    <View style={{ height: 94, borderRadius: 12, overflow: 'hidden', backgroundColor: 'rgba(0,0,0,0.12)', justifyContent: 'center' }}>
      <Svg width="100%" height={88} viewBox="0 0 320 88" preserveAspectRatio="none">
        {path ? <Path d={path} fill="none" stroke={color} strokeWidth={2.5} /> : null}
      </Svg>
    </View>
  );
}

const dec2 = (n: number) => new Intl.NumberFormat('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

/** Medición en vivo: sensores Expo y sensores ambientales nativos (P075, etapa 2). */
export default function Sensores() {
  const pal = usePalette();
  const { toast } = useToast();
  const [selected, setSelected] = useState<SensorId>('movimiento');
  const [samples, setSamples] = useState<MuestraSensor[]>([]);
  const [status, setStatus] = useState('Iniciando sensor…');
  const [running, setRunning] = useState(true);
  const [appActive, setAppActive] = useState(AppState.currentState !== 'background');
  const tab = TABS.find((x) => x.id === selected)!;
  const current = samples[samples.length - 1];
  const nativeType = NATIVE_TYPE[selected];

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setAppActive(state === 'active'));
    return () => sub.remove();
  }, []);

  // P116: las muestras se borran solo al cambiar de sensor; pausar o salir un momento de la app ya no las pierde.
  useEffect(() => {
    setSamples([]);
  }, [selected]);

  useEffect(() => {
    let alive = true;
    let removeNative: (() => void) | null = null;
    let removeExpo: (() => void) | null = null;
    if (!running || !appActive) {
      setStatus(running ? 'Medición detenida mientras la app está en segundo plano.' : 'Pausado.');
      return;
    }

    const push = (sample: MuestraSensor) => {
      if (!alive || !Number.isFinite(sample.value)) return;
      setSamples((old) => [...old, sample].slice(-MAX_MUESTRAS_SENSOR));
    };

    void (async () => {
      try {
        if (selected === 'movimiento') {
          if (!(await Accelerometer.isAvailableAsync())) throw new Error('Este teléfono no incluye acelerómetro.');
          if (!alive) return;
          Accelerometer.setUpdateInterval(100);
          const sub = Accelerometer.addListener(({ x, y, z }) => {
            const sx = x * ACELERACION_GRAVEDAD;
            const sy = y * ACELERACION_GRAVEDAD;
            const sz = z * ACELERACION_GRAVEDAD;
            push({ at: Date.now(), x: sx, y: sy, z: sz, value: magnitudVectorial(sx, sy, sz) });
          });
          removeExpo = () => sub.remove();
        } else if (selected === 'magnetometro') {
          if (!(await Magnetometer.isAvailableAsync())) throw new Error('Este teléfono no incluye magnetómetro.');
          if (!alive) return;
          Magnetometer.setUpdateInterval(100);
          const sub = Magnetometer.addListener(({ x, y, z }) => push({ at: Date.now(), x, y, z, value: magnitudVectorial(x, y, z) }));
          removeExpo = () => sub.remove();
        } else if (nativeType) {
          if (selected === 'sonometro') {
            const allowed = await requestMicrophonePermission();
            if (!allowed) throw new Error('Sin permiso de micrófono. Puedes activarlo en Ajustes del teléfono.');
          }
          if (!alive) return;
          removeNative = addNativeSensorListener((reading) => {
            if (reading.type === nativeType) push({ at: reading.at, value: reading.value });
          });
          const started = await startNativeSensor(nativeType);
          if (!alive) {
            await stopNativeSensor(nativeType);
            return;
          }
          if (!started) throw new Error(selected === 'luxometro' ? 'Este teléfono no incluye sensor de luz.' : 'No se pudo iniciar el micrófono.');
        }
        if (alive) setStatus('');
      } catch (e) {
        if (alive) setStatus(e instanceof Error ? e.message : 'No se pudo iniciar este sensor.');
      }
    })();

    return () => {
      alive = false;
      removeExpo?.();
      removeNative?.();
      if (nativeType) void stopNativeSensor(nativeType);
    };
  }, [selected, running, appActive, nativeType]);

  // P116: si el sensor dice que arrancó pero no llega ningún dato en 4 s, se avisa (emuladores y teléfonos sin sensor de luz).
  const [sinDatos, setSinDatos] = useState(false);
  useEffect(() => {
    setSinDatos(false);
    if (!running || !appActive || samples.length) return;
    const t = setTimeout(() => setSinDatos(true), 4000);
    return () => clearTimeout(t);
  }, [selected, running, appActive, samples.length]);

  const toggleRunning = () => setRunning((v) => !v);
  const choose = (id: SensorId) => {
    setSelected(id);
    setRunning(true);
  };

  const exportCsv = async () => {
    if (!samples.length) {
      toast.show('Todavía no hay mediciones para exportar');
      return;
    }
    try {
      const directory = new Directory(Paths.cache, 'mediciones');
      directory.create({ idempotent: true, intermediates: true });
      const file = new File(directory, nombreCsvSensor(selected, Date.now()));
      file.create({ overwrite: true, intermediates: true });
      await file.write(csvSensor(samples, tab.unit));
      // shareFile recibe la RUTA, no la dirección file:// (P116: con la dirección decía «El archivo ya no está»).
      await shareFile(decodeURI(file.uri.replace(/^file:\/\//, '')), 'text/csv');
    } catch (e) {
      Alert.alert('No se pudo exportar', 'No pude compartir el archivo de mediciones. Vuelve a intentarlo; si sigue igual, revisa el espacio libre del teléfono.');
    }
  };

  const value = current ? new Intl.NumberFormat('es-CL', { maximumFractionDigits: selected === 'luxometro' ? 0 : 2 }).format(current.value) : '—';
  const axes = current?.x !== undefined && current.y !== undefined && current.z !== undefined
    ? `x ${dec2(current.x)} · y ${dec2(current.y)} · z ${dec2(current.z)} ${tab.unit}`
    : '';

  return (
    <Screen>
      <BackHeader title="Sensores" subtitle="Medición en vivo · los datos permanecen en el teléfono" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 36 }} keyboardShouldPersistTaps="handled">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
          {TABS.map((item) => (
            <Tab key={item.id} selected={selected === item.id} icon={item.icon} title={item.title} onPress={() => choose(item.id)} />
          ))}
        </ScrollView>

        <Glass style={{ borderRadius: 18, padding: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <T size={25}>{tab.icon}</T>
            <View style={{ flex: 1 }}>
              <T weight="semibold">{tab.title}</T>
              <T size={12} tone="muted">{tab.subtitle}</T>
            </View>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: running && appActive && !status ? '#38C878' : pal.muted }} />
            <T size={12} tone="muted">{running && appActive && !status ? 'En vivo' : 'Pausado'}</T>
          </View>

          <View style={{ alignItems: 'center', paddingVertical: 6 }}>
            <T size={38} weight="bold" tone={current ? 'ink' : 'muted'} selectable>{value}</T>
            <T size={13} tone="muted">{tab.unit}</T>
            {axes ? <T size={11} tone="muted">{axes}</T> : null}
          </View>

          <Sparkline samples={samples} color={pal.ink} />
          {status ? <T size={12} tone="muted">{status}</T> : null}
          {!status && sinDatos ? <T size={12} tone="muted">Este sensor no está enviando datos. En un emulador o en un teléfono sin este sensor es normal; prueba moviendo el teléfono o cambiando la luz.</T> : null}
          {selected === 'sonometro' ? (
            <T size={11} tone="muted">dBFS relativo al micrófono, no dB SPL calibrados. La sensibilidad cambia entre teléfonos.</T>
          ) : null}
          {selected === 'magnetometro' ? (
            <T size={11} tone="muted">El campo cambia por orientación, fundas, imanes y metal cercano.</T>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              onPress={toggleRunning}
              accessibilityRole="button"
              style={{ flex: 1, padding: 11, borderRadius: 12, backgroundColor: pal.surface2, alignItems: 'center' }}
            >
              <T weight="semibold">{running ? '⏸ Pausar' : '▶ Continuar'}</T>
            </Pressable>
            <Pressable
              onPress={() => void exportCsv()}
              accessibilityRole="button"
              style={{ flex: 1, padding: 11, borderRadius: 12, backgroundColor: pal.ink, alignItems: 'center' }}
            >
              <T weight="semibold" style={{ color: pal.page }}>💾 Exportar CSV</T>
            </Pressable>
          </View>
          <T size={11} tone="muted">{samples.length} muestras guardadas en esta sesión · hasta {MAX_MUESTRAS_SENSOR}</T>
        </Glass>

        {Platform.OS !== 'android' && nativeType ? (
          <T size={12} tone="muted">El sonómetro y el sensor de luz usan el módulo nativo de Android.</T>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
