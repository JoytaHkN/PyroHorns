import type { LlamaNativeEvent } from './PyroHornsLlama';
import { fsAsync, fsSync, puenteArchivos, type InfoArchivo } from '../../../src/desktop/fs/puente';

/** En el escritorio (Tauri) los archivos son reales; en el navegador suelto no hay nada. */
const escritorio = (): boolean => puenteArchivos() !== null;

/** Una operación de sistema del escritorio (síncrona, como en el teléfono); si falla o no es el escritorio, `otro`. */
function sistema<T>(op: string, args: Record<string, unknown>, otro: T): T {
  if (!escritorio()) return otro;
  try {
    return fsSync<T>(op, args);
  } catch {
    return otro;
  }
}

export async function isLlamaNativeAvailable(): Promise<boolean> {
  return false;
}

export function hasAllFilesAccess(): boolean {
  return escritorio();
}

export function fileSize(path: string): number {
  if (!escritorio()) return -1;
  try {
    const i = fsSync<InfoArchivo>('info', { path });
    return i.exists && !i.isDirectory ? i.size : -1;
  } catch {
    return -1;
  }
}

export function readDiagnostics(): string | null {
  return sistema<string | null>('diag_read', {}, null);
}

export function clearDiagnostics(): void {
  sistema('diag_clear', {}, null);
}

export function appendDiag(line: string): void {
  sistema('diag_append', { line }, null);
}

export function appendDiagText(line: string): void {
  sistema('diag_text_append', { line }, null);
}

export function clearDiagTexts(): void {
  sistema('diag_texts_clear', {}, null);
}

export async function fullDiagnostics(logcatLines?: number): Promise<string | null> {
  return sistema<string | null>('diag_full', { lines: logcatLines ?? 200 }, null);
}

export async function writeTextFile(path: string, text: string): Promise<void> {
  if (escritorio()) await fsAsync('write', { path, data: text, enc: 'utf8' });
}

export async function readTextFile(path: string): Promise<string> {
  if (escritorio()) return fsAsync<string>('read_text', { path });
  return '';
}

export async function voiceSelfTest(_phrase: string, _modelPaths: string[], _threads: number, _prompt: string): Promise<string> {
  return onlyAndroid();
}

export async function calendarSummary(): Promise<string> {
  return onlyAndroid();
}

export function requestAllFilesAccess(): void {}

export async function benchRun(): Promise<string> {
  throw new Error('El motor nativo solo está disponible en Android');
}

export function readMemoryInfo(): string | null {
  return sistema<string | null>('mem_info', {}, null);
}

export function readCpuInfo(): string | null {
  return sistema<string | null>('cpu_info', {}, null);
}

export function readDeviceStatus(): string | null {
  return sistema<string | null>('device_status', {}, null);
}

export function resetPeakMemory(): boolean {
  return sistema<boolean>('reset_peak', {}, false);
}

export function keepScreenOn(on: boolean): void {
  sistema('screen_on', { on }, null);
}

export async function loadModel(): Promise<number> {
  throw new Error('El motor nativo solo está disponible en Android');
}

export async function generate(
  _handle: number,
  _messages: { role: string; content: string }[],
  _threads: number,
  _noThink: boolean,
  _onEvent: (event: LlamaNativeEvent) => void
): Promise<void> {
  throw new Error('El motor nativo solo está disponible en Android');
}

export async function warm(): Promise<void> {}

export async function complete(): Promise<string> {
  return '';
}

export async function describeImage(): Promise<string> {
  throw new Error('La visión solo está disponible en Android');
}

export async function unloadVision(): Promise<void> {}

const onlyAndroid = (): never => {
  throw new Error('Solo disponible en Android');
};

// Dictado en el escritorio (P087, fase 4b): micrófono y Canary en Rust (desktop-tauri/src/dictado.rs). El permiso lo pide el sistema al abrir el micrófono.
export async function requestMicrophonePermission(): Promise<boolean> {
  return escritorio();
}

/** `prompt` (vocabulario de whisper) no lo usa Canary. */
export async function listenOnce(
  modelPath: string,
  threads: number,
  maxSeconds: number,
  silenceSeconds: number,
  _prompt: string,
  language = 'es',
): Promise<string> {
  if (!escritorio()) return onlyAndroid();
  return fsAsync<string>('listen_once', { model: modelPath, threads, maxSeconds, silenceSeconds, language });
}

