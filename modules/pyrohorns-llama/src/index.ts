import type { EventSubscription } from 'expo-modules-core';
import Native from './PyroHornsLlama';
import type { LlamaNativeEvent, VoiceLevelEvent } from './PyroHornsLlama';

const listeners = new Set<(event: LlamaNativeEvent) => void>();
let subscription: EventSubscription | null = null;

function ensureSubscription() {
  if (subscription === null) subscription = Native.addListener('onEvent', (event) => listeners.forEach((cb) => cb(event)));
}

export async function isLlamaNativeAvailable(): Promise<boolean> {
  try {
    return await Native.isAvailable();
  } catch {
    return false;
  }
}

/** ¿Tiene la app «Acceso a todos los archivos»? (Android 11+; antes siempre true). */
export function hasAllFilesAccess(): boolean {
  try {
    return Native.hasAllFilesAccess();
  } catch {
    return false;
  }
}

/** Tamaño en bytes de un archivo legible, o -1 si no existe o no se puede leer. */
export function fileSize(path: string): number {
  try {
    return Native.fileSize(path);
  } catch {
    return -1;
  }
}

/** Rastros del motor y motivos de cierre (JSON), o null si el módulo no está. */
export function readDiagnostics(): string | null {
  try {
    return Native.diagnostics();
  } catch {
    return null;
  }
}

/** Añade una línea al registro de eventos de la app (sin textos ni nombres, S9). */
export function appendDiag(line: string): void {
  try {
    Native.appendDiag(line);
  } catch {}
}

/** Línea del interruptor «Incluir textos» (no entra en las copias de seguridad). */
export function appendDiagText(line: string): void {
  try {
    Native.appendDiagText(line);
  } catch {}
}

export function clearDiagTexts(): void {
  try {
    Native.clearDiagTexts();
  } catch {}
}

/** Informe completo (JSON), o null si el módulo no está. */
export async function fullDiagnostics(logcatLines = 3000): Promise<string | null> {
  try {
    return await Native.fullDiagnostics(logcatLines);
  } catch {
    return null;
  }
}

export async function writeTextFile(path: string, text: string): Promise<void> {
  await Native.writeTextFile(path, text);
}

/** Texto de un archivo, o vacío si no está. */
export async function readTextFile(path: string): Promise<string> {
  return Native.readTextFile(path);
}

/** La voz del sistema dice la frase y whisper la transcribe (JSON con texto y tiempos). */
export async function voiceSelfTest(phrase: string, modelPaths: string[], threads: number, prompt: string): Promise<string> {
  return Native.voiceSelfTest(phrase, modelPaths, threads, prompt);
}

/** JSON con el motor de voz, sus voces en español y, si hay frase, cuántas suenan distinto (P44). */
export async function ttsReport(phrase: string): Promise<string> {
  return Native.ttsReport(phrase);
}

export function openTtsSettings(): void {
  Native.openTtsSettings();
}

/** Voces propias (P47). Carpeta donde se guardan (fuera de las copias de seguridad). */
export function voicesDir(): string {
  return Native.voicesDir();
}

/** Descomprime un paquete de voz; `source` es una ruta o «asset:…». */
export async function voiceExtract(source: string, dest: string, data: string, stamp: string): Promise<void> {
  await Native.voiceExtract(source, dest, data, stamp);
}

/** Borra voces que no están en `keep` («id:marca») y restos de instalaciones a medias. */
export function voicePrune(keep: string[]): void {
  Native.voicePrune(keep);
}

/** Termina al acabar de sonar o al detenerse. */
export async function voiceSpeak(dir: string, data: string, text: string, sid: number, speed: number, pitch: number): Promise<void> {
  await Native.voiceSpeak(dir, data, text, sid, speed, pitch);
}

/** P48: carpeta de los modelos de dictado de sherpa-onnx (fuera de las copias de seguridad). */
export function dictationDir(): string {
  return Native.dictationDir();
}

/** Descomprime un paquete de dictado y deja su tipo y su marca. */
export async function dictationExtract(archive: string, dest: string, kind: string, stamp: string): Promise<void> {
  await Native.dictationExtract(archive, dest, kind, stamp);
}

