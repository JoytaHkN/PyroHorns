import { withDay } from '@/lib/estudio-progreso';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { DualService, Slot } from '@/lib/cuentas-dobles';
import { modelForMode, type ModeId } from '@/data/agents';
import type { CriterioReparto } from '@/lib/smo/reparto';
import type { ToolPermission } from '@/lib/tools';
import type { WorkshopOptions } from '@/lib/workshop';
import type { Skill } from '@/lib/skills';
import { AGENT_MODELS, CLOUD_MODELS, LOCAL_MODELS } from '@/data/models';
import { DEFAULT_MODEL_ACCESS, type ModelAccess } from '@/lib/model-files';
import { isImageModel } from '@/lib/vision';
import { AUTO_CLOSE_DEFAULT, type AutoCloseMinutes } from '@/lib/inactividad';
import type { SearchEngine } from '@/lib/search/engines';
import { DEFAULT_PREFS, type ProfilePrefs } from '@/lib/profile-prefs';
import type { ProfileScope } from '@/data/profile';
import type { PcDistro, PcNetwork } from '@/data/my-pc';
import { persistStorage } from './storage';
import { useSmoConfig } from './smo-config';
import { smoDesdeSelector, type SelectionMode } from '@/lib/auto-model-selector';

function aplicarSelector(sel: { mode: SelectionMode; providers: string[] }): void {
  const aplicar = () => {
    const smo = useSmoConfig.getState();
    smo.update(smoDesdeSelector(sel, smo.disabledProviders));
  };
  // Si el orquestador aún no cargó lo suyo, al cargar lo pisaría: se espera a que termine.
  const p = useSmoConfig.persist;
  if (!p || p.hasHydrated()) aplicar();
  else {
    const fin = p.onFinishHydration(() => {
      fin();
      aplicar();
    });
  }
}

export type SchemePref = 'dark' | 'light';

export interface Methodology {
  /** Mapa del proyecto siempre activo (Graphify). */
  map: boolean;
  /** Understand Anything disponible. */
  understand: boolean;
  /** Dirección de un proxy compatible con Anthropic para Claude Code (vacía = no se usa); la clave va en el llavero. */
  proxyUrl: string;
  /** Proxy gratuito compatible con OpenAI para OpenCode (2026-12-21): dirección y nombre del modelo; la clave va en el llavero. Vacío = no se usa. */
  opencodeUrl?: string;
  opencodeModel?: string;
}