export async function contactNames(_limit: number): Promise<string[]> {
  return [];
}

export async function openCalendarAt(_millis: number): Promise<void> {
  onlyAndroid();
}

export async function stopListening(): Promise<void> {
  if (escritorio()) await fsAsync('listen_stop', {});
}

export async function discardListening(): Promise<void> {
  if (escritorio()) await fsAsync('listen_discard', {});
}

export function addVoiceLevelListener(onLevel: (event: { level: number; ended: boolean }) => void): () => void {
  const p = (globalThis as { pyrohornsDesktop?: { onVoiceLevel?: (cb: (e: { level: number; ended: boolean }) => void) => () => void } }).pyrohornsDesktop;
  return p?.onVoiceLevel ? p.onVoiceLevel(onLevel) : () => {};
}

export async function fileSha256(path: string): Promise<string> {
  if (!escritorio()) return onlyAndroid();
  return fsAsync<string>('digest', { path, algo: 'SHA-256' });
}

export async function requestContactsPermission(): Promise<boolean> {
  return false;
}

export async function contactIndex(): Promise<string> {
  return onlyAndroid();
}

export async function contactDetails(_ids: string[]): Promise<string> {
  return onlyAndroid();
}

export async function dialNumber(_number: string): Promise<void> {
  onlyAndroid();
}

export async function openWhatsApp(_number: string): Promise<void> {
  onlyAndroid();
}

export async function requestCalendarPermission(): Promise<boolean> {
  return false;
}

export async function addEvent(_title: string, _startMs: number, _endMs: number): Promise<string> {
  return onlyAndroid();
}

export async function deleteEvent(_id: string): Promise<void> {}

export async function setAlarm(_hour: number, _minute: number, _label: string): Promise<'guardada' | 'apagado' | 'sin_editor' | 'sin_boton' | 'no_cerro'> {
  return onlyAndroid();
}

export async function setTimer(_seconds: number, _label: string): Promise<void> {
  onlyAndroid();
}

export async function cancel(): Promise<void> {}

export async function unloadModel(): Promise<void> {}

export function startWork(_label: string, _route = '', awake = true): void {
  sistema('work_start', { awake }, null);
}

export function stopWork(): void {
  sistema('work_stop', {}, null);
}

export function isWorking(): boolean {
  return sistema<boolean>('work_is', {}, false);
}

export function closeAssistant(): void {}

export function isAssistant(): boolean {
  return false;
}

export function openAssistantSettings(): void {}
/** En el escritorio no hay optimización de batería que limite la app: cuenta como ya permitido. */
export function ignoringBatteryOptimizations(): boolean {
  return escritorio();
}
export function requestIgnoreBatteryOptimizations(): boolean {
  return escritorio();
}

export function findLauncherApp(_labels: string[]): string {
  return '';
}

export function launchApp(_packageName: string): boolean {
  return false;
}

export function adjustVolume(_direction: 'subir' | 'bajar' | 'silenciar'): void {}

export function canWriteSettings(): boolean {
  return false;
}

export function openWriteSettings(): void {}

export function adjustBrightness(_direction: 'subir' | 'bajar'): boolean {
  return false;
}

export function openWifiPanel(): void {}

export interface IntentSpec {
  action: string;
  data?: string;
  type?: string;
  package?: string;
  extras?: Record<string, string>;
}
export function startIntent(_spec: IntentSpec): boolean {
  return false;
}
export function setTorch(_on: boolean): boolean {
  return false;
}
export function takeScreenshot(): boolean {
  return false;
}

export interface AssistantNotification {
  key: string;
  package: string;
  appLabel: string;
  title: string;
  text: string;
  at: number;
}
export const notificationsAllowed = (): boolean => false;
export const openNotificationSettings = (): void => {};
export const recentNotifications = async (_limit = 5): Promise<AssistantNotification[]> => [];
export const dismissNotification = (_key: string): boolean => false;
export const replyToNotification = (_key: string, _text: string): boolean => false;
export const requestSmsPermission = async (): Promise<{ granted: boolean }> => ({ granted: false });
export const readRecentSms = async (_limit = 5): Promise<{ from: string; body: string; at: number }[]> => [];
export const sendSms = async (_number: string, _body: string): Promise<boolean> => false;