export function voiceStop(): void {
  Native.voiceStop();
}

/** Carga la voz en segundo plano. */
export function voiceWarm(dir: string, data: string): void {
  Native.voiceWarm(dir, data);
}

/** Genera sin sonar: JSON {ms, seconds}. */
export async function voiceMeasure(dir: string, data: string, text: string, sid: number): Promise<string> {
  return Native.voiceMeasure(dir, data, text, sid);
}

export function voiceDelete(path: string): void {
  Native.voiceDelete(path);
}

export async function calendarSummary(): Promise<string> {
  return Native.calendarSummary();
}

export function clearDiagnostics(): void {
  try {
    Native.clearDiagnostics();
  } catch {}
}

/** Abre la pantalla del sistema donde se concede el acceso a todos los archivos. */
export function requestAllFilesAccess(): void {
  Native.requestAllFilesAccess();
}

export async function loadModel(path: string, contextTokens: number, threads: number, useMmap = true): Promise<number> {
  return Native.loadModel(path, contextTokens, threads, useMmap);
}

/** Prueba de rendimiento (P13): JSON con los tiempos de prefill y generación. */
export async function benchRun(handle: number, nPrompt: number, nGen: number, threads: number): Promise<string> {
  return Native.bench(handle, nPrompt, nGen, threads);
}

/** Memoria del proceso y del sistema (JSON), o null si no está disponible. */
export function readMemoryInfo(): string | null {
  try {
    return Native.memoryInfo();
  } catch {
    return null;
  }
}

/** Instrucciones y frecuencias de la CPU (JSON), o null si no está disponible. */
export function readCpuInfo(): string | null {
  try {
    return Native.cpuInfo();
  } catch {
    return null;
  }
}

/** Batería, temperatura, estado térmico y ahorro de energía (JSON), o null si no está disponible. */
export function readDeviceStatus(): string | null {
  try {
    return Native.deviceStatus();
  } catch {
    return null;
  }
}

/** Reinicia el pico de RAM del proceso; false si el sistema no lo permite. */
export function resetPeakMemory(): boolean {
  try {
    return Native.resetPeakMemory();
  } catch {
    return false;
  }
}

export function addVoiceLevelListener(onLevel: (event: VoiceLevelEvent) => void): () => void {
  const sub = Native.addListener('onVoiceLevel', onLevel);
  return () => sub.remove();
}

/** Mantiene la pantalla encendida mientras dura una prueba larga o el modo de voz. */
export function keepScreenOn(on: boolean): void {
  try {
    Native.keepScreenOn(on);
  } catch {}
}

export async function generate(
  handle: number,
  messages: { role: string; content: string }[],
  threads: number,
  noThink: boolean,
  onEvent: (event: LlamaNativeEvent) => void
): Promise<void> {
  ensureSubscription();
  listeners.add(onEvent);
  try {
    await Native.generate(
      handle,
      messages.map((m) => m.role),
      messages.map((m) => m.content),
      threads,
      noThink
    );
  } finally {
    listeners.delete(onEvent);
  }
}

/** Procesa la instrucción por adelantado, antes del primer mensaje. */
export async function warm(handle: number, messages: { role: string; content: string }[], threads: number): Promise<void> {
  await Native.warm(
    handle,
    messages.map((m) => m.role),
    messages.map((m) => m.content),
    threads
  );
}

/** Texto corto aparte de la conversación; no altera su memoria. */
export async function complete(
  handle: number,
  messages: { role: string; content: string }[],
  threads: number,
  noThink: boolean,
  maxTokens: number,
  singleLine = false
): Promise<string> {
  return Native.complete(
    handle,
    messages.map((m) => m.role),
    messages.map((m) => m.content),
    threads,
    noThink,
    maxTokens,
    singleLine
  );
}

/**
 * Visión (P77): una pregunta sobre una imagen con el complemento mmproj. Carga el complemento la primera vez (o si cambia la
 * ruta) y vacía la memoria del chat. Rechaza con un mensaje corto si algo falla. Rutas de archivo del teléfono, no URI.
 */