interface SettingsState {
  scheme: SchemePref;
  /** P116: el tema cambia solo con el anochecer y el amanecer; tocar el interruptor de tema lo apaga. */
  schemeAuto: boolean;
  setSchemeAuto: (v: boolean) => void;
  /** Color de la marca (ver `THEMES`). */
  themeId: string;
  /** Carpeta de .gguf elegida por el usuario (ruta del teléfono). Solo se escribe; ninguna lógica la lee todavía. Se conserva para uso futuro. */
  modelsFolder: string | null;
  setModelsFolder: (path: string | null) => void;
  setThemeId: (id: string) => void;
  mode: ModeId;
  /** Interruptor Profundo: razonamiento (si el modelo lo admite) y más contexto. */
  deep: boolean;
  /** Modelo elegido a mano en "Avanzado"; null = el que corresponde al modo (D1). */
  modelOverride: string | null;
  /** Modelo elegido para cada modo o especialidad (P036 C, aprobado en P038). Sin elegir: el mejor del área para el equipo. */
  modeloPorModo: Partial<Record<ModeId, string>>;
  setModeloPorModo: (mode: ModeId, id: string | null) => void;
  /** P071: cómo se reparten los modelos de OpenCode por actividad, y lo que el usuario fijó a mano por actividad (criterio «manual»). */
  repartoCriterio: CriterioReparto;
  repartoManual: Partial<Record<string, string>>;
  /** P105: tope de tokens del historial que el Taller envía en cada turno (0 = sin tope). */
  tallerMaxTokens: number;
  setTallerMaxTokens: (n: number) => void;
  setRepartoCriterio: (c: CriterioReparto) => void;
  setRepartoManual: (actividad: string, id: string | null) => void;
  /** P071 (parte 2): funciones donde el usuario mandó usar Claude en vez del modelo de pago de Go. */
  funcionClaude: Partial<Record<string, boolean>>;
  setFuncionClaude: (funcion: string, usar: boolean) => void;
  /** R11: cómo selecciona el selector automático y qué proveedores integra, elegidos en ventana con opciones. */
  autoSelector: { mode: 'auto' | 'manual' | 'hybrid'; providers: string[] };
  /** Botón flotante «Salto de agente» sobre el chat (Taller y chat general). Apagado: el salto está en las opciones del agente y en el panel. */
  jumpFloating: boolean;
  setJumpFloating: (v: boolean) => void;
  setAutoSelector: (v: { mode: 'auto' | 'manual' | 'hybrid'; providers: string[] }) => void;
  /** Spec 002: qué cuenta usa cada agente en el Taller y el chat general (si falta, la de la app). */
  cuentaAgente: Partial<Record<DualService, Slot>>;
  setCuentaAgente: (service: DualService, slot: Slot) => void;
  /** La cuenta que usa la terminal interactiva para cada servicio (por defecto, la Cuenta 2; ver `cuentaTerminalDe`). */
  cuentaTerminal: Partial<Record<DualService, Slot>>;
  setCuentaTerminal: (service: DualService, slot: Slot) => void;
  /** Cómo lee la app los GGUF (S3): carpeta de la app (sin permisos) o todo el almacenamiento. */
  modelAccess: ModelAccess;
  /** Responder en voz alta cuando la pregunta llegó por voz. */
  voiceReply: boolean;
  /** Bitácora de proceso («🧠 Proceso») en las respuestas; se guarda con el mensaje. */
  processLog: boolean;
  setProcessLog: (on: boolean) => void;
  /** «Mi perfil» → Preferencias: cómo responde el asistente. */
  prefs: ProfilePrefs;
  setPrefs: (p: Partial<ProfilePrefs>) => void;
  /** «Mi perfil» → Privacidad: qué apartados del perfil puede usar el asistente (apagado = no llegan al modelo). */
  profileUse: Record<ProfileScope, boolean>;
  setProfileUse: (scope: ProfileScope, on: boolean) => void;
  setVoiceReply: (v: boolean) => void;
  /** Voz que lee las respuestas (P44, P47): null = la incluida; «app:…» otra de PyroHorns; «sistema» o su nombre, del teléfono. */
  speechVoice: string | null;
  speechRate: number;
  speechPitch: number;
  setSpeech: (s: Partial<Pick<SettingsState, 'speechVoice' | 'speechRate' | 'speechPitch'>>) => void;
  /** P53: con qué busca el globo, y el modelo de Gemini. */
  searchEngine: SearchEngine;
  setSearchEngine: (e: SearchEngine) => void;
  /** P48: modelo de dictado de sherpa-onnx elegido (canary, parakeet, moonshine); null = whisper (base o grande). */
  dictation: string | null;
  setDictation: (id: string | null) => void;
  /** Dictar con el modelo de voz grande, si está instalado (P39-1). */
  voiceLarge: boolean;
  /** Carpetas que el usuario eligió en el selector del sistema (P29-F1): la app solo ve estas. */
  /** Apps predeterminadas (P28-F5): quién recibe lo que se comparte y crea notas. «sistema» = la del teléfono. */
  /** Quién abre los archivos (decisión 2026-12-02): «gestor» = Gestor de archivos + del teléfono; «pyrohorns» = el explorador de la app. */
  /** Modelo para imágenes (2026-12-03): null = automático (el primero listo). El chat sigue con su modelo. */
  visionModelId: string | null;
  setVisionModelId: (id: string | null) => void;
  /** Con qué se dibuja (perfil de `IMAGE_PROFILES`); null = el mejor instalado. */
  imageProfileId: string | null;
  setImageProfileId: (id: string | null) => void;
  /** Imágenes en 4 pasos en vez de 6: más rápidas, algo menos de calidad. */
  imageFast: boolean;
  /** Por asignatura: archivos subidos que la app no puede leer (se recuerdan para no olvidarlos). */
  unreadMaterial: Record<string, string[]>;
  addUnreadMaterial: (subject: string, names: string[]) => void;
  setImageFast: (on: boolean) => void;
  filesApp: 'gestor' | 'pyrohorns';
  setFilesApp: (app: 'gestor' | 'pyrohorns') => void;
  /** Agenda propia (F28-2): el asistente crea y lee eventos en PyroHorns o en el calendario del teléfono. */
  agendaApp: 'pyrohorns' | 'sistema';
  setAgendaApp: (app: 'pyrohorns' | 'sistema') => void;
  /** Solo se escribe desde defaults.tsx; ninguna lógica del motor la lee todavía. Se conserva para uso futuro. */
  notesApp: 'pyrohorns' | 'sistema';
  setNotesApp: (app: 'pyrohorns' | 'sistema') => void;
  fileRoots: { uri: string; name: string }[];
  addFileRoot: (root: { uri: string; name: string }) => void;
  removeFileRoot: (uri: string) => void;
  setVoiceLarge: (v: boolean) => void;
  /** Asistente: hace las acciones solo, espera un toque, o está apagado. */
  assistant: 'auto' | 'tap' | 'off';
  setAssistant: (a: 'auto' | 'tap' | 'off') => void;
  setScheme: (s: SchemePref) => void;
  toggleScheme: () => void;
  /** Cambiar de modo vuelve al modelo automático. */
  setMode: (m: ModeId) => void;
  setDeep: (v: boolean) => void;
  toggleDeep: () => void;
  setModelOverride: (id: string | null) => void;
  setModelAccess: (a: ModelAccess) => void;
  /** Diagnóstico: guardar también lo dictado, los mensajes y las respuestas (S9, elegido el 2026-11-29). */
  diagTexts: boolean;
  setDiagTexts: (v: boolean) => void;
  /** Ya se pidió el permiso de contactos al abrir la app. */
  contactsAsked: boolean;
  /** Último estado del acceso «PyroHorns Voz» sobre el que ya se preguntó al abrir (para no insistir). */
  voiceAccessAsked: string;
  setVoiceAccessAsked: (status: string) => void;
  setContactsAsked: () => void;
  /** Compilación en la que se vio la intro (P83): sale la primera vez y tras cada actualización. */
  introBuild: string | null;
  setIntroBuild: (b: string) => void;
  /** Instrucciones de modo cambiadas por el usuario (sin entrada: la original). */
  modePrompts: Partial<Record<ModeId, string>>;
  setModePrompt: (mode: ModeId, text: string | null) => void;
  /** Bibliotecas donde buscar al preguntar (`null` = todas). */
  ragLibraries: string[] | null;
  /** Lo que ya está en la mochila de emergencia. */
  survivalKit: string[];
  /** La cuenta que muestra el calendario; null, todas. */
  calendarAccount: string | null;
  /** Salud: la carpeta donde Gadgetbridge deja su export. */
  healthFolder: string | null;
  setHealthFolder: (uri: string) => void;
  setCalendarAccount: (account: string | null) => void;
  toggleSurvivalKit: (item: string) => void;
  setRagLibraries: (libraries: string[] | null) => void;
  /** Bimestre en que va el usuario en su carrera (Ciberseguridad). */
  ciberBimestre: number;
  setCiberBimestre: (n: number) => void;
  /** Temas que ya entendió, por asignatura (Estudio de Ciberseguridad). */
  ciberStudied: Record<string, string[]>;
  toggleCiberTopic: (subject: string, topic: string) => void;
  /** Días en que estudió (para la racha). */
  ciberDays: string[];
  markCiberDay: () => void;
  /** Puntos de las sesiones de estudio. */
  ciberXp: number;
  addCiberXp: (n: number) => void;
  skills: Skill[];
  saveSkill: (skill: Skill) => void;
  removeSkill: (id: string) => void;
  /** Descargas grandes cuando la red cobra por uso. */
  /** Conversaciones guardadas fuera de la lista (no se borran). */
  archived: string[];
  toggleArchived: (id: string) => void;
  /** P108: minutos en segundo plano sin nada en marcha antes de cerrar la app (0 = nunca). Se copia al lado nativo. */
  autoCloseMinutes: AutoCloseMinutes;
  setAutoCloseMinutes: (minutes: AutoCloseMinutes) => void;
  /** Se archivan solas (igual que tocar «Archivar») si pasan más de `autoArchiveDays` sin mensajes nuevos. */
  autoArchive: boolean;
  autoArchiveDays: number;
  setAutoArchive: (on: boolean) => void;
  setAutoArchiveDays: (days: number) => void;
  /** Si hay más de `maxActiveChats` sin archivar, se archivan solas las más antiguas hasta volver al límite. */
  limitActiveChats: boolean;
  maxActiveChats: number;
  setLimitActiveChats: (on: boolean) => void;
  setMaxActiveChats: (n: number) => void;
  /** Tamaño de letra de la interfaz y del código, por separado (1 = normal). */
  uiFontScale: number;
  codeFontScale: number;
  setUiFontScale: (scale: number) => void;
  setCodeFontScale: (scale: number) => void;
  /** Memoria de la conversación: ligera (4.096, por defecto) o amplia (la del modelo). */
  shortContext: boolean;
  setShortContext: (short: boolean) => void;
  /** La habilidad elegida en cada conversación ('' = la que aún no existe). */
  chatSkills: Record<string, string>;
  setChatSkill: (conversation: string, skill: string | null) => void;
  /** La elegida antes de enviar el primer mensaje pasa a la conversación recién creada. */
  claimChatSkill: (conversation: string, from?: string) => void;
  /** Herramientas del agente (etapa 2); apagadas por defecto para no frenar el chat. */
  tools: ToolPermission;
  setTools: (t: ToolPermission) => void;
  /** Buscar en «Mis documentos» al preguntar. */
  useDocs: boolean;
  /** P096: que la voz del teléfono lea los videos didácticos (lecciones, repasos) mientras se ven. Apagada por defecto. */
  videoVoz: boolean;
  setVideoVoz: (on: boolean) => void;
  setUseDocs: (v: boolean) => void;
  /** «Taller»: acceso, modelo y pensamiento con que se abre Claude Code. */
  workshop: WorkshopOptions;
  /**
   * Las opciones de cada proyecto del Taller (agente, modelo, acceso…), separadas: un proyecto puede trabajar con Claude Code y otro con
   * OpenCode al mismo tiempo sin pisarse. `workshop` es solo lo que heredan los proyectos que aún no tienen las suyas.
   */
  workshopBy: Record<string, WorkshopOptions>;
  /** Con `path` cambia solo las de ese proyecto (partiendo de las que ya tiene); sin él, las predeterminadas de los proyectos nuevos. */
  setWorkshop: (o: Partial<WorkshopOptions>, path?: string) => void;
  /** Deja fijadas las opciones de un proyecto tal como están ahora, para que no sigan las predeterminadas. */
  pinWorkshop: (path: string) => void;
  /** Carpetas del teléfono añadidas al «Taller» (rutas de /sdcard). */
  workshopFolders: string[];
  setWorkshopFolder: (path: string, listed: boolean) => void;
  /** Metodología común del Taller (mapa del proyecto, Understand Anything, proxy); todo apagado por defecto. */
  methodology: Methodology;
  setMethodology: (o: Partial<Methodology>) => void;
  /** Proyectos del Taller a los que ya se les aplicó la metodología. */
  methodProjects: string[];
  setMethodProject: (path: string, applied: boolean) => void;
  /** Proyectos abiertos, el último primero. */
  workshopRecent: string[];
  openedProject: (path: string) => void;
  /** Conversación de Claude Code de cada proyecto del «Taller», para retomarla. */
  agentSessions: Record<string, string>;
  setAgentSession: (path: string, id: string | null) => void;
  /** S13: aceptó el uso responsable de Red Cyber. */
  redAccepted: boolean;
  acceptRed: () => void;
  /** Iconos de los modelos (P92): logos oficiales o iniciales propias en el color de la marca. */
  modelIcons: 'logos' | 'initials';
  setModelIcons: (v: 'logos' | 'initials') => void;
  /** P70: ya se avisó de los ajustes de segundo plano de Huawei. */
  backgroundAsked: boolean;
  setBackgroundAsked: () => void;
  /** «Mi PC»: red preferida (Tailscale desde cualquier red o wifi local) y último usuario@dirección guardado. */
  myPcNetwork: PcNetwork;
  myPcTargets: Record<PcNetwork, string>;
  setMyPcNetwork: (network: PcNetwork) => void;
  setMyPcTarget: (network: PcNetwork, target: string) => void;
  /** «Mi PC»: la distribución Linux del computador (CachyOS por defecto); cambia los comandos de instalación. */
  myPcDistro: PcDistro;
  setMyPcDistro: (distro: PcDistro) => void;
  /** «Mi PC», P064: la dirección del PC para RustDesk si no es la del paso 3 (vacío = la de Tailscale del paso 3). */
  myPcRemoteHost: string;
  setMyPcRemoteHost: (host: string) => void;
}

