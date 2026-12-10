import { hasAllFilesAccess } from '@pyrohorns/llama';
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, TextInput } from 'react-native';
import { Glass } from '@/components/glass';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { longAnswer } from '@/lib/engine';
import { cleanArtifact } from '@/lib/estudio';
import { runJob } from '@/lib/linux-job';
import { errorSummary } from '@/lib/log';
import { extractScad, scadDir, scadName, scadPrompt, scadProblem, scadScript } from '@/lib/scad';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { Alert } from '@/components/dialog';

export default function Modelo3D() {
  const pal = usePalette();
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const dir = scadDir(share);
  const state = linuxState();
  const [request, setRequest] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [result, setResult] = useState<{ name: string; ok: boolean; text: string; preview: boolean } | null>(null);

  const make = async () => {
    if (!request.trim() || busy) return;
    setResult(null);
    try {
      setBusy('El modelo está escribiendo el diseño…');
      const answer = await longAnswer(scadPrompt(request), { maxChars: 6000, onText: (t) => setCode(extractScad(cleanArtifact(t))) });
      if (answer === null) throw new Error('Este modelo no puede escribir aquí: elige uno local en Modelos.');
      const scad = extractScad(cleanArtifact(answer));
      setCode(scad);
      const problem = scadProblem(scad);
      if (problem) throw new Error(problem);
      setBusy('Generando el archivo 3D en Debian…');
      const name = scadName(request, Date.now());
      const { code: exit, output } = await runJob(scadScript(scad, name, dir), share, 'Generando un modelo 3D…');
      setResult({ name, ok: exit === 0, text: output.trim() || '(sin salida)', preview: false });
    } catch (e) {
      Alert.alert('No se pudo hacer el modelo', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen>
      <BackHeader title="Modelo 3D" subtitle="Describe una pieza y se genera un archivo STL" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 8 }} keyboardShouldPersistTaps="handled">
        {!state.installed ? (
          <T tone="muted">Hace falta Debian: instálalo en Menú → Terminal.</T>
        ) : (
          <>
            <TextInput
              value={request}
              onChangeText={setRequest}
              multiline
              placeholder="Ej.: un soporte de celular con ángulo de 60°"
              placeholderTextColor={pal.muted}
              accessibilityLabel="Qué pieza quieres"
              style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 12, padding: 12, minHeight: 80, color: pal.text }}
            />
            <Pressable
              onPress={() => void make()}
              disabled={!request.trim() || !!busy}
              accessibilityRole="button"
              style={{ alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: request.trim() && !busy ? pal.ink : pal.surface2 }}
            >
              <T size={13} weight="semibold" style={request.trim() && !busy ? { color: pal.bg } : undefined}>{busy ? 'Trabajando…' : 'Crear modelo'}</T>
            </Pressable>
            {busy ? (
              <Glass style={{ borderRadius: 18, padding: 12, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <ActivityIndicator color={pal.text} />
                <T size={13}>{busy}</T>
              </Glass>
            ) : null}
            {result ? (
              <Glass style={{ borderRadius: 18, padding: 12, gap: 6 }}>
                <T weight="semibold">{result.ok ? 'Listo' : 'OpenSCAD avisó de un error'}</T>
                {result.ok ? <T size={13}>{`Guardado en ${dir}/${result.name}.stl (también el .scad con el código).${share ? ' Ábrelo con cualquier visor o programa de impresión 3D.' : ' Está dentro del Debian de la app: activa el acceso a archivos en Ajustes para verlo desde el teléfono.'}`}</T> : null}
                {result.ok && share ? <Image source={{ uri: `file://${dir}/${result.name}.png` }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 12 }} resizeMode="contain" /> : null}
                <T size={11} weight="mono" selectable>{result.text}</T>
              </Glass>
            ) : null}
            {code ? (
              <Glass style={{ borderRadius: 18, padding: 12, gap: 6 }}>
                <T weight="semibold">Código OpenSCAD</T>
                <T size={11} weight="mono" selectable>{code}</T>
              </Glass>
            ) : null}
            <T size={11} tone="muted">Calidad con el modelo de 1,7 B sin medir: las piezas simples (cajas, soportes, tapas) salen mejor que las orgánicas. Sin probar en el móvil.</T>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