export async function describeImage(
  handle: number,
  mmprojPath: string,
  imagePath: string,
  prompt: string,
  threads: number,
  maxTokens: number
): Promise<string> {
  return Native.describeImage(handle, mmprojPath, imagePath, prompt, threads, maxTokens);
}

/** Libera el complemento de visión (el modelo de texto sigue cargado). */
export async function unloadVision(handle: number): Promise<void> {
  return Native.unloadVision(handle);
}

/** Voz (P25): micrófono y dictado con whisper.cpp. */
export async function requestMicrophonePermission(): Promise<boolean> {
  return (await Native.requestMicrophonePermission()).granted;
}

/**
 * Escucha hasta el silencio, hasta que se pulse parar o hasta maxSeconds; devuelve lo dicho en español.
 * `prompt` es el vocabulario que se enseña a whisper (órdenes y contactos).
 */
export async function listenOnce(
  modelPath: string,
  threads: number,
  maxSeconds: number,
  silenceSeconds: number,
  prompt: string,
  /** Idioma de lo que se habla (`es` por defecto; `en`, `zh`, `ru`, `de`, `fr` en Idiomas). */
  language = 'es',
): Promise<string> {
  return Native.listenOnce(modelPath, threads, maxSeconds, silenceSeconds, prompt, language);
}

/** Nombres de los contactos más usados (vacío sin permiso de contactos). */
export async function contactNames(limit: number): Promise<string[]> {
  return Native.contactNames(limit);
}

/** Abre la app Calendario en el día indicado (solo lectura). */
export async function openCalendarAt(millis: number): Promise<void> {
  await Native.openCalendarAt(millis);
}

/** Graba una frase de prueba en un WAV hasta `stopListening`; devuelve los segundos. */
export async function recordSample(path: string): Promise<number> {
  return Native.recordSample(path);
}

export async function stopListening(): Promise<void> {
  Native.stopListening();
}

/** Corta la grabación y no la transcribe. */
export async function discardListening(): Promise<void> {
  Native.discardListening();
}

/** SHA-256 de un archivo en hexadecimal (para verificar la descarga del modelo). */
export async function fileSha256(path: string): Promise<string> {
  return Native.fileSha256(path);
}

/** Asistente: contactos, marcador y WhatsApp. */
export async function requestContactsPermission(): Promise<boolean> {
  return (await Native.requestContactsPermission()).granted;
}

/** Toda la agenda (JSON): id, nombre, favorito y si tiene teléfono. */
/** P48: el audio del último dictado, transcrito con otro modelo de whisper; '' si ya no está. */
export async function transcribeLast(modelPath: string, threads: number, prompt: string): Promise<string> {
  return Native.transcribeLast(modelPath, threads, prompt);
}

/** P52: JSON [{title, start, end, allDay}] de los calendarios visibles. */
export async function listEvents(startMs: number, endMs: number): Promise<string> {
  return Native.listEvents(startMs, endMs);
}

/** Fabricante, modelo y versión de Android (texto corto). */
export function deviceModel(): string {
  return Native.deviceModel();
}

/** Permiso de ubicación aproximada (P55-B); se pide solo al preguntar dónde está el teléfono. */
export async function requestLocationPermission(): Promise<boolean> {
  return (await Native.requestLocationPermission()).granted;
}

/** JSON {lat, lon, minutes} de la última posición conocida (~1 km), o '' si no hay ninguna. */
export async function coarsePlace(): Promise<string> {
  return Native.coarsePlace();
}

/** P55-E: las localidades más cercanas a un punto, con km y rumbo (JSON). Sin internet. */
export async function nearestPlaces(lat: number, lon: number, count: number): Promise<string> {
  return Native.nearestPlaces(lat, lon, count);
}

/** P73: permiso de ubicación de medios, para leer el GPS del archivo original de una foto. */
export async function requestMediaLocationPermission(): Promise<boolean> {
  return (await Native.requestMediaLocationPermission()).granted;
}

/** P73: el GPS del archivo original de una foto (el selector borra la ubicación de la copia). JSON {lat, lon, date} o ''. */
export async function photoGps(fileName: string, uri: string): Promise<string> {
  return Native.photoGps(fileName, uri);
}

export async function contactIndex(): Promise<string> {
  return Native.contactIndex();
}