/** Solo ajustes de interfaz (nada sensible): se guardan sin cifrar, también en el visor web. */
export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      scheme: 'dark',
      schemeAuto: false,
      themeId: 'plasma',
      modelsFolder: null,
      setModelsFolder: (modelsFolder) => set({ modelsFolder }),
      setThemeId: (themeId) => set({ themeId }),
      mode: 'general',
      modePrompts: {},
      setModePrompt: (mode, text) =>
        set((s) => {
          const modePrompts = { ...s.modePrompts };
          if (text === null) delete modePrompts[mode];
          else modePrompts[mode] = text;
          return { modePrompts };
        }),
      ciberBimestre: 5,
      setCiberBimestre: (n) => set({ ciberBimestre: Math.max(1, Math.min(20, Math.round(n))) }),
      ciberStudied: {},
      toggleCiberTopic: (subject, topic) =>
        set((s) => {
          const list = s.ciberStudied[subject] ?? [];
          return { ciberStudied: { ...s.ciberStudied, [subject]: list.includes(topic) ? list.filter((t) => t !== topic) : [...list, topic] } };
        }),
      ciberDays: [],
      markCiberDay: () => set((s) => ({ ciberDays: withDay(s.ciberDays, Date.now()) })),
      ciberXp: 0,
      addCiberXp: (n) => set((s) => ({ ciberXp: s.ciberXp + Math.max(0, Math.round(n)) })),
      ragLibraries: null,
      survivalKit: [],
      calendarAccount: null,
      setCalendarAccount: (calendarAccount) => set({ calendarAccount }),
      healthFolder: null,
      setHealthFolder: (healthFolder) => set({ healthFolder }),
      toggleSurvivalKit: (item) => set((st) => ({ survivalKit: st.survivalKit.includes(item) ? st.survivalKit.filter((x) => x !== item) : [...st.survivalKit, item] })),
      setRagLibraries: (ragLibraries) => set({ ragLibraries }),
      skills: [],
      saveSkill: (skill) => set((s) => ({ skills: s.skills.some((x) => x.id === skill.id) ? s.skills.map((x) => (x.id === skill.id ? skill : x)) : [...s.skills, skill] })),
      removeSkill: (id) => set((s) => ({ skills: s.skills.filter((x) => x.id !== id) })),
      shortContext: true,
      setShortContext: (shortContext) => set({ shortContext }),
      archived: [],
      toggleArchived: (id) => set((s) => ({ archived: s.archived.includes(id) ? s.archived.filter((x) => x !== id) : [...s.archived, id] })),
      autoCloseMinutes: AUTO_CLOSE_DEFAULT,
      setAutoCloseMinutes: (autoCloseMinutes) => set({ autoCloseMinutes }),
      autoArchive: false,
      autoArchiveDays: 30,
      setAutoArchive: (autoArchive) => set({ autoArchive }),
      setAutoArchiveDays: (autoArchiveDays) => set({ autoArchiveDays }),
      limitActiveChats: false,
      maxActiveChats: 50,
      setLimitActiveChats: (limitActiveChats) => set({ limitActiveChats }),
      setMaxActiveChats: (maxActiveChats) => set({ maxActiveChats }),
      uiFontScale: 1,
      codeFontScale: 1,
      setUiFontScale: (uiFontScale) => set({ uiFontScale }),
      setCodeFontScale: (codeFontScale) => set({ codeFontScale }),
      chatSkills: {},
      setChatSkill: (conversation, skill) =>
        set((s) => {
          const chatSkills = { ...s.chatSkills };
          if (skill) chatSkills[conversation] = skill;
          else delete chatSkills[conversation];
          return { chatSkills };
        }),
      claimChatSkill: (conversation, from = '') =>
        set((s) => {
          const skill = s.chatSkills[from];
          if (!skill) return s;
          const chatSkills = { ...s.chatSkills, [conversation]: skill };
          if (from === '') delete chatSkills[''];
          return { chatSkills };
        }),
      tools: 'off',
      setTools: (tools) => set({ tools }),
      useDocs: false,
      setUseDocs: (useDocs) => set({ useDocs }),
      videoVoz: false,
      setVideoVoz: (videoVoz) => set({ videoVoz }),
      agentSessions: {},
      setAgentSession: (path, id) =>
        set((s) => {
          if ((s.agentSessions[path] ?? null) === id) return s;
          const agentSessions = { ...s.agentSessions };
          if (id) agentSessions[path] = id;
          else delete agentSessions[path];
          return { agentSessions };
        }),
      workshop: { access: 'edits' },
      workshopBy: {},
      setWorkshop: (o, path) =>
        set((s) => (path ? { workshopBy: { ...s.workshopBy, [path]: { ...workshopOf(s, path), ...o } } } : { workshop: { ...s.workshop, ...o } })),
      pinWorkshop: (path) => set((s) => (s.workshopBy[path] ? s : { workshopBy: { ...s.workshopBy, [path]: { ...s.workshop } } })),
      methodology: { map: false, understand: false, proxyUrl: '' },
      setMethodology: (o) => set((s) => ({ methodology: { ...s.methodology, ...o } })),
      methodProjects: [],
      setMethodProject: (path, applied) => set((s) => ({ methodProjects: [...s.methodProjects.filter((p) => p !== path), ...(applied ? [path] : [])] })),
      workshopRecent: [],
      openedProject: (path) => set((s) => ({ workshopRecent: [path, ...s.workshopRecent.filter((p) => p !== path)].slice(0, 30) })),
      workshopFolders: [],
      setWorkshopFolder: (path, listed) => set((s) => ({ workshopFolders: [...s.workshopFolders.filter((p) => p !== path), ...(listed ? [path] : [])] })),
      redAccepted: false,
      acceptRed: () => set({ redAccepted: true }),
      deep: false,
      modelOverride: null,
      modeloPorModo: {},
      repartoCriterio: 'equilibrado',
      repartoManual: {},
      tallerMaxTokens: 32_000,
      setTallerMaxTokens: (tallerMaxTokens) => set({ tallerMaxTokens: Math.max(0, Math.round(tallerMaxTokens)) }),
      funcionClaude: {},
      autoSelector: { mode: 'auto', providers: ['openrouter', 'opencode', 'ollama', 'nvidia', 'google'] },
      // Pedido del usuario (2026-12-30): el botón fijo molestaba sobre el chat; por defecto no flota.
      jumpFloating: false,
      setJumpFloating: (jumpFloating) => set({ jumpFloating }),
      setAutoSelector: (autoSelector) => {
        set({ autoSelector });
        aplicarSelector(autoSelector);
      },
      cuentaAgente: {},
      setCuentaAgente: (service, slot) => set((st) => ({ cuentaAgente: { ...st.cuentaAgente, [service]: slot } })),
      cuentaTerminal: {},
      setCuentaTerminal: (service, slot) => set((st) => ({ cuentaTerminal: { ...st.cuentaTerminal, [service]: slot } })),
      modelAccess: DEFAULT_MODEL_ACCESS,
      assistant: 'auto',
      voiceReply: true,
      processLog: true,
      setProcessLog: (processLog) => set({ processLog }),
      prefs: DEFAULT_PREFS,
      setPrefs: (p) => set((s) => ({ prefs: { ...s.prefs, ...p } })),
      profileUse: { identidad: true, contexto: true },
      setProfileUse: (scope, on) => set((s) => ({ profileUse: { ...s.profileUse, [scope]: on } })),
      diagTexts: false,
              visionModelId: null,
      setVisionModelId: (visionModelId) => set({ visionModelId }),
      imageProfileId: null,
      setImageProfileId: (imageProfileId) => set({ imageProfileId }),
      imageFast: false,
      unreadMaterial: {},
      addUnreadMaterial: (subject, names) =>
        set((s) => ({ unreadMaterial: { ...s.unreadMaterial, [subject]: [...new Set([...(s.unreadMaterial[subject] ?? []), ...names])] } })),
      setImageFast: (imageFast) => set({ imageFast }),
      filesApp: 'gestor',
      setFilesApp: (filesApp) => set({ filesApp }),
      agendaApp: 'sistema',
      setAgendaApp: (agendaApp) => set({ agendaApp }),
      notesApp: 'sistema',
      setNotesApp: (notesApp) => set({ notesApp }),
      fileRoots: [],
      addFileRoot: (root) => set((s) => ({ fileRoots: s.fileRoots.some((r) => r.uri === root.uri) ? s.fileRoots : [...s.fileRoots, root] })),
      removeFileRoot: (uri) => set((s) => ({ fileRoots: s.fileRoots.filter((r) => r.uri !== uri) })),
      voiceLarge: false,
      dictation: 'canary',
      searchEngine: 'auto',
      setSearchEngine: (searchEngine) => set({ searchEngine }),
      setDictation: (dictation) => set({ dictation }),
      speechVoice: 'app:sharvard:1',
      speechRate: 1,
      speechPitch: 1,
      setSpeech: (speech) => set(speech),
      setVoiceLarge: (voiceLarge) => set({ voiceLarge }),
      voiceAccessAsked: '',
      setVoiceAccessAsked: (status) => set({ voiceAccessAsked: status }),
      contactsAsked: false,
      setContactsAsked: () => set({ contactsAsked: true }),
      introBuild: null,
      setIntroBuild: (introBuild) => set({ introBuild }),
      modelIcons: 'logos',
      setModelIcons: (modelIcons) => set({ modelIcons }),
      backgroundAsked: false,
      setBackgroundAsked: () => set({ backgroundAsked: true }),
      myPcNetwork: 'tailscale',
      myPcTargets: { tailscale: '', lan: '' },
      setMyPcNetwork: (myPcNetwork) => set({ myPcNetwork }),
      setMyPcTarget: (network, target) => set((s) => ({ myPcTargets: { ...(s.myPcTargets ?? { tailscale: '', lan: '' }), [network]: target } })),
      myPcDistro: 'cachyos',
      setMyPcDistro: (myPcDistro) => set({ myPcDistro }),
      myPcRemoteHost: '',
      setMyPcRemoteHost: (myPcRemoteHost) => set({ myPcRemoteHost }),
      setDiagTexts: (diagTexts) => set({ diagTexts }),
      setVoiceReply: (voiceReply) => set({ voiceReply }),
      setAssistant: (assistant) => set({ assistant }),
      setScheme: (scheme) => set({ scheme }),
      setSchemeAuto: (schemeAuto) => set({ schemeAuto }),
      // Elegir el tema a mano apaga el automático (se vuelve a encender en Tema y letra).
      toggleScheme: () => set((s) => ({ scheme: s.scheme === 'dark' ? 'light' : 'dark', schemeAuto: false })),
      setMode: (mode) => set({ mode, modelOverride: null }),
      setDeep: (deep) => set({ deep }),
      toggleDeep: () => set((s) => ({ deep: !s.deep })),
      setModelOverride: (modelOverride) => set({ modelOverride }),
      setModeloPorModo: (mode, id) =>
        set((s) => {
          const modeloPorModo = { ...s.modeloPorModo };
          if (id) modeloPorModo[mode] = id;
          else delete modeloPorModo[mode];
          return { modeloPorModo };
        }),
      setRepartoCriterio: (repartoCriterio) => set({ repartoCriterio }),
      setRepartoManual: (actividad, id) =>
        set((s) => {
          const repartoManual = { ...s.repartoManual };
          if (id) repartoManual[actividad] = id;
          else delete repartoManual[actividad];
          return { repartoManual };
        }),
      setFuncionClaude: (funcion, usar) =>
        set((s) => {
          const funcionClaude = { ...s.funcionClaude };
          if (usar) funcionClaude[funcion] = true;
          else delete funcionClaude[funcion];
          return { funcionClaude };
        }),
      setModelAccess: (modelAccess) => set({ modelAccess }),
    }),
    {
      name: 'pyrohorns-settings',
      storage: persistStorage,
      version: 1,
      // El selector manda en el orquestador (P014): lo guardado antes de este cambio también.
      onRehydrateStorage: () => (s) => {
        if (s) aplicarSelector(s.autoSelector);
      },
    },
  ),
);

