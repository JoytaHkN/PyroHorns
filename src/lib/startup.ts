/**
 * Lo que necesita la app para funcionar, la abra la pantalla principal o el orbe fuera de la app (P40). Se hace una sola vez.
 */
import { useLiveModels } from '@/store/live-models';
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import { APP_BUILD } from '@/lib/app-build';
import { registerDevice } from '@/lib/assistant/device';
import { renewWork, setActivityEmit, setDoneHandler, setWorkService } from '@/lib/background';
import { normalizeAutoClose } from '@/lib/inactividad';
import { lastAutoClose, nativeWork, setAutoClose } from '@pyrohorns/llama/src/system';
import { depurarActividades, recuperarHuerfanas, registrarFin, registrarInicio } from '@/lib/actividad';
import { buildNotice } from '@/lib/done-notice';
import { showDone } from '@pyrohorns/llama/src/automations';
import { registerCloud } from '@/lib/cloud';
import { registerWebSearch } from '@/lib/search/phone';
import { canChat, LOCAL_MODELS } from '@/data/models';
import { diag, setDiagSink, setDiagTextSink } from '@/lib/diag-log';
import { errorSummary } from '@/lib/log';
import { applyMemoryRule, applyServerRule, memoryVerdict } from '@/lib/memory-rule';
import { stopAllModelServers } from '@/lib/model-servers-stop';
import { useModelServers } from '@/store/model-servers';
import { chatThreads, isHot, parseDeviceStatus, parseMemoryInfo } from '@/lib/bench';
import { estimateRamGiB, modelById } from '@/data/models';
import { setMemoryGate, setThreadPolicy, unloadLlamaModel } from '@/providers/llama';
import { setInstalledModels, setLocator, setPainter, setPlaceProvider, setSpeaker, setSurroundings, setToolHost, setEmbedder, setLocalAgentProvider } from '@/lib/engine';
import { createLocalAgentProvider } from '@/providers/local-agents';
import { useLocalAgents } from '@/store/local-agents';
import { embed } from '@/lib/doc-index';
import { phoneToolHost } from '@/lib/tool-host';
import { ANIME_SAFE, IMAGE_DEFAULTS, NEGATIVE, TAESD_ID, availableProfiles, chosenProfile, refusedImage, stepsFor } from '@/lib/imagegen';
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
import { appendDiag, appendDiagText, deviceModel, imageCancel, imageGenAvailable, imageGenerate, imageProgress, readDeviceStatus, readMemoryInfo, saveImageToGallery, startWork, stopWork } from '@pyrohorns/llama';
import { Alert } from '@/components/dialog';
import { scanUserModels } from '@/lib/user-models';
import { maybeAutoSync, refreshNotice } from '@/lib/materia-auto';
import { startCpuMonitor } from '@/lib/cpu-sampler';
import { maybeAutoFinanzas } from '@/lib/finanzas-sync';
import { costGuard } from '@/lib/smo/cost-guard';
import { taskContinuity } from '@/lib/smo/continuity';
import { usageAnalytics } from '@/lib/smo/analytics';
import { notificationManager } from '@/lib/smo/notifications';
import { orchestrator } from '@/lib/smo/orchestrator';
import { transferManager } from '@/lib/smo/transfer';

type ErrorHandler = (error: unknown, fatal?: boolean) => void;

let diagnosticsReady = false;
let phoneReady = false;