/** Teléfonos y correos de esos contactos (JSON). */
export async function contactDetails(ids: string[]): Promise<string> {
  return Native.contactDetails(ids);
}

export async function dialNumber(number: string): Promise<void> {
  await Native.dialNumber(number);
}

export async function openWhatsApp(number: string): Promise<void> {
  await Native.openWhatsApp(number);
}

/** Asistente: calendario y reloj de Android. */
export async function requestCalendarPermission(): Promise<boolean> {
  return (await Native.requestCalendarPermission()).granted;
}

export async function addEvent(title: string, startMs: number, endMs: number): Promise<string> {
  return Native.addEvent(title, startMs, endMs);
}

export async function deleteEvent(id: string): Promise<void> {
  await Native.deleteEvent(id);
}

export type { AlarmOutcome } from './PyroHornsLlama';
import type { AlarmOutcome } from './PyroHornsLlama';

export async function setAlarm(hour: number, minute: number, label: string): Promise<AlarmOutcome> {
  return Native.setAlarm(hour, minute, label);
}

export async function setTimer(seconds: number, label: string): Promise<void> {
  await Native.setTimer(seconds, label);
}

export async function cancel(handle: number): Promise<void> {
  await Native.cancel(handle);
}

export async function unloadModel(handle: number): Promise<void> {
  await Native.unloadModel(handle);
}

/** Servicio en primer plano mientras hay trabajo (P41). */
/** La conversación a la que lleva el aviso que se tocó (vacío si no hay). */
export const takeRoute = (): string => Native.takeRoute();
export const isMetered = (): boolean => Native.isMetered();
export const isCharging = (): boolean => Native.isCharging();
export function startWork(label: string, route = '', awake = true): void {
  Native.startWork(label, route, awake);
}

export function stopWork(): void {
  Native.stopWork();
}

export function isWorking(): boolean {
  return Native.isWorking();
}

/** El orbe fuera de la app (P40). */
export function closeAssistant(): void {
  Native.closeAssistant();
}

export function isAssistant(): boolean {
  return Native.isAssistant();
}

export function openAssistantSettings(): void {
  Native.openAssistantSettings();
}

/** ¿El ahorro de batería ya no puede cerrar la app? */
export function ignoringBatteryOptimizations(): boolean {
  try {
    return Native.ignoringBatteryOptimizations();
  } catch {
    return false;
  }
}

/** Abre el diálogo del sistema «¿Permitir que PyroHorns ignore la optimización de batería?». false si no se pudo abrir. */
export function requestIgnoreBatteryOptimizations(): boolean {
  try {
    return Native.requestIgnoreBatteryOptimizations();
  } catch {
    return false;
  }
}

/** Una app del teléfono por su nombre visible (JSON {package, label}), o vacío si no está o no se puede ver. */
export function findLauncherApp(labels: string[]): string {
  try {
    return Native.findLauncherApp(labels);
  } catch {
    return '';
  }
}

export function launchApp(packageName: string): boolean {
  try {
    return Native.launchApp(packageName);
  } catch {
    return false;
  }
}

/** Sube, baja o silencia el volumen de música, con el control que muestra Android. */
export function adjustVolume(direction: 'subir' | 'bajar' | 'silenciar'): void {
  try {
    Native.adjustVolume(direction);
  } catch {
    // sin audio en este dispositivo
  }
}

/** Si la app tiene el permiso especial para cambiar el brillo (Ajustes → Apps con acceso especial). */
export function canWriteSettings(): boolean {
  try {
    return Native.canWriteSettings();
  } catch {
    return false;
  }
}

/** Abre la pantalla del sistema donde se concede ese permiso especial. */
export function openWriteSettings(): void {
  Native.openWriteSettings();
}

/** Sube o baja el brillo un 10%; false si falta el permiso especial. */
export function adjustBrightness(direction: 'subir' | 'bajar'): boolean {
  try {
    return Native.adjustBrightness(direction);
  } catch {
    return false;
  }
}

export interface IntentSpec {
  action: string;
  data?: string;
  type?: string;
  package?: string;
  extras?: Record<string, string>;
}