/** Las opciones del Taller de un proyecto: las suyas si ya las tiene; si no, las predeterminadas. */
export function workshopOf(s: Pick<SettingsState, 'workshop' | 'workshopBy'>, path?: string | null): WorkshopOptions {
  return (path ? s.workshopBy?.[path] : undefined) ?? s.workshop;
}

export function activeModelId(s: Pick<SettingsState, 'mode' | 'modelOverride'> & { modeloPorModo?: Partial<Record<ModeId, string>> }): string {
  return s.modelOverride ? overrideOrMode(s, s.modelOverride) : modeModelId(s);
}

/** El modelo del modo: el elegido para esa especialidad, si sigue existiendo; si no, el mejor de su área para el equipo. */
export function modeModelId(s: Pick<SettingsState, 'mode'> & { modeloPorModo?: Partial<Record<ModeId, string>> }): string {
  const elegido = s.modeloPorModo?.[s.mode];
  const existe = elegido && (LOCAL_MODELS.some((m) => m.id === elegido) || CLOUD_MODELS.some((m) => m.id === elegido) || AGENT_MODELS.some((m) => m.id === elegido));
  return existe ? elegido : modelForMode(s.mode).id;
}

function overrideOrMode(s: Pick<SettingsState, 'mode'> & { modeloPorModo?: Partial<Record<ModeId, string>> }, override: string): string {
  // Los modelos de imágenes no conversan (2026-12-03: Qwen3-VL mezclaba chino): si quedó uno fijado, el chat usa el del modo.
  const fixed = LOCAL_MODELS.find((m) => m.id === override);
  return fixed && isImageModel(fixed) ? modeModelId(s) : override;
}
