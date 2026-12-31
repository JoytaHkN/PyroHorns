// Shim completo del módulo nativo para pruebas en node.
/** Una prueba que simula Debian pone sus funciones en `globalThis.__agentShim`; sin eso, todo devuelve null como siempre. */
type AgentShim = { listen?: (l: unknown) => any; running?: (id?: string) => any; start?: (id?: string, script?: string) => any; stop?: (id?: string) => any; linux?: () => any; installed?: (name?: string) => any; run?: (script?: string) => any; send?: (id?: string, line?: string) => any; ocStatus?: () => any; ocStart?: () => any; agyToken?: () => any };
const shim = (): AgentShim | undefined => (globalThis as { __agentShim?: AgentShim }).__agentShim;
export const LocalSendEvent = null;
export const TerminalView = null;
export const Tv = null;
export const VoiceAccessStatus = null;
export function a11yEnabled() { return null as any; }
export function addAgentListener(l?: unknown) { return shim()?.listen ? shim()!.listen!(l) : (null as any); }
export function addDownloadListener() { return null as any; }
export function addResumeListener() { return null as any; }
export function addVoiceLevelListener() { return null as any; }
export function agentRunning(id?: string) { return shim()?.running ? shim()!.running!(id) : (null as any); }
export function agentSend(id?: string, line?: string) { return shim()?.send ? shim()!.send!(id, line) : (null as any); }
export function agentSendRaw() { return null as any; }
export function agentStart(id?: string, script?: string) { return shim()?.start ? shim()!.start!(id, script) : (null as any); }
export function agentStop(id?: string) { return shim()?.stop ? shim()!.stop!(id) : (null as any); }
export function agyHasToken() { return shim()?.agyToken ? shim()!.agyToken!() : (null as any); }
export function agyLogout() { return null as any; }
export function agyPrepare() { return null as any; }
export function apkAudit() { return null as any; }
export function appendDiag() { return null as any; }
export function appendDiagText() { return null as any; }
export function appsAudit() { return null as any; }
export function audioChunk() { return null as any; }
export function audioClose() { return null as any; }
export function audioOpen() { return null as any; }
export function bankAllowed() { return null as any; }
export function bankImap() { return null as any; }
export function bankSettings() { return null as any; }
export function bankTake() { return null as any; }
export function cancelAutomation() { return null as any; }
export function cancelDownload() { return null as any; }
export function cancelNotice() { return null as any; }
export function cancelResume() { return null as any; }
export function castControl() { return null as any; }
export function castDiscover() { return null as any; }
export function castMirror() { return null as any; }
export function castPlay() { return null as any; }
export function castRemux() { return null as any; }
export function castSink() { return null as any; }
export function castStatus() { return null as any; }
export function castStop() { return null as any; }
export function clearDiagTexts() { return null as any; }
export function clearDiagnostics() { return null as any; }
export function cliInstalled(name?: string) { return shim()?.installed ? shim()!.installed!(name) : (null as any); }
export function closeAssistant() { return null as any; }
export function coarsePlace() { return null as any; }
export function contactIndex() { return null as any; }
export function contactNames() { return null as any; }
export function deviceModel() { return null as any; }
export function dictationDir() { return null as any; }
export function dictationExtract() { return null as any; }
export function discardListening() { return null as any; }
export function downloadFile() { return null as any; }
export function embedFree() { return null as any; }
export function embedTexts() { return null as any; }
export function fileSha256() { return null as any; }
export function fileSize() { return null as any; }
export function filterObscuredTouches() { return null as any; }
export function findLauncherApp() { return null as any; }
export function fullDiagnostics() { return null as any; }
export function hasAllFilesAccess() { return null as any; }
export function healthExport() { return null as any; }
export function ignoringBatteryOptimizations() { return null as any; }
export function imageCancel() { return null as any; }
export function imageGenAvailable() { return null as any; }
export function imageGenerate() { return null as any; }
export function imageProgress() { return null as any; }
export function installVoiceAccess() { return null as any; }
export function isAssistant() { return null as any; }
export function isCharging() { return null as any; }
export function keepScreenOn() { return null as any; }
export function launchApp() { return null as any; }
export function linuxInstall() { return null as any; }
export function linuxRun(script?: string) { return shim()?.run ? shim()!.run!(script) : (null as any); }
export function linuxState() { return shim()?.linux ? shim()!.linux!() : (null as any); }
export function listenOnce() { return null as any; }
export function localSendAnnounce() { return null as any; }
export function localSendAnswer() { return null as any; }
export function localSendCancel() { return null as any; }
export function localSendScan() { return null as any; }
export function localSendSend() { return null as any; }
export function localSendStart() { return null as any; }
export function localSendStop() { return null as any; }
export function nearestPlaces() { return null as any; }
export function photoGps() { return null as any; }
export function requestMediaLocationPermission() { return null as any; }
export function notesRoleState() { return null as any; }
export function ocrClose() { return null as any; }
export function ocrImage() { return null as any; }
export function ocrPage() { return null as any; }
export function onLocalSend() { return null as any; }
export function openAccessibilitySettings() { return null as any; }
export function openAssistantSettings() { return null as any; }
export function openBackgroundSettings() { return null as any; }
export function openCodeConfig() { return null as any; }
export function openCodeStart() { return shim()?.ocStart ? shim()!.ocStart!() : (null as any); }
export function openCodeStatus() { return shim()?.ocStatus ? shim()!.ocStatus!() : (null as any); }
export function openCodeStop() { return null as any; }
export function openDefaultAppsSettings() { return null as any; }
export function pdfPageTexts() { return null as any; }
export function readCpuInfo() { return null as any; }
export function readDeviceStatus() { return null as any; }
export function readDiagnostics() { return null as any; }
export function readDocument() { return null as any; }
export function readMemoryInfo() { return null as any; }
export function requestAllFilesAccess() { return null as any; }
export function requestContactsPermission() { return null as any; }
export function requestIgnoreBatteryOptimizations() { return null as any; }
export function requestLocationPermission() { return null as any; }
export function requestMicrophonePermission() { return null as any; }
export function requestNotesRole() { return null as any; }
export function saveImageToGallery() { return null as any; }
export function scanCompose() { return null as any; }
export function scanDetect() { return null as any; }
export function scanPdf() { return null as any; }
export function scanProcess() { return null as any; }
export function scanSeal() { return null as any; }
export function scanStamps() { return null as any; }
export function scheduleAutomation() { return null as any; }
export function scheduleNotice() { return null as any; }
export function scheduleResume() { return null as any; }
export function screenFrames() { return null as any; }
export function screenText() { return null as any; }
export function setFinanceWidget() { return null as any; }
export function setLightBars() { return null as any; }
export function setNotesWidget() { return null as any; }
export function setOrbColors() { return null as any; }
export function shareFile() { return null as any; }
export function saveMediaToGallery() { return null as any; }
export function openMedia() { return null as any; }
export function shareMedia() { return null as any; }
export function webCookies() { return null as any; }
export function forgetWebCookies() { return null as any; }
export function shareImage() { return null as any; }
export function showDone() { return null as any; }
export function startWork() { return null as any; }
export function stopListening() { return null as any; }
export function stopWork() { return null as any; }
export function takeAutomation() { return null as any; }
export function takeIncoming() { return null as any; }
export function takeRoute() { return null as any; }
export function terminalAlt() { return null as any; }
export function terminalClose() { return null as any; }
export function terminalCtrl() { return null as any; }
export function terminalFloat() { return null as any; }
export function terminalLinks() { return null as any; }
export function terminalPaste() { return null as any; }
export function terminalQueue() { return null as any; }
export function terminalUnfloat() { return null as any; }
export function terminalWrite() { return null as any; }
export function transcribeLast() { return null as any; }
export function uiBack() { return null as any; }
export function uiTap() { return null as any; }
export function uiType() { return null as any; }
export function unzipFiles() { return null as any; }
export function voiceAccessOffered() { return null as any; }
export function voiceAccessStatus() { return null as any; }
export function voiceDelete() { return null as any; }
export function voiceExtract() { return null as any; }
export function voicePrune() { return null as any; }
export function voiceSpeak() { return null as any; }
export function voiceStop() { return null as any; }
export function voiceWarm() { return null as any; }
export function voicesDir() { return null as any; }
export function watchFrames() { return null as any; }
export function writeTextFile() { return null as any; }
// Motor de modelos (`lib/native.ts`): las pruebas que cargan el Taller entero no lo usan.
export function cancel() { return null as any; }
export function complete() { return null as any; }
export function describeImage() { return null as any; }
export function generate() { return null as any; }
export function isLlamaNativeAvailable() { return false; }
export function loadModel() { return null as any; }
export function unloadModel() { return null as any; }
export function warm() { return null as any; }