export async function takeIncoming(): Promise<string> {
  return '';
}

export function openDefaultAppsSettings(): void {}

export function openBackgroundSettings(_which: 'startup' | 'battery'): string {
  return 'ninguna';
}

export function notesRoleState(): 'held' | 'available' | 'unavailable' {
  return 'unavailable';
}

export function requestNotesRole(): void {}

export async function showAlarms(): Promise<void> {
  throw new Error('Solo en Android.');
}

export function watchFrames(): void {}

/** Una línea por tamaño de orbe dibujado: «bien…», «mal…» o «error…». */
export function orbStatus(): string {
  return '';
}

/** La descarga se identifica por su destino (como en Android): así `cancelDownload(dest)` sabe cuál parar. */
export async function downloadFile(url: string, dest: string): Promise<boolean> {
  const p = puenteArchivos();
  if (!p) throw new Error('Solo en Android.');
  await p.fsDownload(url, dest, dest, true);
  return true;
}

export function cancelDownload(dest: string): void {
  void puenteArchivos()?.fsCancel(dest);
}

export function addDownloadListener(onProgress: (event: { path: string; done: number; total: number }) => void): () => void {
  const p = puenteArchivos();
  if (!p) return () => {};
  return p.onDownload((e) => onProgress({ path: e.path, done: e.done, total: e.total }));
}

export function a11yEnabled(): boolean {
  return false;
}

export function openAccessibilitySettings(): void {}

/** Iconos de las barras del sistema oscuros (tema claro) o claros. */
export function setLightBars(_light: boolean): void {}

export async function ttsReport(_phrase: string): Promise<string> {
  throw new Error('Solo en el teléfono.');
}

export function openTtsSettings(): void {}

// Voz en el escritorio (P087, fase 4): las voces de PyroHorns con el motor sherpa-onnx; ver desktop-tauri/src/voz.rs.
export function voicesDir(): string {
  return sistema<string>('voices_dir', {}, '');
}

export async function voiceExtract(source: string, dest: string, data: string, stamp: string): Promise<void> {
  if (!escritorio()) throw new Error('Solo en el teléfono.');
  await fsAsync('voice_extract', { source, dest, data, stamp });
}

/** `pitch` no lo admite el motor del escritorio: se ignora. */
export async function voiceSpeak(dir: string, data: string, text: string, sid: number, speed: number, _pitch: number): Promise<void> {
  if (!escritorio()) throw new Error('Solo en el teléfono.');
  await fsAsync('voice_speak', { dir, data, text, sid, speed });
}

export function voiceStop(): void {
  sistema<unknown>('voice_stop', {}, null);
}

export async function recordSample(_path: string): Promise<number> {
  throw new Error('Solo en el teléfono.');
}

export function voiceWarm(_dir: string, _data: string): void {}

export async function voiceMeasure(dir: string, data: string, text: string, sid: number): Promise<string> {
  if (!escritorio()) throw new Error('Solo en el teléfono.');
  return fsAsync<string>('voice_measure', { dir, data, text, sid });
}

export function voicePrune(keep: string[]): void {
  sistema<unknown>('voice_prune', { keep }, null);
}

export function voiceDelete(path: string): void {
  sistema<unknown>('voice_delete', { path }, null);
}

export function screenFrames(): string {
  return '{"frames":0,"slow":0,"p90":0,"worst":0}';
}

export function dictationDir(): string {
  return sistema<string>('dictation_dir', {}, '');
}

export async function dictationExtract(archive: string, dest: string, kind: string, stamp: string): Promise<void> {
  if (!escritorio()) throw new Error('Solo en el teléfono.');
  await fsAsync('dictation_extract', { archive, dest, kind, stamp });
}

export async function transcribeLast(_modelPath: string, _threads: number, _prompt: string): Promise<string> {
  return '';
}

export async function listEvents(_startMs: number, _endMs: number): Promise<string> {
  return '[]';
}

export function deviceModel(): string {
  return sistema<string>('device_model', {}, 'navegador');
}

export async function requestLocationPermission(): Promise<boolean> {
  return false;
}

export async function coarsePlace(): Promise<string> {
  return '';
}

export async function nearestPlaces(_lat: number, _lon: number, _count: number): Promise<string> {
  return '[]';
}

export async function requestMediaLocationPermission(): Promise<boolean> {
  return false;
}

