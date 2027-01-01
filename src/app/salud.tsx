import { healthExport } from '@pyrohorns/llama';
import { Directory } from 'expo-file-system';
import { useCallback, useEffect, useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { Glass } from '@/components/glass';
import { AnilloMeta, VasoMeta } from '@/components/meta-viva';
import { ProgressBar, SectionLabel } from '@/components/list';
import { Pill } from '@/components/premium';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { diag } from '@/lib/diag-log';
import { asleep, hours, type HealthDay, type Sleep } from '@/lib/health';
import { loadHealth } from '@/lib/health-source';
import { errorSummary } from '@/lib/log';
import { useSettings } from '@/store/settings';
import { Spinner } from '@/components/spinner';

const label = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'short' });
const phases = (s: Sleep) => [`profundo ${hours(s.deep)}`, `ligero ${hours(s.light)}`, s.rem ? `REM ${hours(s.rem)}` : '', s.awake ? `despierto ${hours(s.awake)}` : ''].filter(Boolean).join(' · ');

const STEPS = [
  'Instala Gadgetbridge (gratis, en F-Droid) y empareja ahí el reloj.',
  'Para no resetearlo, pon en Gadgetbridge tu «Account ID» de Huawei (ajustes del reloj → Autenticación). Antes quítale los permisos a Huawei Health, sin desvincular el reloj allí: las dos no se conectan a la vez.',
  'En Gadgetbridge → Ajustes → Automatizaciones → «Exportar base de datos automáticamente»: actívalo y guarda el archivo en una carpeta, por ejemplo «Gadgetbridge».',
  'Opcional, para pedir datos desde aquí: Ajustes → Intent API → «Permitir la exportación de bases de datos».',
  'Vuelve y elige esa carpeta.',
];

/** Salud: pasos, sueño y pulso del reloj, leídos del export de Gadgetbridge. Nada sale del teléfono ni se guarda aquí. */
export default function Salud() {
  const folder = useSettings((s) => s.healthFolder);
  const [data, setData] = useState<{ days: HealthDay[]; exported: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!folder) return;
    setBusy(true);
    setError(null);
    try {
      const result = await loadHealth(folder);
      setData(result);
      diag('salud', 'leer', { dias: result.days.length });
    } catch (e) {
      diag('salud', 'fallo', { error: errorSummary(e) });
      setError(e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(false);
    }
  }, [folder]);
  useEffect(() => void load(), [load]);

  const choose = async () => {
    try {
      useSettings.getState().setHealthFolder((await Directory.pickDirectoryAsync()).uri);
    } catch {
      // se cerró el selector
    }
  };
  const ask = async () => {
    if (!healthExport()) return Alert.alert('Gadgetbridge no está', 'No encuentro Gadgetbridge instalado. Instálala desde F-Droid.');
    setBusy(true);
    // Gadgetbridge exporta tras recibir el intent; esperamos con intentos decrecientes (500, 750, 1000, 1500, 2000 ms)
    // en vez de un retraso fijo de 4 s, para detectar cuanto antes si ya hay archivo nuevo.
    const gaps = [500, 750, 1000, 1500, 2000];
    for (const gap of gaps) {
      await new Promise((done) => setTimeout(done, gap));
      try {
        const result = await loadHealth(folder!);
        if (result && result.exported > (data?.exported ?? 0)) {
          setData(result);
          setBusy(false);
          return;
        }
      } catch {
        // Puede que aún no esté listo; seguir esperando.
      }
    }
    // Último intento con la lectura completa (incluye el indicador de carga).
    await load();
  };

  const today = data?.days[0];
  const most = Math.max(1, ...(data?.days.slice(0, 14).map((d) => d.steps) ?? []));

  return (
    <Screen>
      <BackHeader title="Salud" subtitle="Tu reloj, a través de Gadgetbridge" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        {Platform.OS === 'web' ? (
          <T tone="muted">Este apartado solo funciona en el teléfono.</T>
        ) : !folder ? (
          <Glass style={{ borderRadius: 20, padding: 16, gap: 10 }}>
            {STEPS.map((step, i) => (
              <T key={step} size={13}>{`${i + 1}. ${step}`}</T>
            ))}
            <View style={{ flexDirection: 'row' }}>
              <Pill primary label="Elegir la carpeta" onPress={() => void choose()} />
            </View>
          </Glass>
        ) : (
          <>
            {busy ? <Spinner /> : null}
            {error ? <T size={13} tone="muted">{error}</T> : null}
            {today ? (
              <Glass raised fire style={{ borderRadius: 22, padding: 16, gap: 8 }}>
                <T tone="muted" size={12}>{label(today.date)}</T>
                <T weight="bold" size={30}>{`${today.steps.toLocaleString('es-CL')} pasos`}</T>
                {/* P097 (capa 5): pasos y sueño como objetos que se llenan; las referencias (10 000 pasos, 8 h) son las habituales, no una meta tuya. */}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 22, marginVertical: 6 }}>
                  <AnilloMeta percent={(100 * today.steps) / 10000} size={92} stroke={10} label={`${Math.min(999, Math.round((100 * today.steps) / 10000))}%`} sub="de 10 000" />
                  {today.sleep ? <VasoMeta percent={(100 * asleep(today.sleep)) / 480} etiqueta={`Sueño: ${hours(asleep(today.sleep))} de 8 h`} /> : null}
                  <View style={{ flex: 1 }}>
                    <T size={12} tone="muted">Referencia: 10 000 pasos{today.sleep ? ' y 8 h de sueño' : ''}.</T>
                  </View>
                </View>
                <T size={13} tone="muted">{`${(today.meters / 1000).toLocaleString('es-CL', { maximumFractionDigits: 1 })} km`}</T>
                {today.sleep ? (
                  <>
                    <T weight="semibold">{`Sueño ${hours(asleep(today.sleep))}${today.sleep.score ? ` · ${today.sleep.score}/100` : ''}`}</T>
                    <T size={13} tone="muted">{phases(today.sleep)}</T>
                  </>
                ) : null}
                {today.heart ? <T size={13}>{`Pulso ${today.heart.avg} (entre ${today.heart.min} y ${today.heart.max})${today.resting ? ` · en reposo ${today.resting}` : ''}`}</T> : null}
                {today.spo ? <T size={13}>{`Oxígeno en sangre ${today.spo} %`}</T> : null}
              </Glass>
            ) : data && !busy ? (
              <T size={13} tone="muted">El export no trae datos del último mes. Sincroniza el reloj en Gadgetbridge.</T>
            ) : null}
            {data && data.days.length > 1 ? (
              <>
                <SectionLabel>Últimos días</SectionLabel>
                <Glass style={{ borderRadius: 20, padding: 16, gap: 12 }}>
                  {data.days.slice(0, 14).map((d) => (
                    <View key={d.date} style={{ gap: 4 }}>
                      <T size={13}>{`${label(d.date)} · ${d.steps.toLocaleString('es-CL')} pasos${d.sleep ? ` · sueño ${hours(asleep(d.sleep))}` : ''}${d.heart ? ` · pulso ${d.heart.avg}` : ''}`}</T>
                      <ProgressBar value={d.steps / most} />
                    </View>
                  ))}
                </Glass>
              </>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Pill small primary label="Pedir datos nuevos" onPress={() => void ask()} />
              <Pill small label="Cambiar carpeta" onPress={() => void choose()} />
            </View>
            {data?.exported ? <T size={11} tone="muted">{`Export del ${new Date(data.exported).toLocaleString('es-CL')}.`}</T> : null}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
