import * as ImagePicker from 'expo-image-picker';
import { hasAllFilesAccess } from '@pyrohorns/llama';
import { describeWithLlama } from '@/providers/llama';
import { linuxState } from '@pyrohorns/llama/src/terminal';
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { LOCAL_MODELS, contextTokens, modelById } from '@/data/models';
import { areaPorId, ordenarPorEquipo } from '@/lib/mejores-modelos';
import { Glass } from '@/components/glass';
import { BackHeader, Screen } from '@/components/screen';
import { T } from '@/components/text';
import { longAnswer } from '@/lib/engine';
import { cleanArtifact } from '@/lib/estudio';
import { runJob } from '@/lib/linux-job';
import { errorSummary } from '@/lib/log';
import { diag } from '@/lib/diag-log';
import { locateMmproj } from '@/lib/native';
import { pickImageModel } from '@/lib/vision';
import { activeModelId } from '@/store/settings';
import { extractScad, scadDir, scadFailure, scadFixPrompt, scadName, scadPrompt, scadProblem, scadScript } from '@/lib/scad';
import { useSettings } from '@/store/settings';
import { usePalette } from '@/theme/use-palette';
import { Alert } from '@/components/dialog';

const IMAGE_3D_QUESTION =
  'Describe el objeto o pieza en esta imagen en detalle: forma, dimensiones aproximadas, características principales. Sé preciso para ayudar a reproducirlo como modelo 3D.';

export default function Modelo3D() {
  const pal = usePalette();
  const share = useSettings((s) => s.modelAccess) === 'all' && hasAllFilesAccess();
  const dir = scadDir(share);
  const state = linuxState('debian');
  const [request, setRequest] = useState('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [result, setResult] = useState<{ name: string; ok: boolean; step: 'instalar' | 'generar' | null; text: string } | null>(null);

  const pickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert('Sin permiso', 'La app necesita acceso a tus fotos para adjuntar una imagen de referencia.');
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!r.canceled && r.assets[0]) setImageUri(r.assets[0].uri.replace(/^file:\/\//, ''));
  };

  const describeImage = async (path: string): Promise<string | null> => {
    try {
      const settings = useSettings.getState();
      const chosen = pickImageModel(activeModelId(settings), settings.visionModelId, ordenarPorEquipo(areaPorId('ver'), LOCAL_MODELS), (id) => {
        const m = LOCAL_MODELS.find((x) => x.id === id);
        return locateMmproj(m!) !== null;
      });
      if (!chosen) return null;
      const model = modelById(chosen);
      const mmproj = locateMmproj(model);
      if (!mmproj) return null;
      return await describeWithLlama(
        { modelId: model.id, contextTokens: contextTokens(model, false, settings.shortContext) },
        mmproj,
        path,
        IMAGE_3D_QUESTION,
        400,
      );
    } catch {
      return null;
    }
  };

  /** Pide el código al modelo, lo enseña mientras llega y lo devuelve ya comprobado. */
  const write = async (prompt: string) => {
    const answer = await longAnswer(prompt, { maxChars: 6000, onText: (t) => setCode(extractScad(cleanArtifact(t))) });
    if (answer === null) throw new Error('Este modelo no puede escribir aquí: elige uno local en Modelos.');
    const scad = extractScad(cleanArtifact(answer));
    setCode(scad);
    const problem = scadProblem(scad);
    if (problem) throw new Error(problem);
    return scad;
  };

  const build = (scad: string, name: string) => {
    setBusy('Preparando OpenSCAD (la primera vez baja unos 400 MB)…');
    return runJob(scadScript(scad, name, dir), share, 'Generando un modelo 3D…', (line) => line.startsWith('@@paso generar') && setBusy('Generando el archivo 3D…'));
  };

  const make = async () => {
    if (!request.trim() || busy) return;
    setResult(null);
    try {
      let imageDesc: string | undefined;
      if (imageUri) {
        setBusy('Analizando la imagen de referencia…');
        const desc = await describeImage(imageUri);
        imageDesc = desc ?? undefined;
        if (!desc) setBusy('Sin modelo de visión: generando solo desde el texto…');
      }
      setBusy('El modelo está escribiendo el diseño…');
      let scad = await write(scadPrompt(request, imageDesc));
      const name = scadName(request, Date.now());
      let job = await build(scad, name);
      let failure = job.code === 0 ? null : scadFailure(job.output);
      // Los modelos pequeños se equivocan en la sintaxis: ven el error y lo intentan una vez más.
      if (failure?.step === 'generar') {
        setBusy('OpenSCAD rechazó el código: el modelo lo está corrigiendo…');
        scad = await write(scadFixPrompt(request, scad, failure.detail, imageDesc));
        job = await build(scad, name);
        failure = job.code === 0 ? null : scadFailure(job.output);
      }
      diag('modelo3d', failure ? `fallo_${failure.step}` : 'listo', failure ? { detalle: failure.detail.slice(-300) } : {});
      setResult({ name, ok: !failure, step: failure?.step ?? null, text: failure ? failure.detail : job.output.split('\n').slice(-3).join('\n') });
    } catch (e) {
      Alert.alert('No se pudo hacer el modelo', e instanceof Error ? e.message : errorSummary(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen keyboard>
      <BackHeader title="Modelo 3D" subtitle="Describe una pieza y se genera un archivo STL" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 8 }} keyboardShouldPersistTaps="handled">
        {!state.installed ? (
          <T tone="muted">Hace falta Debian: instálalo en Explorar → Terminal.</T>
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
            {/* Imagen de referencia opcional */}
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <Pressable
                onPress={() => void pickImage()}
                disabled={!!busy}
                accessibilityRole="button"
                style={{ borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7, backgroundColor: pal.surface2, borderWidth: 1, borderColor: pal.line }}
              >
                <T size={13}>{imageUri ? '📷 Cambiar imagen' : '📷 Agregar imagen de referencia'}</T>
              </Pressable>
              {imageUri ? (
                <Pressable hitSlop={8} onPress={() => setImageUri(null)} accessibilityRole="button" style={{ padding: 4 }}>
                  <T size={13} tone="muted">✕ Quitar</T>
                </Pressable>
              ) : null}
            </View>
            {imageUri ? (
              <Image
                source={{ uri: `file://${imageUri}` }}
                style={{ width: '100%', height: 160, borderRadius: 12, backgroundColor: pal.surface2 }}
                resizeMode="cover"
              />
            ) : null}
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
                <T weight="semibold">{result.ok ? 'Listo' : result.step === 'instalar' ? 'No se pudo instalar OpenSCAD' : 'OpenSCAD no aceptó el diseño'}</T>
                {result.ok ? null : <T size={13}>{result.step === 'instalar' ? 'Revisa la conexión y vuelve a tocar «Crear modelo». Si se repite, guarda un informe en Diagnóstico.' : 'Prueba a pedirlo más simple, con medidas: «una caja de 40 x 30 x 20 mm con tapa».'}</T>}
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
            <T size={11} tone="muted">
              {imageUri
                ? 'Con imagen: el modelo de visión describe el objeto y guía el diseño 3D. Mejor resultado con un modelo de visión instalado (Qwen3-VL o similar).'
                : 'Las piezas simples (cajas, soportes, tapas) salen mejor que las formas orgánicas. Sin probar en el móvil.'}
            </T>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