/** Lanza una intención de Android (música, mapas, búsqueda, ajustes…). `false` si ninguna app la atiende. */
export function startIntent(spec: IntentSpec): boolean {
  try {
    return Native.startIntent(JSON.stringify(spec));
  } catch {
    return false;
  }
}

/** Enciende o apaga la linterna. `false` si el teléfono no tiene flash. */
export function setTorch(on: boolean): boolean {
  try {
    return Native.setTorch(on);
  } catch {
    return false;
  }
}

/** Captura de pantalla con el servicio de accesibilidad (Android 9+). `false` si no está activo. */
export function takeScreenshot(): boolean {
  try {
    return Native.takeScreenshot();
  } catch {
    return false;
  }
}

/** Abre el panel rápido de wifi (desde Android 10 ninguna app puede encenderlo o apagarlo sola). */
export function openWifiPanel(): void {
  Native.openWifiPanel();
}

export interface AssistantNotification {
  key: string;
  package: string;
  appLabel: string;
  title: string;
  text: string;
  at: number;
}

export const notificationsAllowed = (): boolean => Native.notificationsAllowed();
export const openNotificationSettings = (): void => Native.openNotificationSettings();
export const recentNotifications = async (limit = 5): Promise<AssistantNotification[]> =>
  JSON.parse(await Native.recentNotifications(limit)) as AssistantNotification[];
export const dismissNotification = (key: string): boolean => Native.dismissNotification(key);
export const replyToNotification = (key: string, text: string): boolean => Native.replyToNotification(key, text);
export const requestSmsPermission = (): Promise<{ granted: boolean }> => Native.requestSmsPermission();
export const readRecentSms = async (limit = 5): Promise<{ from: string; body: string; at: number }[]> =>
  JSON.parse(await Native.readRecentSms(limit)) as { from: string; body: string; at: number }[];
export const sendSms = (number: string, body: string): Promise<boolean> => Native.sendSms(number, body);

/** Texto compartido desde otra app o «crear nota» del sistema (JSON), una sola vez; vacío si no hay (P28-F5). */
export async function takeIncoming(): Promise<string> {
  try {
    return await Native.takeIncoming();
  } catch {
    return '';
  }
}

export function openDefaultAppsSettings(): void {
  Native.openDefaultAppsSettings();
}

/** P70: «startup» (Inicio de aplicaciones de Huawei) o «battery» (optimización de batería). Devuelve qué pantalla abrió. */
export function openBackgroundSettings(which: 'startup' | 'battery'): string {
  return Native.openBackgroundSettings(which);
}

/** «held» la tiene PyroHorns, «available» se puede pedir (Android 14 o superior), «unavailable» este Android no la tiene. */
export function notesRoleState(): 'held' | 'available' | 'unavailable' {
  try {
    return Native.notesRoleState() as 'held' | 'available' | 'unavailable';
  } catch {
    return 'unavailable';
  }
}

export function requestNotesRole(): void {
  Native.requestNotesRole();
}

/** Abre el Reloj en la lista de alarmas, sin crear ninguna. */
export async function showAlarms(): Promise<void> {
  await Native.showAlarms();
}

/** Fluidez (P42): empieza a medir los fotogramas de la pantalla actual. */
export function watchFrames(): void {
  Native.watchFrames();
}

/** Fotogramas desde el último cambio de pantalla (y vacía el contador): JSON {frames, slow, p90, worst}. */
export function screenFrames(): string {
  return Native.screenFrames();
}

/** Una línea por tamaño de orbe dibujado: «bien…», «mal…» o «error…». */
export function orbStatus(): string {
  return Native.orbStatus();
}

/** Descarga un archivo (continúa si quedó a medias). false si se canceló. */
export function downloadFile(url: string, dest: string): Promise<boolean> {
  return Native.downloadFile(url, dest);
}

export function cancelDownload(dest: string): void {
  Native.cancelDownload(dest);
}

export function addDownloadListener(onProgress: (event: { path: string; done: number; total: number }) => void): () => void {
  const sub = Native.addListener('onDownload', onProgress);
  return () => sub.remove();
}

/** Accesibilidad: confirmar en el Reloj las alarmas pedidas. */
export function a11yEnabled(): boolean {
  return Native.a11yEnabled();
}