export async function photoGps(_fileName: string, _uri: string): Promise<string> {
  return '';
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
export function vpnSaveConf(_text: string): string {
  return 'Solo en Android.';
}
export function vpnHasConf(): boolean {
  return false;
}
export function vpnClear(): void {
}
export function vpnSetScope(scope: VpnScope, apps: string[]): void {
  void scope;
  void apps;
}
export function vpnGetScope(): { scope: VpnScope; apps: string[] } {
  return { scope: 'app', apps: [] };
}
export function vpnPrepared(): boolean {
  return false;
}
export function vpnRequestPermission(): boolean {
  return false;
}
export function vpnStart(): void {
}
export function vpnStop(): void {
}
export function vpnStatus(): VpnStatus {
  return { state: 'down' };
}
export function vpnOpenSystemSettings(): void {
}
export function launchableApps(): { pkg: string; label: string }[] {
  return [];
}

export function imageGenAvailable(): boolean {
  return false;
}
export async function imageGenerate(_o: { model: string; prompt: string; negative: string; width: number; height: number; steps: number; seed: number; cfg: number; threads: number; out: string; method?: string; lora?: string; taesd?: string }): Promise<string> {
  return 'Solo en Android.';
}
export function imageProgress(): { done: number; total: number } {
  return { done: 0, total: 0 };
}
export function imageCancel(): void {}
export async function saveImageToGallery(path: string): Promise<string> {
  if (!escritorio()) throw new Error('Solo en Android.');
  return fsAsync<string>('save_media', { path, mime: 'image/png' });
}
export function shareImage(uri: string): void {
  void puenteArchivos()?.revealPath(uri);
}

export function filterObscuredTouches(_on: boolean): void {}

export async function readDocument(uri: string, kind: string): Promise<string> {
  if (escritorio()) return fsAsync<string>('read_document', { path: uri, kind });
  throw new Error('Solo en Android.');
}
export async function embedTexts(model: string, texts: string[], threads: number): Promise<number[][]> {
  if (!escritorio()) throw new Error('Solo en Android.');
  return fsAsync<number[][]>('embed_texts', { model, texts, threads });
}
export async function embedFree(): Promise<void> {
  if (escritorio()) await fsAsync('embed_free', {});
}
export async function pdfPageTexts(uri: string): Promise<string[]> {
  if (escritorio()) return fsAsync<string[]>('pdf_pages', { path: uri });
  throw new Error('Solo en Android');
}

export async function voiceToFile(dir: string, data: string, text: string, sid: number, speed: number, out: string): Promise<number> {
  if (!escritorio()) throw new Error('Guardar el podcast solo funciona en la app de Android o del computador.');
  return fsAsync<number>('voice_to_file', { dir, data, text, sid, speed, out });
}
export async function pdfRenderPage(uri: string, index: number, out: string, maxSide = 1600): Promise<string> {
  if (escritorio()) return fsAsync<string>('pdf_render', { path: uri, index, out, maxSide });
  throw new Error('Ver la página de un PDF solo funciona en la app de Android.');
}
export async function ocrPage(uri: string, index: number, dataDir: string, language: string): Promise<{ text: string; confidence: number }> {
  if (escritorio()) return fsAsync<{ text: string; confidence: number }>('ocr_page', { path: uri, index, dataDir, language });
  throw new Error('Solo en Android');
}
export async function ocrClose(): Promise<void> {}
export async function appsAudit(): Promise<unknown[]> {
  return [];
}
export async function apkAudit(_path: string): Promise<unknown> {
  throw new Error('Solo en Android');
}
export async function audioOpen(_uri: string): Promise<{ chunks: number; seconds: number }> {
  throw new Error('Solo en Android');
}
export async function audioChunk(_index: number, _modelPath: string, _threads: number): Promise<string> {
  return '';
}
export async function audioClose(): Promise<void> {}
export const calendarList = async (): Promise<unknown[]> => [];
export const calendarEvents = async (_start: number, _end: number): Promise<unknown[]> => [];
export const calendarReminder = async (_id: string): Promise<number> => -1;
export async function calendarSave(_event: object): Promise<string> {
  throw new Error('Solo en Android');
}
export const calendarRemove = async (_id: string, _instanceStart: number): Promise<boolean> => false;
export async function calendarCreateLocal(_name: string): Promise<string> {
  throw new Error('Solo en Android');
}
export const isCalendarApp = (): boolean => false;
export const setCalendarApp = async (_on: boolean): Promise<void> => {};
export const pinCalendarShortcut = async (): Promise<boolean> => false;
export const unzipFiles = async (uri: string): Promise<{ name: string; uri: string }[]> => (escritorio() ? fsAsync<{ name: string; uri: string }[]>('unzip', { path: uri }) : []);
export async function scanDetect(_path: string, _minArea = 0.06): Promise<{ w: number; h: number; corners: number[]; found: boolean; confidence: number }> {
  throw new Error('El escáner solo funciona en el teléfono.');
}
export async function scanProcess(_path: string, _corners: number[], _mode: string, _rotate: number, _out: string, _maxSide: number): Promise<{ path: string; w: number; h: number }> {
  throw new Error('El escáner solo funciona en el teléfono.');
}
export async function scanSeal(_path: string, _tint: string, _sensitivity: number, _out: string): Promise<{ path: string; w: number; h: number }> {
  throw new Error('El escáner solo funciona en el teléfono.');
}
export async function scanStamps(_path: string, _stamps: { seal: string; x: number; y: number; w: number }[], _out: string): Promise<{ path: string; w: number; h: number }> {
  throw new Error('El escáner solo funciona en el teléfono.');
}
export async function scanCompose(_front: string, _back: string, _out: string): Promise<{ path: string; w: number; h: number }> {
  throw new Error('El escáner solo funciona en el teléfono.');
}
export async function scanPdf(_paths: string[], _texts: string[], _out: string): Promise<{ path: string; bytes: number; pages: number }> {
  throw new Error('El escáner solo funciona en el teléfono.');
}

export async function ocrImage(uri: string, dataDir: string, language: string): Promise<{ text: string; confidence: number }> {
  if (escritorio()) return fsAsync<{ text: string; confidence: number }>('ocr_image', { path: uri, dataDir, language });
  throw new Error('Solo en Android');
}
export const setOrbColors = (_colors: readonly string[]): void => {};
export interface Tv {
  type: 'dlna' | 'cast';
  name: string;
  host: string;
  port: number;
  control: string;
  volume?: string;
  manager?: string;
}
export const healthExport = (): boolean => false;
export const castMirror = (): boolean => false;
export const castDiscover = async (): Promise<Tv[]> => [];
export async function castPlay(_tv: Tv, _uri: string, _mime: string, _title: string): Promise<void> {
  throw new Error('Solo en Android');
}
export const castStop = async (): Promise<void> => {};
export const castSink = async (_tv: Tv): Promise<string> => '';
export async function castRemux(_uri: string): Promise<string> {
  throw new Error('Solo en Android');
}
export const castStatus = async (): Promise<unknown> => ({ state: 'stopped', position: 0, duration: 0, volume: -1, served: 0 });
export const castControl = async (_action: 'pause' | 'play' | 'seek' | 'volume', _value = 0): Promise<void> => {};
export const bankAllowed = (): boolean => false;
export const bankSettings = (): void => {};
export const bankTake = (): { text: string; at: number }[] => [];
export async function bankImap(_host: string, _user: string, _password: string, _after: number, _days: number, _terms: string[]): Promise<{ uid: number; date: number; raw: string }[]> {
  throw new Error('Solo en Android');
}
export async function shareFile(path: string, _mime: string): Promise<void> {
  const p = puenteArchivos();
  if (!p) throw new Error('Solo en Android');
  await p.revealPath(path);
}
export async function saveMediaToGallery(path: string, mime: string, folder?: string): Promise<string> {
  if (!escritorio()) throw new Error('Solo en Android');
  return fsAsync<string>('save_media', { path, mime, folder: folder ?? '' });
}
export function openMedia(uri: string, _mime: string): void {
  const p = puenteArchivos();
  if (!p) throw new Error('Solo en Android');
  void p.openPath(uri);
}
export function shareMedia(uri: string, _mime: string): void {
  const p = puenteArchivos();
  if (!p) throw new Error('Solo en Android');
  void p.revealPath(uri);
}
export const webCookies = (_url: string): string => '';
export const forgetWebCookies = (_url: string): number => 0;
export const takeRoute = (): string => '';
export const isMetered = (): boolean => false;
export const isCharging = (): boolean => sistema<boolean>('is_charging', {}, false);
