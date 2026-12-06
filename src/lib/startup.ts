/**
 * Lo que necesita la app para funcionar, la abra la pantalla principal o el orbe fuera de la app (P40). Se hace una sola vez.
 */
import { Alert, AppState, Platform } from 'react-native';
import { APP_BUILD } from '@/lib/app-build';
import { registerDevice } from '@/lib/assistant/device';
import { setWorkService } from '@/lib/background';
import { registerCloud } from '@/lib/cloud';
import { registerWebSearch } from '@/lib/search/phone';
import { canChat, LOCAL_MODELS } from '@/data/models';
import { diag, setDiagSink, setDiagTextSink } from '@/lib/diag-log';
import { errorSummary } from '@/lib/log';
import { applyMemoryRule } from '@/lib/memory-rule';
import { parseDeviceStatus, parseMemoryInfo } from '@/lib/bench';
import { modelById } from '@/data/models';
import { useSelfTest } from '@/store/selftest';
import { setMemoryGate, setThreadPolicy, unloadLlamaModel } from '@/providers/llama';
import { setInstalledModels, setLocator, setPainter, setPlaceProvider, setSpeaker, setSurroundings } from '@/lib/engine';
import { IMAGE_DEFAULTS, NEGATIVE, TAESD_ID, availableProfiles, chosenProfile } from '@/lib/imagegen';
import { keepWorking } from '@/lib/background';
import { plainPath } from '@/lib/model-files';
import { Directory, Paths } from 'expo-file-system';
import { placeFor, whereAmI } from '@/lib/place';
import { hasPrivate, sharedProfile } from '@/lib/profile-private';
import { dictationName } from '@/lib/voice/model';
import { locateModel, registerNativeLlama } from '@/lib/native';
import { ensureBundledVoice } from '@/lib/voice/app-voices';
import { speakText } from '@/lib/voice/speak';
import { flushWrites, useChat } from '@/store/chat';
import { useSettings } from '@/store/settings';
import { appendDiag, appendDiagText, deviceModel, imageCancel, imageGenAvailable, imageGenerate, imageProgress, readDeviceStatus, readMemoryInfo, saveImageToGallery, startWork, stopWork, watchFrames } from '@pyrohorns/llama';

type ErrorHandler = (error: unknown, fatal?: boolean) => void;

let diagnosticsReady = false;
let phoneReady = false;

/** Diagnóstico de las versiones de prueba (P36): eventos técnicos y errores de JavaScript, sin contenido (S9). */
/** Estado térmico de Android desde el que se baja a 3 núcleos (3 = grave, 4 = crítico). */
const HOT_FOR_THREADS = 3;

export function setupDiagnostics(): void {
  if (diagnosticsReady) return;
  diagnosticsReady = true;
  setDiagSink(appendDiag);
  setDiagTextSink(appendDiagText, () => useSettings.getState().diagTexts);
  diag('app', 'inicio', { compilacion: APP_BUILD });
  const errorUtils = (globalThis as { ErrorUtils?: { getGlobalHandler(): ErrorHandler; setGlobalHandler(h: ErrorHandler): void } }).ErrorUtils;
  if (!errorUtils) return;
  const previous = errorUtils.getGlobalHandler();
  errorUtils.setGlobalHandler((error, fatal) => {
    const e = error as Error | undefined;
    const stack = (e?.stack ?? '').split('\n').slice(0, 30).join(' | ');
    appendDiag(`app error_js fatal=${!!fatal} ${e?.name ?? 'Error'}: ${String(e?.message ?? '').slice(0, 2000)} ${stack.slice(0, 4000)}`);
    previous(error, fatal);
  });
}