export function openAccessibilitySettings(): void {
  Native.openAccessibilitySettings();
}

/** Iconos de las barras del sistema oscuros (tema claro) o claros. */
export function setLightBars(light: boolean): void {
  Native.setLightBars(light);
}

/** P94: VPN propia (WireGuard). */
export type VpnScope = 'app' | 'all' | 'except';
export interface VpnStatus {
  state: 'up' | 'down' | 'connecting' | 'error';
  rx?: number;
  tx?: number;
  handshakeAgoS?: number;
  scope?: VpnScope;
  error?: string;
}
/** Guarda el .conf cifrado; devuelve el error si no es válido, o '' si quedó guardado. */
export function vpnSaveConf(text: string): string {
  return Native.vpnSaveConf(text);
}
export function vpnHasConf(): boolean {
  return Native.vpnHasConf();
}
export function vpnClear(): void {
  Native.vpnClear();
}
export function vpnSetScope(scope: VpnScope, apps: string[]): void {
  Native.vpnSetScope(scope, apps);
}
export function vpnGetScope(): { scope: VpnScope; apps: string[] } {
  try {
    return JSON.parse(Native.vpnGetScope()) as { scope: VpnScope; apps: string[] };
  } catch {
    return { scope: 'app', apps: [] };
  }
}
export function vpnPrepared(): boolean {
  return Native.vpnPrepared();
}
export function vpnRequestPermission(): boolean {
  return Native.vpnRequestPermission();
}
export function vpnStart(): void {
  Native.vpnStart();
}
export function vpnStop(): void {
  Native.vpnStop();
}
export function vpnStatus(): VpnStatus {
  try {
    return JSON.parse(Native.vpnStatus()) as VpnStatus;
  } catch {
    return { state: 'down' };
  }
}
export function vpnOpenSystemSettings(): void {
  Native.vpnOpenSystemSettings();
}
export function launchableApps(): { pkg: string; label: string }[] {
  try {
    return JSON.parse(Native.launchableApps()) as { pkg: string; label: string }[];
  } catch {
    return [];
  }
}

/** P85: generar imágenes (stable-diffusion.cpp). */
export function imageGenAvailable(): boolean {
  return Native.imageGenAvailable();
}
/** Genera y guarda un PNG en `out`; devuelve '' si salió bien o el error. */
export function imageGenerate(o: { model: string; prompt: string; negative: string; width: number; height: number; steps: number; seed: number; cfg: number; threads: number; out: string; method?: string; lora?: string; taesd?: string }): Promise<string> {
  const { model, prompt, ...options } = o;
  return Native.imageGenerate(model, prompt, options);
}
export function imageProgress(): { done: number; total: number } {
  const [done = 0, total = 0] = Native.imageProgress();
  return { done, total };
}
export function imageCancel(): void {
  Native.imageCancel();
}
/** Copia el PNG a la galería del teléfono (Imágenes/PyroHorns) y devuelve su content://. */
export function saveImageToGallery(path: string): Promise<string> {
  return Native.saveImageToGallery(path);
}
export const shareFile = (path: string, mime: string): Promise<void> => Native.shareFile(path, mime);
/** P118: copia un video (Películas/PyroHorns) o un audio (Música/PyroHorns) a la galería y devuelve su content://. */
export const saveMediaToGallery = (path: string, mime: string, folder?: string): Promise<string> => Native.saveMediaToGallery(path, mime, folder ?? null);
/** Abre un archivo de la galería con la app que el usuario elija. */
export const openMedia = (uri: string, mime: string): void => Native.openMedia(uri, mime);
export const shareMedia = (uri: string, mime: string): void => Native.shareMedia(uri, mime);
/** P118 (B1): las cookies del navegador de la app para esa dirección (`nombre=valor; …`, también las HttpOnly). */
export const webCookies = (url: string): string => Native.webCookies(url);
/** Borra del navegador de la app las cookies de esa dirección; devuelve cuántas había. */
export const forgetWebCookies = (url: string): number => Native.forgetWebCookies(url);
export function shareImage(uri: string): void {
  Native.shareImage(uri);
}