/** Diagnóstico de las versiones de prueba (P36): eventos técnicos y errores de JavaScript, sin contenido (S9). */
/** Estado térmico de Android desde el que se baja a 3 núcleos (3 = grave, 4 = crítico). */
const HOT_FOR_THREADS = 3;
/** Hilos de la generación de imágenes: la tarea que más calienta; 4 (2 con calor) frente a los 6 (3) de antes, a cambio de unos segundos más. */
const imageThreads = (hot: boolean) => (hot ? 2 : 4);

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
  // Fuera de Android nada de esto existe (archivos del teléfono, voz, orbe…); el escritorio se prepara en desktop-setup.
  if (Platform.OS === 'web') return;
  // Registra el motor nativo (F1.5); si no está, el chat sigue con MockProvider.
  void registerNativeLlama();
  // Los modelos que haya en tus carpetas, en cuanto se sepa cuál elegiste.
  if (useSettings.persist.hasHydrated()) scanUserModels();
  else useSettings.persist.onFinishHydration(() => void scanUserModels());
  if (Platform.OS === 'android') {
    // P108: cada trabajo se avisa al lado nativo (sus topes corren aunque JavaScript esté detenido con la pantalla apagada).
    // Lo que hubiera quedado de una ejecución anterior de JavaScript se suelta antes de empezar.
    try {
      nativeWork?.reset();
    } catch {
      // sin el registro nativo, el aviso sigue como antes
    }
    setWorkService({ start: startWork, stop: stopWork, ...(nativeWork ? { hold: nativeWork.hold, release: nativeWork.release } : {}) });
    AppState.addEventListener('change', (state) => {
      if (state === 'active') renewWork();
    });
    // P108: los minutos del cierre automático se copian al lado nativo al arrancar y cada vez que cambian.
    const syncAutoClose = () => {
      try {
        setAutoClose(normalizeAutoClose(useSettings.getState().autoCloseMinutes));
      } catch {
        // módulo viejo: sin cierre automático
      }
    };
    if (useSettings.persist.hasHydrated()) syncAutoClose();
    else useSettings.persist.onFinishHydration(syncAutoClose);
    useSettings.subscribe((now, before) => {
      if (now.autoCloseMinutes !== before.autoCloseMinutes) syncAutoClose();
    });
    try {
      const last = lastAutoClose();
      if (last) diag('app', 'cierre_anterior', { motivo: last.split(' ')[0] ?? '' });
    } catch {
      // nada que anotar
    }
    // «Terminó»: cada tarea que acaba avisa con su título y un resumen si la app no está a la vista (siempre activo; se silencia en los ajustes de Android).
    setDoneHandler(({ label, route, ms, info }) => {
      if (AppState.currentState === 'active') return;
      const n = buildNotice(label, ms, info);
      showDone(route || label, n.title, n.text, route);
    });
    // Android 13+ pide permiso para mostrar avisos; si ya se dio o se negó con «no volver a preguntar», no hace nada.
    if (Number(Platform.Version) >= 33) {
      void PermissionsAndroid.check('android.permission.POST_NOTIFICATIONS')
        .then((ok) => (ok ? null : PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS')))
        .catch(() => {});
    }
  }
  recuperarHuerfanas();
  void costGuard.restore();
  // `prune` solo sirve con los checkpoints ya cargados: antes se llamaba sin esperar a `restore` y podaba un mapa vacío.
  void taskContinuity.restore().then(() => taskContinuity.prune());
  void usageAnalytics.restore();
  void notificationManager.restore();
  void transferManager.restore();
  orchestrator.refreshDegradedLevel();
  setActivityEmit({ start: registrarInicio, end: registrarFin });
  depurarActividades();
  registerCloud();
  // Agentes locales sin terminal (OpenCode y Antigravity): su chat y los modelos ya descubiertos.
  setLocalAgentProvider(createLocalAgentProvider());
  void useLocalAgents.persist.rehydrate();
  // Los modelos que cada proveedor dijo tener se suman solos al selector (se leen al crear el almacén).
  void useLiveModels.persist.rehydrate();
  registerWebSearch();
  registerDevice();
  setInstalledModels(() => LOCAL_MODELS.filter((m) => canChat(m) && locateModel(m.file)).map((m) => m.name));
  setSpeaker(speakText);
  // Menos calor: 4 hilos normalmente y 3 en cuanto el equipo está caliente (térmico moderado o batería ≥ 40 °C), no solo con calor grave.
  let hotLogged = false;
  setThreadPolicy(() => {
    const status = parseDeviceStatus(readDeviceStatus());
    const hot = isHot(status);
    if (hot !== hotLogged) diag('modelo', 'nucleos', { calor: hot, hilos: chatThreads(status) });
    hotLogged = hot;
    return chatThreads(status);
  });
  setMemoryGate(async ({ modelId, ctx, releasedGiB, ask, vision }) => {
    const model = modelById(modelId);
    // Un modelo sin descargar no se carga: se dice que falta, no que «no cabe» (probadores Grace, Malik y Mehmet).
    if (!locateModel(model.file)) return;
    const confirm = (title: string, message: string, accept: string) =>
      new Promise<boolean>((resolve) =>
        Alert.alert(title, message, [
          { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
          { text: accept, onPress: () => resolve(true) },
        ], { cancelable: true, onDismiss: () => resolve(false) }),
      );
    // Dos modelos pesados no conviven: con un servidor de modelos encendido, antes de medir la memoria se pregunta si apagarlo.
    const servers = useModelServers.getState().running.map((r) => (r.kind === 'llama' ? 'llama.cpp' : 'Ollama'));
    if (servers.length) {
      const first = parseMemoryInfo(readMemoryInfo())?.availKb ?? -1;
      const stopped = await applyServerRule(model, servers, memoryVerdict(model, ctx, first, releasedGiB, vision), ask, (t, m) => confirm(t, m, 'Apagar y cargar'), stopAllModelServers);
      if (stopped) diag('modelo', 'servidor_apagado', { modelo: modelId, servidores: servers.length });
    }
    const availKb = parseMemoryInfo(readMemoryInfo())?.availKb ?? -1;
    if (vision) diag('vision', 'memoria', { modelo: modelId, libreMb: Math.round(availKb / 1024), liberaMb: Math.round(releasedGiB * 1024), necesitaMb: Math.round(estimateRamGiB(model, ctx, true) * 1024) });
    try {
      await applyMemoryRule(model, ctx, availKb, releasedGiB, ask, (title, message) => confirm(title, message, 'Cargar de todos modos'), vision);
    } catch (e) {
      diag('modelo', 'no_cabe', { modelo: modelId, contexto: ctx, libreMb: Math.round(availKb / 1024) });
      throw e;
    }
  });
  setToolHost(phoneToolHost);
  setEmbedder(embed);
  setPlaceProvider(placeFor);
  setLocator(whereAmI);
  // P85: generar imágenes en el teléfono. Antes se libera el modelo del chat (los dos juntos no caben); 3 núcleos si hay calor.
  setPainter({
    async run(prompt, progress, o) {
      if (!imageGenAvailable()) return { error: 'este teléfono no puede (la CPU no tiene dotprod/fp16).' };
      const fileOf = (id: string) => locateModel(modelById(id).file);
      const ready = availableProfiles((id) => !!fileOf(id));
      // Manda el elegido en Modelos o junto a «@dibuja».
      const profile = chosenProfile(ready, useSettings.getState().imageProfileId);
      if (!profile) return { error: 'falta el modelo. Descarga un modelo en Modelos → «Generar imágenes».' };
      if (refusedImage([prompt], profile.id)) return { error: 'ese contenido no lo genero.' };
      if (profile.id === 'anime') prompt = `${prompt}, ${ANIME_SAFE}`;
      const model = fileOf(profile.modelId)!;
      const taesd = profile.fastDecode ? fileOf(TAESD_ID) ?? '' : '';
      await unloadLlamaModel();
      const done = keepWorking('Generando una imagen…');
      // Tiempos por tramo (carga y texto · pasos · decodificado) para saber en qué se va el tiempo.
      const started = Date.now();
      let first = 0;
      let last = 0;
      const timer = setInterval(() => {
        const p = imageProgress();
        if (!p.total) return;
        if (p.done && !first) first = Date.now();
        if (p.done === p.total && !last) last = Date.now();
        progress(p.done, p.total);
      }, 1000);
      try {
        const out = o?.out ?? `${plainPath(new Directory(Paths.document, 'imagenes').uri)}/imagen-${Date.now()}.png`;
        const hot = (parseDeviceStatus(readDeviceStatus())?.thermal ?? -1) >= HOT_FOR_THREADS;
        const error = await imageGenerate({
          model, prompt, negative: NEGATIVE, width: IMAGE_DEFAULTS.width, height: IMAGE_DEFAULTS.height,
          steps: stepsFor(profile, useSettings.getState().imageFast), cfg: profile.cfg, method: profile.method, taesd,
          seed: Math.floor(Math.random() * 2 ** 31), threads: imageThreads(hot), out,
        });
        if (error) return { error };
        const s = (ms: number) => Math.round(ms / 1000);
        if (first && last) diag('imagen', 'tiempos', { hastaPaso1: s(first - started), pasos: s(last - first), final: s(Date.now() - last), hilos: imageThreads(hot) });
        const inGallery = o?.gallery === false ? false : await saveImageToGallery(out).then(() => true, (e: unknown) => (diag('imagen', 'galeria_fallo', { error: errorSummary(e) }), false));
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
    return { device: deviceModel(), build: APP_BUILD, voice: dictationName(), profile: sharedProfile(profile, useSettings.getState().profileUse), hidden: hasPrivate(profile) };
  });
  // P47: la voz incluida se prepara en segundo plano para que la primera lectura no espere.
  if (Platform.OS === 'android') void ensureBundledVoice().catch((e) => diag('voz', 'preparar_fallo', { error: errorSummary(e) }));
  // Al pasar a segundo plano se escribe lo pendiente del streaming.
  AppState.addEventListener('change', (s) => {
    diag('app', 'estado', { valor: s });
    if (s !== 'active') void flushWrites();
    // La materia de Drive se actualiza sola al abrir la app cargando (si la pediste), con la conexión que haya.
    else if (Platform.OS === 'android') {
      void maybeAutoSync().catch((e) => diag('materia_drive', 'auto_fallo', { error: errorSummary(e) }));
      void maybeAutoFinanzas().catch((e) => diag('finanzas_auto', 'fallo', { error: errorSummary(e) }));
    }
  });
  if (Platform.OS === 'android') {
    refreshNotice();
    // Consumo de CPU para Diagnóstico (una muestra por minuto con la app abierta; nada en segundo plano).
    startCpuMonitor();
    void maybeAutoSync().catch(() => {});
    // Finanzas: al abrir la app se piden los movimientos que faltan (si está activado y hay Claude Code o Codex).
    void maybeAutoFinanzas().catch((e) => diag('finanzas_auto', 'fallo', { error: errorSummary(e) }));
  }
}