/** Motor nativo, nube, acciones del teléfono, voz y servicio en primer plano. */
export function registerPhone(): void {
  if (phoneReady) return;
  phoneReady = true;
  // Registra el motor nativo (F1.5); si no está, el chat sigue con MockProvider.
  void registerNativeLlama();
  if (Platform.OS === 'android') setWorkService({ start: startWork, stop: stopWork });
  registerCloud();
  registerWebSearch();
  registerDevice();
  setInstalledModels(() => LOCAL_MODELS.filter((m) => canChat(m) && locateModel(m.file)).map((m) => m.name));
  setSpeaker(speakText);
  // P90 (b): con calor grave o crítico (3–4) el modelo usa la mitad de los núcleos; la pantalla sigue fluida.
  let hotLogged = false;
  setThreadPolicy(() => {
    const hot = (parseDeviceStatus(readDeviceStatus())?.thermal ?? -1) >= HOT_FOR_THREADS;
    if (hot !== hotLogged) diag('modelo', 'nucleos', { calor: hot, hilos: hot ? 3 : 6 });
    hotLogged = hot;
    return hot ? 3 : 6;
  });
  setMemoryGate(async ({ modelId, ctx, releasedGiB, ask }) => {
    // La Autoprueba carga modelos grandes a propósito y sin nadie delante: no se pregunta ni se frena.
    if (useSelfTest.getState().current !== null) return;
    const model = modelById(modelId);
    const availKb = parseMemoryInfo(readMemoryInfo())?.availKb ?? -1;
    try {
      await applyMemoryRule(model, ctx, availKb, releasedGiB, ask, (title, message) =>
        new Promise<boolean>((resolve) =>
          Alert.alert(title, message, [
            { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
            { text: 'Cargar de todos modos', onPress: () => resolve(true) },
          ], { cancelable: true, onDismiss: () => resolve(false) }),
        ),
      );
    } catch (e) {
      diag('modelo', 'no_cabe', { modelo: modelId, contexto: ctx, libreMb: Math.round(availKb / 1024) });
      throw e;
    }
  });
  setPlaceProvider(placeFor);
  setLocator(whereAmI);
  // P85: generar imágenes en el teléfono. Antes se libera el modelo del chat (los dos juntos no caben); 3 núcleos si hay calor.
  setPainter({
    async run(prompt, progress, profileId, saveTo) {
      if (!imageGenAvailable()) return { error: 'este teléfono no puede (la CPU no tiene dotprod/fp16).' };
      const fileOf = (id: string) => locateModel(modelById(id).file);
      const ready = availableProfiles((id) => !!fileOf(id));
      // La Autoprueba pide uno concreto; en el chat manda el elegido en Modelos o junto a «@dibuja».
      const profile = profileId ? ready.find((p) => p.id === profileId) : chosenProfile(ready, useSettings.getState().imageProfileId);
      if (!profile) return { error: 'falta el modelo. Descarga «DreamShaper 8 LCM» (o SD 1.5) en Modelos → «Generar imágenes».' };
      const model = fileOf(profile.modelId)!;
      const lora = profile.loraId ? fileOf(profile.loraId) ?? '' : '';
      const taesd = profile.fastDecode ? fileOf(TAESD_ID) ?? '' : '';
      await unloadLlamaModel();
      const done = keepWorking('Generando una imagen…');
      const timer = setInterval(() => {
        const p = imageProgress();
        if (p.total) progress(p.done, p.total);
      }, 1000);
      try {
        const out = saveTo ?? `${plainPath(new Directory(Paths.document, 'imagenes').uri)}/imagen-${Date.now()}.png`;
        const hot = (parseDeviceStatus(readDeviceStatus())?.thermal ?? -1) >= HOT_FOR_THREADS;
        const error = await imageGenerate({
          model, prompt, negative: NEGATIVE, width: IMAGE_DEFAULTS.width, height: IMAGE_DEFAULTS.height,
          steps: profile.steps, cfg: profile.cfg, method: profile.method, lora, taesd,
          seed: Math.floor(Math.random() * 2 ** 31), threads: hot ? 3 : 6, out,
        });
        if (error) return { error };
        // Las del chat se copian a la galería; las de la Autoprueba ya quedan en APK IA/diagnosticos.
        const inGallery = saveTo ? false : await saveImageToGallery(out).then(() => true, (e: unknown) => (diag('imagen', 'galeria_fallo', { error: errorSummary(e) }), false));
        return { uri: `file://${out}`, label: taesd ? `${profile.label} · final rápido` : profile.label, inGallery };
      } catch (e) {
        return { error: errorSummary(e) };
      } finally {
        clearInterval(timer);
        done();
      }
    },
    cancel: () => imageCancel(),
  });
  setSurroundings(() => {
    const { profile } = useChat.getState();
    return { device: deviceModel(), build: APP_BUILD, voice: dictationName(), profile: sharedProfile(profile), hidden: hasPrivate(profile) };
  });
  // P47: la voz incluida se prepara en segundo plano para que la primera lectura no espere.
  if (Platform.OS === 'android') void ensureBundledVoice().catch((e) => diag('voz', 'preparar_fallo', { error: errorSummary(e) }));
  // Al pasar a segundo plano se escribe lo pendiente del streaming.
  AppState.addEventListener('change', (s) => {
    diag('app', 'estado', { valor: s });
    if (s !== 'active') void flushWrites();
    else if (Platform.OS === 'android') watchFrames();
  });
  // Mide la fluidez de la pantalla (P42); la Autoprueba la lee.
  if (Platform.OS === 'android') watchFrames();
}