/** S15: ignorar toques con otra app encima. */
export function filterObscuredTouches(on: boolean): void {
  Native.filterObscuredTouches(on);
}

/** v1 etapa 3: contenido de un documento y vectores de significado. */
export function readDocument(uri: string, kind: string): Promise<string> {
  return Native.readDocument(uri, kind);
}
export function embedTexts(model: string, texts: string[], threads: number): Promise<number[][]> {
  return Native.embedTexts(model, texts, threads);
}
export function pdfPageTexts(uri: string): Promise<string[]> {
  return Native.pdfPageTexts(uri);
}

/** P061 (B): genera `text` con una voz propia y lo guarda como WAV en `out` (ruta normal). Devuelve los segundos de audio. */
export function voiceToFile(dir: string, data: string, text: string, sid: number, speed: number, out: string): Promise<number> {
  return Native.voiceToFile(dir, data, text, sid, speed, out);
}

/** P061: dibuja la página `index` (desde 0) de un PDF en el PNG `out` (ruta normal, sin file://) y devuelve su ruta. */
export function pdfRenderPage(uri: string, index: number, out: string, maxSide = 1600): Promise<string> {
  return Native.pdfRenderPage(uri, index, out, maxSide);
}
/** Reconoce la foto de una página (desde 0). */
export async function ocrPage(uri: string, index: number, dataDir: string, language: string): Promise<{ text: string; confidence: number }> {
  return JSON.parse(await Native.ocrPage(uri, index, dataDir, language)) as { text: string; confidence: number };
}
/** Finanzas: avisos del banco leídos de las notificaciones o del correo. */
export const bankAllowed = (): boolean => Native.bankAllowed();
export const bankSettings = (): void => Native.bankSettings();
export const bankTake = (): { text: string; at: number }[] => JSON.parse(Native.bankTake()) as { text: string; at: number }[];
export const bankImap = async (host: string, user: string, password: string, after: number, days: number, terms: string[]): Promise<{ uid: number; date: number; raw: string }[]> =>
  JSON.parse(await Native.bankImap(host, user, password, after, days, terms)) as { uid: number; date: number; raw: string }[];
/** Salud: pide a Gadgetbridge un export nuevo; false si no está instalada. */
export const healthExport = (): boolean => Native.healthExport();
/** Un televisor encontrado en la wifi. */
export interface Tv {
  type: 'dlna' | 'cast';
  name: string;
  host: string;
  port: number;
  control: string;
  /** DLNA: rutas para el volumen y para preguntar los formatos. */
  volume?: string;
  manager?: string;
}
export const castMirror = (): boolean => Native.castMirror();
export const castDiscover = async (): Promise<Tv[]> => JSON.parse(await Native.castDiscover()) as Tv[];
export const castPlay = (tv: Tv, uri: string, mime: string, title: string): Promise<void> => Native.castPlay(JSON.stringify(tv), uri, mime, title);
export const castStop = (): Promise<void> => Native.castStop();
export const castSink = (tv: Tv): Promise<string> => Native.castSink(JSON.stringify(tv));
/** El video pasado a MP4 sin recomprimir; devuelve su dirección. */
export const castRemux = (uri: string): Promise<string> => Native.castRemux(uri);
export const castStatus = async (): Promise<unknown> => JSON.parse(await Native.castStatus()) as unknown;
export const castControl = (action: 'pause' | 'play' | 'seek' | 'volume', value = 0): Promise<void> => Native.castControl(action, value);
/** Los colores del orbe (cuatro, «#rrggbb»): siguen al tema elegido. */
export const setOrbColors = (colors: readonly string[]): void => Native.setOrbColors([...colors]);
/** PyroHorns como calendario: lo que hay en los calendarios de Android. */
export const calendarList = async (): Promise<unknown[]> => JSON.parse(await Native.calendarList()) as unknown[];
export const calendarEvents = async (start: number, end: number): Promise<unknown[]> => JSON.parse(await Native.calendarEvents(start, end)) as unknown[];
export const calendarReminder = (id: string): Promise<number> => Native.calendarReminder(id);
export const calendarSave = (event: object): Promise<string> => Native.calendarSave(JSON.stringify(event));
export const calendarRemove = (id: string, instanceStart: number): Promise<boolean> => Native.calendarRemove(id, instanceStart);
export const calendarCreateLocal = (name: string): Promise<string> => Native.calendarCreateLocal(name);
export const isCalendarApp = (): boolean => Native.isCalendarApp();
export const setCalendarApp = (on: boolean): Promise<void> => Native.setCalendarApp(on);
export const pinCalendarShortcut = (): Promise<boolean> => Native.pinCalendarShortcut();
/** Los archivos de un .zip, copiados a la caché. */
export const unzipFiles = async (uri: string): Promise<{ name: string; uri: string }[]> => JSON.parse(await Native.unzipFiles(uri)) as { name: string; uri: string }[];
/** Escáner: esquinas del papel en una foto (píxeles de la imagen ya orientada). */
export async function scanDetect(path: string, minArea = 0.06): Promise<{ w: number; h: number; corners: number[]; found: boolean; confidence: number }> {
  return JSON.parse(await Native.scanDetect(path, minArea)) as { w: number; h: number; corners: number[]; found: boolean; confidence: number };
}

