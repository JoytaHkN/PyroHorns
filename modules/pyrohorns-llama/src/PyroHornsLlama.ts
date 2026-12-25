import { NativeModule, requireNativeModule } from 'expo';

export type LlamaEventType = 'token' | 'usage' | 'error' | 'done';

export interface LlamaNativeEvent {
  handle: number;
  type: LlamaEventType;
  text: string;
  usage: string;
}

/** Volumen del micrófono (0 a 1) mientras se graba; `ended` cuando la grabación termina. */
export interface DownloadEvent {
  path: string;
  done: number;
  total: number;
}

export interface VoiceLevelEvent {
  level: number;
  ended: boolean;
}

/** Resultado de pedir una alarma: «guardada» (se pulsó ✓), «apagado» (sin control) o dónde falló. */
export type AlarmOutcome = 'guardada' | 'apagado' | 'sin_editor' | 'sin_boton' | 'no_cerro';

declare class PyroHornsLlamaModule extends NativeModule<{
  onEvent: (event: LlamaNativeEvent) => void;
  onVoiceLevel: (event: VoiceLevelEvent) => void;
  onDownload: (event: DownloadEvent) => void;
}> {
  isAvailable(): Promise<boolean>;
  hasAllFilesAccess(): boolean;
  requestAllFilesAccess(): void;
  fileSize(path: string): number;
  diagnostics(): string;
  clearDiagnostics(): void;
  appendDiag(line: string): void;
  appendDiagText(line: string): void;
  clearDiagTexts(): void;
  fullDiagnostics(logcatLines: number): Promise<string>;
  writeTextFile(path: string, text: string): Promise<void>;
  readTextFile(path: string): Promise<string>;
  voiceSelfTest(phrase: string, modelPaths: string[], threads: number, prompt: string): Promise<string>;
  ttsReport(phrase: string): Promise<string>;
  openTtsSettings(): void;
  voicesDir(): string;
  voiceExtract(source: string, dest: string, data: string, stamp: string): Promise<void>;
  voicePrune(keep: string[]): void;
  dictationDir(): string;
  dictationExtract(archive: string, dest: string, kind: string, stamp: string): Promise<void>;
  voiceSpeak(dir: string, data: string, text: string, sid: number, speed: number, pitch: number): Promise<void>;
  voiceStop(): void;
  recordSample(path: string): Promise<number>;
  voiceWarm(dir: string, data: string): void;
  voiceMeasure(dir: string, data: string, text: string, sid: number): Promise<string>;
  voiceDelete(path: string): boolean;
  calendarSummary(): Promise<string>;
  loadModel(path: string, contextTokens: number, threads: number, useMmap: boolean): Promise<number>;
  bench(handle: number, nPrompt: number, nGen: number, threads: number): Promise<string>;
  memoryInfo(): string;
  cpuInfo(): string;
  deviceStatus(): string;
  resetPeakMemory(): boolean;
  keepScreenOn(on: boolean): void;
  startWork(label: string, route: string, awake: boolean): void;
  takeRoute(): string;
  isMetered(): boolean;
  isCharging(): boolean;
  stopWork(): void;
  isWorking(): boolean;
  watchFrames(): void;
  screenFrames(): string;
  readDocument(uri: string, kind: string): Promise<string>;
  embedTexts(model: string, texts: string[], threads: number): Promise<number[][]>;
  embedFree(): Promise<void>;
  pdfPageTexts(uri: string): Promise<string[]>;
  ocrPage(uri: string, index: number, dataDir: string, language: string): Promise<string>;
  ocrClose(): Promise<void>;
  appsAudit(): Promise<string>;
  setOrbColors(colors: string[]): void;
  bankAllowed(): boolean;
  bankSettings(): void;
  bankTake(): string;
  bankImap(host: string, user: string, password: string, after: number, days: number, terms: string[]): Promise<string>;
  bankMailFetch(host: string, user: string, password: string, messageId: string, uid: number): Promise<string>;
  healthExport(): boolean;
  castMirror(): boolean;
  castDiscover(): Promise<string>;
  castPlay(device: string, uri: string, mime: string, title: string): Promise<void>;
  castStop(): Promise<void>;
  castSink(device: string): Promise<string>;
  castRemux(uri: string): Promise<string>;
  castStatus(): Promise<string>;
  castControl(action: string, value: number): Promise<void>;
  calendarList(): Promise<string>;
  calendarEvents(start: number, end: number): Promise<string>;
  calendarReminder(id: string): Promise<number>;
  calendarSave(json: string): Promise<string>;
  calendarRemove(id: string, instanceStart: number): Promise<boolean>;
  calendarCreateLocal(name: string): Promise<string>;
  isCalendarApp(): boolean;
  setCalendarApp(on: boolean): Promise<void>;
  pinCalendarShortcut(): Promise<boolean>;
  unzipFiles(uri: string): Promise<string>;
  ocrImage(uri: string, dataDir: string, language: string): Promise<string>;
  scanDetect(path: string, minArea: number): Promise<string>;
  scanProcess(path: string, corners: string, mode: string, rotate: number, out: string, maxSide: number): Promise<string>;
  scanPdf(paths: string, texts: string, out: string): Promise<string>;
  scanCompose(front: string, back: string, out: string): Promise<string>;
  scanSeal(path: string, tint: string, sensitivity: number, out: string): Promise<string>;
  scanStamps(path: string, stamps: string, out: string): Promise<string>;
  audioOpen(uri: string): Promise<{ chunks: number; seconds: number }>;
  audioChunk(index: number, modelPath: string, threads: number): Promise<string>;
  audioClose(): Promise<void>;
  apkAudit(path: string): Promise<string>;
  filterObscuredTouches(on: boolean): void;
  orbStatus(): string;
  a11yEnabled(): boolean;
  setLightBars(light: boolean): void;
  openAccessibilitySettings(): void;
  downloadFile(url: string, dest: string): Promise<boolean>;
  cancelDownload(dest: string): void;
  closeAssistant(): void;
  showAlarms(): Promise<void>;
  isAssistant(): boolean;
  openAssistantSettings(): void;
  ignoringBatteryOptimizations(): boolean;
  requestIgnoreBatteryOptimizations(): boolean;
  takeIncoming(): Promise<string>;
  findLauncherApp(labels: string[]): string;
  launchApp(packageName: string): boolean;
  startIntent(spec: string): boolean;
  setTorch(on: boolean): boolean;
  takeScreenshot(): boolean;
  adjustVolume(direction: string): void;
  canWriteSettings(): boolean;
  openWriteSettings(): void;
  adjustBrightness(direction: string): boolean;
  openWifiPanel(): void;
  notificationsAllowed(): boolean;
  openNotificationSettings(): void;
  recentNotifications(limit: number): Promise<string>;
  dismissNotification(key: string): boolean;
  replyToNotification(key: string, text: string): boolean;
  requestSmsPermission(): Promise<{ granted: boolean }>;
  readRecentSms(limit: number): Promise<string>;
  sendSms(number: string, body: string): Promise<boolean>;
  openDefaultAppsSettings(): void;
  openBackgroundSettings(which: string): string;
  imageGenAvailable(): boolean;
  imageGenerate(model: string, prompt: string, options: { negative: string; width: number; height: number; steps: number; seed: number; cfg: number; threads: number; out: string; method?: string; lora?: string; taesd?: string }): Promise<string>;
  imageProgress(): number[];
  imageCancel(): void;
  saveImageToGallery(path: string): Promise<string>;
  shareImage(uri: string): void;
  shareFile(path: string, mime: string): Promise<void>;
  viewFile(path: string, mime: string): Promise<void>;
  vpnSaveConf(text: string): string;
  vpnHasConf(): boolean;
  vpnClear(): void;
  vpnSetScope(scope: string, apps: string[]): void;
  vpnGetScope(): string;
  vpnPrepared(): boolean;
  vpnRequestPermission(): boolean;
  vpnStart(): void;
  vpnStop(): void;
  vpnStatus(): string;
  vpnOpenSystemSettings(): void;
  launchableApps(): string;
  notesRoleState(): string;
  requestNotesRole(): void;
  generate(handle: number, roles: string[], contents: string[], threads: number, noThink: boolean): Promise<void>;
  warm(handle: number, roles: string[], contents: string[], threads: number): Promise<void>;
  complete(handle: number, roles: string[], contents: string[], threads: number, noThink: boolean, maxTokens: number, singleLine: boolean): Promise<string>;
  describeImage(handle: number, mmproj: string, image: string, prompt: string, threads: number, maxTokens: number): Promise<string>;
  unloadVision(handle: number): Promise<void>;
  requestMicrophonePermission(): Promise<{ granted: boolean }>;
  listenOnce(modelPath: string, threads: number, maxSeconds: number, silenceSeconds: number, prompt: string, language: string): Promise<string>;
  stopListening(): void;
  discardListening(): void;
  fileSha256(path: string): Promise<string>;
  requestContactsPermission(): Promise<{ granted: boolean }>;
  transcribeLast(modelPath: string, threads: number, prompt: string): Promise<string>;
  listEvents(startMs: number, endMs: number): Promise<string>;
  deviceModel(): string;
  requestLocationPermission(): Promise<{ granted: boolean }>;
  coarsePlace(): Promise<string>;
  nearestPlaces(lat: number, lon: number, count: number): Promise<string>;
  contactIndex(): Promise<string>;
  contactDetails(ids: string[]): Promise<string>;
  contactNames(limit: number): Promise<string[]>;
  openCalendarAt(millis: number): Promise<void>;
  dialNumber(number: string): Promise<void>;
  openWhatsApp(number: string): Promise<void>;
  requestCalendarPermission(): Promise<{ granted: boolean }>;
  addEvent(title: string, startMs: number, endMs: number): Promise<string>;
  deleteEvent(id: string): Promise<boolean>;
  setAlarm(hour: number, minute: number, label: string): Promise<AlarmOutcome>;
  setTimer(seconds: number, label: string): Promise<void>;
  cancel(handle: number): Promise<void>;
  unloadModel(handle: number): Promise<void>;
  /** Selector con chooser de Android (ACTION_GET_CONTENT): muestra todos los gestores de archivos instalados.
   *  Devuelve JSON de [{uri, name?, size?, mimeType?}] o null si se canceló. */
  pickFileChooser(type: string, multiple: boolean): Promise<string | null>;
}

export default requireNativeModule<PyroHornsLlamaModule>('PyroHornsLlama');