/** Escáner: endereza con las esquinas, limpia con el filtro y guarda un JPEG. */
export async function scanProcess(path: string, corners: number[], mode: string, rotate: number, out: string, maxSide: number): Promise<{ path: string; w: number; h: number }> {
  return JSON.parse(await Native.scanProcess(path, JSON.stringify(corners), mode, rotate, out, maxSide)) as { path: string; w: number; h: number };
}

/** Firmas y huellas: la tinta de una foto, en un PNG transparente y recortado. */
export async function scanSeal(path: string, tint: string, sensitivity: number, out: string): Promise<{ path: string; w: number; h: number }> {
  return JSON.parse(await Native.scanSeal(path, tint, sensitivity, out)) as { path: string; w: number; h: number };
}

/** Pega sellos (firmas y huellas PNG) en una página: centro y ancho como fracción de la página. */
export async function scanStamps(path: string, stamps: { seal: string; x: number; y: number; w: number }[], out: string): Promise<{ path: string; w: number; h: number }> {
  return JSON.parse(await Native.scanStamps(path, JSON.stringify(stamps), out)) as { path: string; w: number; h: number };
}

/** Escáner: el frente y el reverso de una identificación en una sola hoja A4. */
export async function scanCompose(front: string, back: string, out: string): Promise<{ path: string; w: number; h: number }> {
  return JSON.parse(await Native.scanCompose(front, back, out)) as { path: string; w: number; h: number };
}

/** Escáner: un PDF con una página por imagen y, si se da, el texto de cada una escondido para buscar. */
export async function scanPdf(paths: string[], texts: string[], out: string): Promise<{ path: string; bytes: number; pages: number }> {
  return JSON.parse(await Native.scanPdf(JSON.stringify(paths), JSON.stringify(texts), out)) as { path: string; bytes: number; pages: number };
}

export async function ocrImage(uri: string, dataDir: string, language: string): Promise<{ text: string; confidence: number }> {
  return JSON.parse(await Native.ocrImage(uri, dataDir, language)) as { text: string; confidence: number };
}
/** Abre un archivo de audio para transcribirlo: cuántos tramos tiene y cuánto dura. */
export function audioOpen(uri: string): Promise<{ chunks: number; seconds: number }> {
  return Native.audioOpen(uri);
}
export function audioChunk(index: number, modelPath: string, threads: number): Promise<string> {
  return Native.audioChunk(index, modelPath, threads);
}
export function audioClose(): Promise<void> {
  return Native.audioClose();
}
/** Apps con icono y sus permisos concedidos (JSON). */
export async function appsAudit(): Promise<unknown[]> {
  return JSON.parse(await Native.appsAudit()) as unknown[];
}
/** Contenido del manifiesto de un APK (ruta normal, p. ej. una copia en la caché). */
export async function apkAudit(path: string): Promise<unknown> {
  return JSON.parse(await Native.apkAudit(path)) as unknown;
}
export function ocrClose(): Promise<void> {
  return Native.ocrClose();
}
export function embedFree(): Promise<void> {
  return Native.embedFree();
}
