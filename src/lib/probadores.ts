/**
 * P065: «Probadores con IA». Agentes (Claude Code, OpenCode o Codex) usan el APK de un proyecto en teléfonos Android virtuales de GitHub
 * Actions, como usuarios nuevos, y anotan lo que falla con capturas. Usa la plantilla MIT `pierridotite/mobile-agent-testers` en un
 * repositorio aparte del usuario (`<dueño>/pyrohorns-probadores`, público: los runners son gratis). Nada suyo va dentro de PyroHorns.
 *
 * Los informes salen cifrados con la clave pública del repositorio; la privada vive solo en el Debian de la app
 * (`~/.mobile-agent-testers/`, donde la busca su `collect.sh`). Se descifran en `/workspace/probadores/<run>`, que la app puede leer.
 * El APK no se compila: `pyrohorns/bajar-apk.sh` baja el del último run correcto de Actions del repositorio de la app (sin publicarlo).
 *
 * Módulo puro (sin React Native): los guiones bash y la lectura de lo que devuelven.
 */

export const PLANTILLA = 'pierridotite/mobile-agent-testers';
export const REPO_NOMBRE = 'pyrohorns-probadores';
/** Carpeta de trabajo en el Debian de la app: el clon y el nombre del repositorio. */
export const BASE = '/root/.pyrohorns/probadores';
export const CLON = `${BASE}/repo`;
/** Donde se descifran los resultados: `/workspace` siempre está montado y la app ve sus capturas. */
export const SALIDA = '/workspace/probadores';
export const FLUJO = 'agent-testers.yml';
export const APK_SALIDA = 'app-descargado.apk';
export const BRIEF_PYROHORNS = 'briefs/pyrohorns.md';
export const BRIEF_GENERAL = 'AGENT_BRIEF.md';

const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

// ---------------------------------------------------------------------------
// Personas (las de Android de su personas.json; sin «ravi»: Android 10 no traduce ARM y el APK es arm64-v8a)
// ---------------------------------------------------------------------------

export interface Persona {
  id: string;
  emoji: string;
  nombre: string;
  detalle: string;
  /** «general» = las de la plantilla (cada una mira la app a su manera); «zona» = especialistas de una parte de PyroHorns. */
  grupo?: 'general' | 'zona' | 'implacable';
}

export const PERSONAS: readonly Persona[] = [
  { id: 'grace', emoji: '👵', nombre: 'Grace', detalle: 'Android 14, letra 200 %, alto contraste' },
  { id: 'anna', emoji: '🧓', nombre: 'Anna', detalle: 'Teléfono pequeño, Android 12, letra grande' },
  { id: 'lucia', emoji: '📱', nombre: 'Lucía', detalle: 'Tablet, Android 14, en español' },
  { id: 'malik', emoji: '⚡', nombre: 'Malik', detalle: 'Pixel 7, rápido, tema oscuro' },
  { id: 'kenji', emoji: '📶', nombre: 'Kenji', detalle: 'Red mala, una mano, Android 12' },
  { id: 'olga', emoji: '🔤', nombre: 'Olga', detalle: 'Busca textos cortados, tema oscuro' },
  { id: 'mehmet', emoji: '⌨️', nombre: 'Mehmet', detalle: 'Escribe datos raros, Android 15' },
  { id: 'felipe', emoji: '🎨', nombre: 'Felipe', detalle: 'Daltónico, teléfono barato' },
  { id: 'layla', emoji: '↔️', nombre: 'Layla', detalle: 'Árabe, de derecha a izquierda' },
];

// ---------------------------------------------------------------------------
// Especialistas por zona de la app (P080). Cada uno tiene su `goal` detallado en inglés (lo lee el agente) y se suma a
// `personas.json` del repositorio de probadores. Todos los datos que escriben son inventados.
// ---------------------------------------------------------------------------

interface Especialista extends Persona {
  profile: string;
  goal: string;
  locale: string;
  geo: [number, number];
  device: { name: string; profile: string; android_api: number; font_scale: number; theme: 'light' | 'dark'; increase_contrast?: boolean; color_filter?: string; network?: string };
}

/**
 * P083: comprobaciones propias de cada zona, sacadas de lo que los probadores de la tanda del 31/12 encontraron (y de lo que se les escapó).
 * Se añaden al final del `goal` de cada especialista; todo lo que escriben son datos inventados.
 */
const MEJORAS_ZONA: Record<string, string> = {
  'ph-sofia':
    'Also check: (1) attach a picture from the gallery, record a voice message with the microphone and press Send WITHOUT stopping the recording: the picture and the dictated text must go out together; (2) the Stop button cuts the answer at once; (3) the header (title and model selector) is not cut at the largest text size; (4) if a dialog appears while the keyboard is open, its buttons must stay reachable.',
  'ph-diego':
    'Also check: (1) "Nuevo proyecto" with the keyboard open: both buttons ("Cancelar" and "Crear") must be visible; (2) create a project with a 60-character name: it must be readable or end with an ellipsis, and the full name must be reachable; (3) the project chat must say which project it belongs to; (4) every icon button (for example the trash can) should be at least 48 dp; (5) in the "Probadores con IA" screen, if reports exist, try the buttons "Bloquean", "Todos" and "Descartar".',
  'ph-camila':
    'Also check: (1) the currency symbol is the same on every screen and in every list; (2) a typed amount with decimals appears exactly as typed, never rounded without saying so; (3) the tab strip (including "Patrimonio") is fully reachable at the largest text size, and a cut-off strip shows that it scrolls; (4) after a purchase on the credit card, the available limit goes down by the same amount; (5) an amount of 0, a negative one and a huge one are handled with a clear message.',
  'ph-tomas':
    'Also check: (1) the floating "+" button never covers the help text or the last item of a list; (2) strips of chips show that they scroll and no chip is cut in half; (3) a note with only emojis or only spaces is handled; (4) a reminder in the past says so; (5) deleting asks for confirmation or offers to undo.',
  'ph-valentina':
    'Also check: (1) the progress ring text (for example "0/48" and "lecciones") stays on one line and inside the ring at the largest text size; (2) diagram labels never overlap and every element can be tapped; (3) going back and forward keeps the lesson progress; (4) a simulator with extreme values (zero, a huge number) does not freeze.',
  'ph-andres':
    'Also check: (1) the example text of the link field is fully visible or ends with an ellipsis; (2) the error for an invalid address says what to do next, in plain Spanish; (3) the quality, format and destination options are reachable with the keyboard open and at the largest text size; (4) nothing starts downloading real content.',
  'ph-isabel':
    'Also check: (1) decline the microphone permission and read how the sound meter explains it; (2) rotate while recording: the chart and the values must survive; (3) send the app to the background: the sensors must stop, and resume or ask when coming back; (4) export the CSV with no samples: the message must be clear.',
  'ph-joaquin':
    'Also check: (1) folded steps stay folded after leaving and returning; (2) copying a command shows a quick notice, not a dialog that needs an "Aceptar"; (3) long commands scroll sideways inside their box and are never cut at the screen edge; (4) for each system in the wheel, the steps use that system\'s own commands (no apt on Windows, no winget on Linux); (5) the SSH key step says plainly that a password is no longer accepted.',
  'ph-renata':
    'Also check: (1) the subtitle of the theme switch describes the CURRENT state (light or dark), not always the dark one; (2) at every text size, no word is split in the middle ("Explor/ar", "Agrega/r") in the title of each tab, in the bottom bar and in the favourites; (3) every switch is announced with its name and state, not only "on" or "off"; (4) no key dialog is left without a way to close it.',
  'ph-mateo':
    'Also check: (1) try to use a model that is NOT downloaded: the app must say it is missing and how to get it, never that it "does not fit"; (2) when the app says a model does not fit, the numbers must be consistent: the message must explain the safety margin if the free memory is above the size needed; (3) the introduction must not mark a missing model as checked; (4) the buttons of the memory dialog are reachable with the keyboard open.',
  'ph-lorena':
    'Also check: (1) on this tablet, the system taskbar must not hide any bottom button (for example "Nuevo", "Crear", "Enviar"): scroll and check the last element of every screen; (2) pasting 2,000 words does not freeze the screen; (3) the empty states of Documentos and Materia say what to do; (4) cancelling the file picker leaves the screen as it was.',
  'ph-pablo':
    'Also check: (1) type a long text in Chat, rotate twice and go to the background: the text must still be there; (2) double-tap "Enviar" and "Crear": nothing must be sent or created twice; (3) turn the network off in the middle of a download list or a search: there must be a message and a way to retry; (4) change the system font size while a dialog is open; (5) after every crash, note the exact screen and the last three actions.',
  'ph-nemesis':
    'Also check: (1) the bottom "Menú" button from five different screens: it must do what its name says and look the same everywhere; (2) every strip that scrolls sideways hides options: list each one; (3) every screen with a text box: open the keyboard and confirm the box and its send button stay visible (the keyboard must never cover what you type); (4) every screen that names a permission: use the feature and confirm the system asks at that moment; (5) in every list, the last item is reachable and not hidden by a bar; (6) count how many lines of coverage.md you closed and say it in the first line of report.md.',
  'ph-hugo':
    'Also check: (1) the search box has a button to clear it; (2) the "A la terminal" command of any tool is shown before running and never contains ; | $ or backticks; (3) with no internet, the Arsenal OSINT list says so clearly and keeps what it had; (4) the text "solo en un laboratorio propio" appears wherever a tool could be misused.',
};

const ZONA = (e: Omit<Especialista, 'grupo'>): Especialista => ({ ...e, goal: MEJORAS_ZONA[e.id] ? `${e.goal} ${MEJORAS_ZONA[e.id]}` : e.goal, grupo: 'zona' });

export const ESPECIALISTAS: readonly Especialista[] = [
  ZONA({
    id: 'ph-sofia', emoji: '💬', nombre: 'Sofía', detalle: 'Chat: mensajes, historial, búsqueda y menús',
    profile: 'Lawyer, 36, lives in the Chat tab, writes long messages and expects nothing to be lost.',
    goal: 'Stay in the Chat tab. Write one short and one very long message (paste 3,000 characters), long-press a message and try every action in its menu, open the history, search it, rename and delete a conversation (confirm the dialog, then cancel one), open the model chooser, the mode chooser and the attach (+) menu, try the microphone button and decline its permission. Check: text cut at the edges, the send button state with an empty box, the keyboard covering the box, and what the app says when no model is loaded.',
    locale: 'es-CO', geo: [4.711, -74.0721],
    device: { name: 'Pixel 7, Android 14', profile: 'pixel_7', android_api: 34, font_scale: 1.15, theme: 'light' },
  }),
  ZONA({
    id: 'ph-diego', emoji: '🛠️', nombre: 'Diego', detalle: 'Taller: proyectos, menú ⋮ y chat del agente',
    profile: 'Self-taught developer, 28, wants to organise projects from the phone.',
    goal: 'Go to Proyectos (Taller). Create a project named "Prueba" and open it. In the project chat read the welcome screen, tap each of the five starter ideas (the last one opens Probadores con IA: go back). Open the project menu (the ⋮) and open every entry once: files, conversations, board, publish, delete (stop at the final confirmation, never confirm). Create two cards in the board with start and end dates and open the timeline view. Check: the strips of buttons at the top (cut or hidden), the sheets with the keyboard open, and the "Ir al final" button against the input box.',
    locale: 'es-MX', geo: [19.4326, -99.1332],
    device: { name: 'Pixel 8, Android 15', profile: 'pixel_8', android_api: 35, font_scale: 1.0, theme: 'dark' },
  }),
  ZONA({
    id: 'ph-camila', emoji: '💳', nombre: 'Camila', detalle: 'Finanzas: tarjetas, gastos, resumen',
    profile: 'Accountant, 33, tracks every expense and distrusts apps that round numbers.',
    goal: 'Open Explorar → Finanzas. Register a credit card named "Tarjeta de ejemplo" ending 4321 with a limit of 1,000,000, a bank account "Cuenta de ejemplo", and add three expenses by hand (one with decimals, one with a very large amount, one with an empty name: it must not crash). Open the summary by day, week and month, the monthly payments and the budgets. Check: the available balance of the card goes down after an expense, amounts are not cut or wrapped badly at 130% font, negative numbers, and the empty states. Use only invented data.',
    locale: 'es-AR', geo: [-34.6037, -58.3816],
    device: { name: 'Pixel 6, Android 14', profile: 'pixel_6', android_api: 34, font_scale: 1.3, theme: 'light' },
  }),
  ZONA({
    id: 'ph-tomas', emoji: '🗓️', nombre: 'Tomás', detalle: 'Notas, agenda, calendario, tareas y rutinas',
    profile: 'Freelance designer, 31, runs his whole day from notes and reminders.',
    goal: 'Open Explorar → Productividad. In Notas create three notes (one with a very long title, one empty, one with emojis), edit, pin, search and delete one. In Agenda and Calendario create an event for tomorrow with a reminder (accept or decline the notification permission, both ways if you can). In Tareas create and tick tasks. Open Rutinas and Conversor. Check: dates and hours in the Spanish locale, the date wheels, the empty states, the back button on every screen, and that nothing you typed is lost after leaving the app and returning.',
    locale: 'es-CL', geo: [-33.4489, -70.6693],
    device: { name: 'Pixel 5, Android 12', profile: 'pixel_5', android_api: 31, font_scale: 1.0, theme: 'light' },
  }),
  ZONA({
    id: 'ph-valentina', emoji: '🎓', nombre: 'Valentina', detalle: 'Aprender: lecciones, diagramas, simuladores',
    profile: 'University student, 20, learning computing from zero.',
    goal: 'Open Explorar → Aprendizaje. In Aprender informática open three lessons (one about hardware, one about networks, one of your choice). Tap the elements of each diagram, use the simulators, read the web pages inside the lesson, go back and forth. Open Supervivencia and read two chapters. Open Bandit and look at its levels (do not connect). Check: diagram labels that overlap, icons cut, text that does not fit at 130% font, simulators that freeze, and a lesson that cannot be left.',
    locale: 'es-PE', geo: [-12.0464, -77.0428],
    device: { name: 'Pixel 4, Android 12', profile: 'pixel_4', android_api: 31, font_scale: 1.3, theme: 'dark' },
  }),
  ZONA({
    id: 'ph-andres', emoji: '🎬', nombre: 'Andrés', detalle: 'Multimedia: videos, imágenes, escáner, fotos',
    profile: 'Content creator, 25, saves videos and edits photos on the phone.',
    goal: 'Open Explorar → Multimedia. In Descargar videos paste a made-up address (https://ejemplo.invalid/video) and read the error; open the quality, format and destination options (never download real content). Open Descargar imágenes, Transcribir, Escáner, Fotos pro and Ubicar foto: decline every camera and gallery permission once, then accept it. Check: what the app says without permission, empty states, option sheets with the keyboard open, and chips that overflow.',
    locale: 'es-MX', geo: [20.6597, -103.3496],
    device: { name: 'Pixel 7, Android 14', profile: 'pixel_7', android_api: 34, font_scale: 1.0, theme: 'dark' },
  }),
  ZONA({
    id: 'ph-isabel', emoji: '📡', nombre: 'Isabel', detalle: 'Sensores, conversor y medición',
    profile: 'Physics teacher, 42, measures everything around her.',
    goal: 'Open Explorar → Medición. In Sensores open each tab (movement, sound meter, light meter, magnetometer): pause, resume, export the CSV, switch tab while it records, rotate the phone, send the app to the background and return. Decline the microphone permission once and read what the app says. In Conversor convert between all 19 quantities and the currencies, with 0, a negative number, a huge number and a decimal comma. Check: charts that do not redraw, values that do not change, and the unit names cut.',
    locale: 'es-ES', geo: [37.3891, -5.9845],
    device: { name: 'Pixel 5, Android 12', profile: 'pixel_5', android_api: 31, font_scale: 1.0, theme: 'light' },
  }),
  ZONA({
    id: 'ph-joaquin', emoji: '🖥️', nombre: 'Joaquín', detalle: 'Mi PC, VPN, compartir y terminal',
    profile: 'Sysadmin, 38, wants to reach his computer from the phone.',
    goal: 'Open Explorar → Conectividad. In Mi PC go through the guide: change the computer in the wheel (every system), fold and unfold steps, mark steps as done, copy a command, read the optional RustDesk step. Open VPN, Compartir cerca and the Terminal tab without installing anything (decline any installation of Debian or Node). Check: the step counter, the wheel with the keyboard, commands in their boxes that overflow, the copy confirmation strip, and any screen that traps the user without a back button.',
    locale: 'es-CL', geo: [-33.4372, -70.6506],
    device: { name: 'Pixel 6, Android 14', profile: 'pixel_6', android_api: 34, font_scale: 1.15, theme: 'dark' },
  }),
  ZONA({
    id: 'ph-renata', emoji: '⚙️', nombre: 'Renata', detalle: 'Perfil, privacidad, tema y letra',
    profile: 'Cautious user, 45, reads every option before she touches it.',
    goal: 'Open the Perfil tab and open every one of its rows once. Change the theme (light, dark, system) and the text size through all steps up to the largest, going back to Chat and Explorar after each change. Open Privacidad de mi información, Borrar datos (stop at the confirmation: cancel), the permissions page and the language page. Check: any screen where the largest text hides a button, rows that cut their label, the toggles that do not keep their state after leaving, and warnings that are confusing.',
    locale: 'es-ES', geo: [41.3874, 2.1686],
    device: { name: 'Pixel 7, Android 14, large font', profile: 'pixel_7', android_api: 34, font_scale: 1.5, theme: 'light' },
  }),
  ZONA({
    id: 'ph-mateo', emoji: '🧠', nombre: 'Mateo', detalle: 'Modelos, uso, diagnóstico y reparto',
    profile: 'Hobbyist, 24, compares AI models and watches the phone memory.',
    goal: 'Open Modelos: visit every area tab (Conversar, Programación, Ciberseguridad, Ver imágenes, Crear imágenes, Complementos), read the cards (size, fits or not), open the detail of three models, never start a download. Open Uso, Diagnóstico (generate the report but do not include texts), Reparto de modelos and the automatic selector. Check: cards cut in two columns, tabs that overflow, the memory colours (green, yellow, red) for a small phone, and counters that show odd numbers like NaN or empty.',
    locale: 'es-AR', geo: [-31.4201, -64.1888],
    device: { name: 'Pixel 3a, Android 12', profile: 'pixel_3a', android_api: 31, font_scale: 1.0, theme: 'dark' },
  }),
  ZONA({
    id: 'ph-lorena', emoji: '📚', nombre: 'Lorena', detalle: 'Cuadernos, documentos, materia y PDF',
    profile: 'Master student, 27, studies from documents and notebooks.',
    goal: 'Open Cuadernos and create a notebook "Prueba" with a pasted text of about 2,000 words. Open Documentos and Materia, try to add a PDF (cancel the file picker once), read the empty states. Try the study actions (summary, guide, podcast, video) and read what the app says without a model or an account, do not sign in. Open the history, select two chats with a long press and try "Guardar en PDF". Check: dead buttons, progress that never ends, text cut in sheets, and the file picker returning with nothing selected.',
    locale: 'es-CO', geo: [6.2442, -75.5812],
    device: { name: 'Pixel Tablet, Android 14', profile: 'pixel_tablet', android_api: 34, font_scale: 1.0, theme: 'light' },
  }),
  ZONA({
    id: 'ph-hugo', emoji: '🛡️', nombre: 'Hugo', detalle: 'Ciberseguridad, Arsenal OSINT, laboratorio',
    profile: 'Security student, 22, reads every tool list and takes notes.',
    goal: 'Open Explorar → Seguridad. In Ciberseguridad open each subject, read the content and its study menu. Open Arsenal OSINT: wait for the list, search "dns", mark two favourites, filter by "en el teléfono", open one tool and read its install command (never run it). Open Laboratorio en casa and Auditoría. Check: long lists that stutter or cut text, the search box with the keyboard, filters that overflow, and any warning that is missing before something risky.',
    locale: 'es-MX', geo: [25.6866, -100.3161],
    device: { name: 'Pixel 8, Android 15', profile: 'pixel_8', android_api: 35, font_scale: 1.15, theme: 'dark' },
  }),
  ZONA({
    id: 'ph-pablo', emoji: '🔁', nombre: 'Pablo', detalle: 'Estados raros: girar, segundo plano, sin red',
    profile: 'Impatient user, 34, does things in the wrong order and interrupts everything.',
    goal: 'Break the app by using it badly. On at least eight different screens (Chat, Taller, Explorar, Perfil and four tools): rotate the phone to landscape and back, send the app to the background and return after 20 seconds, press back many times fast, double-tap buttons, open a screen and switch to another tab before it loads, change the system language and the font size while the app is open, turn the network off and on. Check: crashes, blank screens, a screen that loses what was typed, and a state that cannot be left.',
    locale: 'es-MX', geo: [19.0414, -98.2063],
    device: { name: 'Pixel 4, Android 12', profile: 'pixel_4', android_api: 31, font_scale: 1.0, theme: 'light', network: 'flaky' },
  }),
  ZONA({
    id: 'ph-nemesis', emoji: '☠️', nombre: 'Némesis', detalle: 'El implacable: toda la app, con tiempo de sobra',
    profile: 'QA lead, 39, paid per bug, never satisfied, checks everything twice and distrusts every "ok".',
    goal: "You are the implacable tester: you cover the WHOLE app, screen by screen, with far more time than anyone else (about 400 actions), and you do not stop until every line of your coverage map is checked. Start with results/ph-nemesis/coverage.md: write one line per item of this map and tick them as you go. MAP. Tabs: Chat (message, history, search, model and mode choosers, attach, microphone, the menu of every answer), Proyectos, Explorar (each category below, its search box and the favourites star), Perfil (every row and every page it opens), and the bottom «Menú» button from at least five different screens. Explorar tools by category: [Inteligencia artificial] Modelos, Hugging Face, Servidores locales, OpenCode en este PC, Agentes en este PC, Modos, Apps predeterminadas, Benchmark, Agente en la nube, Elegir agente. [Desarrollo] Taller, Terminal, Modelo 3D, Artefactos, Habilidades, Tableros, Mis repos, Agentes CLI, Metodología, Servidores MCP, Proveedores OpenCode. [Aprendizaje] Cuadernos, Idiomas, Supervivencia, Materia Drive, Ciberseguridad, Aprender informática, Bandit, Aprendizaje. [Productividad] Notas, Agenda, Eventos de PyroHorns, Finanzas, Salud, Escáner, Firmas, Transcribir, Tareas, Rutinas. [Multimedia] Fotos pro, Ubicar foto, Descargar videos, Descargar imágenes, Transmitir, Torrents. [Seguridad] Arsenal OSINT, Laboratorio en casa, Auditoría de proyectos, Privacidad de apps, VPN propia. [Conectividad] Compartir cerca, Mi PC, Ver la pantalla del PC, Conectores, Nubes. [Archivos] Archivos, Documentos, Instalar todo (never confirm the installation). [Medición] Conversor, Sensores. [Sistema] Centro de actividad, Orquestador SMO, Permisos por agente, Uso y consumo, Diagnóstico, Búsqueda web, Borrar mis datos (stop at the final confirmation: cancel). For EVERY item: open it, read it to the end, tap every control once and compare the result with what its label promises, try its empty state and a bad input (empty, spaces, emoji, zero, negative, 5,000 characters, a name with quotes), open its dialog with the keyboard showing, go back and open it again (is the state kept?), then leave with the system back button. ROUND 1 at the normal text size; ROUND 2 in Perfil → Tema y letra at the largest size and the other theme, repeating the items whose layout could break (every screen with chips, cards, rows, sheets, tabs or forms); ROUND 3 with the network off (airplane mode from the quick settings: swipe down from the top) on every tool that downloads or searches, then on again. Out-of-scope items of the brief stay out: open them, read what the app says and decline. Spend your actions on depth: a quick pass that says the app is fine is the failure to avoid.",
    locale: 'es-CO', geo: [4.711, -74.0721],
    device: { name: 'Pixel 7, Android 14', profile: 'pixel_7', android_api: 34, font_scale: 1.0, theme: 'light' },
  }),
];

/** Los especialistas por zona (P080; Pablo, el de los estados raros, es el último). Némesis, el implacable (P123), va aparte: tarda y gasta mucho más. */
export const IMPLACABLE = 'ph-nemesis';
export const ESPECIALISTAS_TODOS = ESPECIALISTAS.map((e) => e.id).filter((id) => id !== IMPLACABLE);
/** Los elegidos por el usuario el 2026-12-31 (P065). */
export const PERSONAS_POR_DEFECTO = ['grace', 'anna', 'lucia', 'malik', 'kenji', 'olga', 'mehmet'];
export const personaDe = (id: string): Persona | undefined => PERSONAS.find((p) => p.id === id) ?? ESPECIALISTAS.find((p) => p.id === id);

// ---------------------------------------------------------------------------
// Motores: Claude (suscripción), OpenCode (clave de opencode.ai) y Codex (clave de API de OpenAI)
// ---------------------------------------------------------------------------

export type Motor = 'claude' | 'opencode' | 'codex';

export interface MotorInfo {
  id: Motor;
  nombre: string;
  /** El secreto del repositorio que necesita. */
  secreto: string;
  /** `model` del flujo; el primero es el de por defecto. */
  modelos: readonly { id: string; nombre: string }[];
  nota: string;
}

export const MOTORES: readonly MotorInfo[] = [
  {
    id: 'claude',
    nombre: 'Claude Code',
    secreto: 'CLAUDE_CODE_OAUTH_TOKEN',
    modelos: [
      { id: 'sonnet', nombre: 'Sonnet (recomendado)' },
      { id: 'haiku', nombre: 'Haiku (gasta menos)' },
    ],
    nota: 'Con tu suscripción: gasta de tu plan, no se paga aparte.',
  },
  {
    id: 'opencode',
    nombre: 'OpenCode',
    secreto: 'LLM_API_KEY',
    modelos: [
      { id: 'opencode:opencode/claude-sonnet-5-5', nombre: 'Claude Sonnet 5.5 (Zen)' },
      { id: 'opencode:opencode/gemini-3.8-flash', nombre: 'Gemini 3.8 Flash (Zen, más barato)' },
      { id: 'opencode:opencode/gpt-5.5', nombre: 'GPT-5.5 (Zen)' },
    ],
    nota: 'Con tu clave de opencode.ai: gasta del saldo o la suscripción de OpenCode.',
  },
  {
    id: 'codex',
    nombre: 'Codex',
    secreto: 'OPENAI_API_KEY',
    modelos: [{ id: 'codex', nombre: 'El de Codex por defecto' }],
    nota: 'En GitHub Codex solo acepta una clave de API de OpenAI (pago por uso); la sesión de ChatGPT no sirve allí.',
  },
];
export const motorDe = (id: Motor): MotorInfo => MOTORES.find((m) => m.id === id) ?? MOTORES[0]!;

// ---------------------------------------------------------------------------
// Datos del proyecto
// ---------------------------------------------------------------------------

/** `dueño/repo` de un remoto de GitHub (https o ssh), o null. */
export function repoDeRemoto(url: string): string | null {
  const m = /github\.com[/:]([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/.exec(url.trim());
  return m ? `${m[1]}/${m[2]}` : null;
}

export const repoValido = (r: string): boolean => /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/.test(r) && !r.includes('..');
export const appIdValido = (id: string): boolean => /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(id) && id.length <= 200;

/** Guion: el remoto de GitHub y el id de Android del proyecto (app.json de Expo o applicationId de Gradle). */
export function detectarScript(path: string): string {
  return [
    'exec 2>&1',
    `cd ${q(path)} 2>/dev/null || { echo "SIN_CARPETA"; exit 1; }`,
    'echo "REMOTO:$(git remote get-url origin 2>/dev/null)"',
    `python3 -c 'import json;print("APPID:"+((json.load(open("app.json")).get("expo") or {}).get("android") or {}).get("package",""))' 2>/dev/null || true`,
    `grep -hoE 'applicationId *=? *"[^"]+"' android/app/build.gradle android/app/build.gradle.kts 2>/dev/null | head -1 | sed -E 's/.*"([^"]+)"/GRADLE:\\1/'`,
  ].join('\n');
}

export function leerDeteccion(output: string): { repo: string | null; appId: string | null } {
  const linea = (k: string) => output.split('\n').find((l) => l.startsWith(`${k}:`))?.slice(k.length + 1).trim() ?? '';
  const remoto = linea('REMOTO');
  const id = [linea('APPID'), linea('GRADLE')].find(appIdValido) ?? null;
  return { repo: remoto ? repoDeRemoto(remoto) : null, appId: id };
}

/** Las instrucciones para PyroHorns solo valen para PyroHorns; los demás proyectos usan las generales. */
export const briefDe = (repo: string): string => (/\/pyrohorns$/i.test(repo) ? BRIEF_PYROHORNS : BRIEF_GENERAL);

// ---------------------------------------------------------------------------
// Archivos que se añaden al repositorio de probadores
// ---------------------------------------------------------------------------

/** Baja el APK del último run correcto de Actions (rama main o master) del repositorio de la app. */
export const BAJAR_APK = `#!/usr/bin/env bash
# PyroHorns (P065): en vez de compilar, baja el APK del último run correcto de GitHub Actions del repositorio de la app.
# Uso (entrada android_build): bash pyrohorns/bajar-apk.sh dueño/repo  ->  deja ${APK_SALIDA}
set -euo pipefail
REPO=\${1:?dueño/repo}
case "$REPO" in */*) ;; *) echo "repo no válido: $REPO"; exit 1 ;; esac
case "$REPO" in *[!A-Za-z0-9._/-]*|*..*) echo "repo no válido: $REPO"; exit 1 ;; esac
ID=$(gh api "repos/$REPO/actions/artifacts?per_page=100" --jq '[.artifacts[] | select(.expired | not) | select(.name | test("apk"; "i")) | select(.workflow_run.head_branch == "main" or .workflow_run.head_branch == "master")] | sort_by(.created_at) | last | .id // empty')
[ -n "$ID" ] || { echo "No hay un APK reciente en las Actions de $REPO"; exit 1; }
gh api "repos/$REPO/actions/artifacts/$ID/zip" > apk.zip
python3 - <<'PY'
import shutil, zipfile
z = zipfile.ZipFile("apk.zip")
apks = [n for n in z.namelist() if n.endswith(".apk") and not n.startswith(("/", "..")) and "/../" not in n]
if not apks:
    raise SystemExit("el artefacto no trae ningún .apk")
with z.open(apks[0]) as src, open("${APK_SALIDA}", "wb") as dst:
    shutil.copyfileobj(src, dst)
PY
rm -f apk.zip
echo "APK: artefacto $ID de $REPO"
`;


/** Suma (o actualiza por id) los especialistas en `personas.json` del repositorio de probadores. */
export const PARCHE_PERSONAS = `import json
nuevos = json.loads(r"""${JSON.stringify(ESPECIALISTAS.map((e) => ({ id: e.id, platform: 'android', profile: e.profile, goal: e.goal, locale: e.locale, geo: e.geo, device: e.device })))}""")
ruta = "personas.json"
datos = json.load(open(ruta, encoding="utf-8"))
# Las de Android 11 (SIGILL del traductor ARM) y Android 13 (sin la app instalada) hacían 4-11 capturas: a las versiones que sí funcionan.
AJUSTE_API = {"anna": 31, "kenji": 31, "layla": 34}
for p in datos:
    if p.get("id") in AJUSTE_API and isinstance(p.get("device"), dict):
        p["device"]["android_api"] = AJUSTE_API[p["id"]]
por_id = {p["id"]: i for i, p in enumerate(datos)}
for n in nuevos:
    if n["id"] in por_id:
        datos[por_id[n["id"]]] = n
    else:
        datos.append(n)
with open(ruta, "w", encoding="utf-8") as f:
    json.dump(datos, f, ensure_ascii=False, indent=2)
    f.write("\\n")
print("Personas:", len(datos))
`;

/** Lo que necesitan saber los agentes de PyroHorns (se suma a AGENT_BRIEF.md). */
export const BRIEF_PYROHORNS_TEXTO = `# Brief: PyroHorns (asistente de IA privado, Android, en español)

Read AGENT_BRIEF.md first: its tools, rules and final report all apply. Only what follows changes.

- The app's interface is only in Spanish, whatever your persona's language. Do not report "not translated to my
  language" for Spanish text; do report English text mixed into Spanish screens, and words cut or split badly.
- Write report.md and every "title" and "screen" of findings.json in Spanish (neutral Latin American Spanish).
- Out of scope, never do it: download AI models (gigabytes), install Debian/Linux or "Instalar todo", sign in to any account
  (GitHub, Claude, Google, OpenCode, Codex), pay or subscribe, grant "all files access". Decline those prompts; a prompt that
  cannot be declined is a finding.
- Without a model the chat cannot answer: report how clearly the app explains it, not that it does not answer.
- If your persona's goal names a section of the app (Chat, Taller, Finanzas, Notas, Aprender, Multimedia, Sensores, Mi PC, Perfil,
  Modelos, Cuadernos, Seguridad, or "breaking the app"), you are a specialist of that section: follow your goal in detail, going
  through every screen, button, option and empty state it names, and skip the general route below. Report each problem with the
  exact screen where it happened. A specialist should find more in one area than a general tester finds in the whole app.
- Your goal, as a general persona, after the intro: 1) in Chat, write one message and read what happens; 2) in Proyectos (Taller),
  create a project named "Prueba" and open its menu; 3) in Explorar, open at least five tools (for example Notas: create a note;
  Finanzas; Mi PC; Aprender informática; Descargar videos) and come back; 4) in Perfil, change the text size and the theme, then
  go back to Chat and look at it again.
- The screenshots come from an EMULATOR, not a real phone. Things that are the emulator's fault are NOT app bugs: a crash whose
  log shows SIGILL or libndk_translation (the ARM translator), a slow first start, a missing Google account, a virtual
  camera or sensors that return nothing. Report them once, as "minor", with the words "del emulador" in the title, and never as a
  blocker. A blocker is only something that stops your persona from finishing their goal on a REAL phone. Repeat an action
  twice before you call anything a blocker.
- One problem, one finding: use the same short wording every time you see the same problem, with the screen in "screen", so
  that the same bug found by several phones is merged. Put in the title WHAT is wrong and WHERE ("Texto cortado: título del
  chat con letra muy grande"), never your opinion.
- Things that are not bugs: the money symbol, the date format and the language are the user's own settings; the chat cannot
  answer without a model; the theme that the app opens with is the app's own choice.
- Always try the largest text size you are allowed once, and open one dialog with the keyboard showing: most real layout
  problems appear there.
- Pay special attention to: text cut at the right edge, buttons hidden by the keyboard or the navigation bar, strips of chips
  that overflow, sheets whose buttons cannot be reached, and dialogs that cannot be closed.
## Depth rules (they replace the "about 30 actions" budget of AGENT_BRIEF.md)
- The 30-action budget does NOT apply to PyroHorns. A specialist has about 200 actions, the implacable tester (Némesis) about 400. The
  last rounds ended with 30-50 screenshots per phone and missed faults that the owner found by hand in minutes: a shallow report is the
  failure to avoid. Do not write the final report while a line of your coverage file is still open.
- Keep results/<persona>/coverage.md: one line per screen or function of your goal ("[ ] Finanzas > Anotar gasto: amount 0, huge, empty
  name"). Mark "[x]" with the screenshot numbers and "ok" or "finding: <title>". Re-read the file with Read every 20 actions (a long
  session forgets its own progress). Before the final report, open every "[ ]" left. The report must say how many lines you covered.
- Routine for EVERY screen of your area: 1) read it whole, scrolling to the end, and list every control; 2) tap EVERY control once
  and compare what happens with what its LABEL promises (a button named "Menú" that only opens a chat list, a switch that changes
  nothing, a "Guardar" that saves nothing, a "Ver en grande" that fails, a link that leads to another screen than its name);
  3) the empty state; 4) bad input: empty, only spaces, emoji, zero, negative, a huge number, 5,000 characters, quotes in a name;
  5) the keyboard open; 6) the system back button from every depth, and then open the screen again: is what you typed or chose
  kept? 7) rotate once; 8) in Perfil > Tema y letra the largest text size once, and the other theme.
- Look also like a designer, because the owner does: wasted space (large empty areas while other parts are cramped); strips that
  scroll sideways and hide options off-screen (report each one as "Tira que se desliza de lado oculta opciones": the owner prefers
  all options visible or folded); the same control looking or behaving differently on two screens; two buttons that look alike and
  do different things; a screen that repeats another one; a label that does not describe its function.
- Permissions and media: a feature that needs the camera, gallery, location, microphone, notifications or files must ask for it
  WHEN you use it. If it fails without the system asking, report "No pidió el permiso" with the exact steps. Open every image or video
  preview in large size: if it cannot be enlarged or shows an error, copy the text of the error.
- If the app is not on the screen or it closed: open the app drawer (swipe up) and open PyroHorns again, up to three times, and go on
  from where you were. Only the third failure in a row is a finding. Never end the session because of one crash.
- Before you report: repeat the failing action once more and look at the next screenshot; a problem that disappears was timing. Each
  finding needs exact steps, the screenshot numbers, what you expected and what happened. Describe only what you SAW; do not guess the
  cause. Do not report as a finding something the brief lists as not a bug. When your area is done and actions remain, go on with the
  screens next to yours.
- Findings are about the APP. Put things of the emulator (SIGILL, no camera, no Google account) in one single finding "del emulador".
`;

/** Guarda la llave de un motor como secreto del repositorio, sin que quede en el disco ni en la orden (`read -s` → `gh secret set`). */
export const SECRETO_SH = `#!/usr/bin/env bash
# PyroHorns (P065): guarda una llave como secreto del repositorio de probadores. Uso: secreto.sh claude|opencode|codex|apk
set -u
REPO=$(cat ${BASE}/repo-nombre 2>/dev/null) || { echo "Primero toca «Preparar» en Probadores con IA."; exit 1; }
case "\${1:-}" in
  claude)
    NAME=CLAUDE_CODE_OAUTH_TOKEN; PREFIX=sk-ant-oat
    echo "Paso 1: inicia sesión con tu cuenta de Claude. Al final sale un token que empieza por sk-ant-oat: cópialo."
    command -v claude >/dev/null || { echo "Claude Code no está instalado: instálalo en Perfil → Inicio de sesión."; exit 1; }
    claude setup-token ;;
  opencode)
    NAME=LLM_API_KEY; PREFIX=""
    echo "Pega tu clave de opencode.ai (opencode.ai/auth → API Keys)." ;;
  codex)
    NAME=OPENAI_API_KEY; PREFIX=sk-
    echo "Codex en GitHub necesita una clave de API de OpenAI (pago por uso): créala en https://platform.openai.com/api-keys y cópiala." ;;
  apk)
    NAME=APK_TOKEN; PREFIX=github_pat_
    echo "Crea una llave de GitHub de solo lectura: https://github.com/settings/personal-access-tokens/new"
    echo "Acceso: «Public repositories (read-only)», sin permisos extra. Cópiala." ;;
  *) echo "Uso: secreto.sh claude|opencode|codex|apk"; exit 2 ;;
esac
read -rsp "Pégala aquí (no se ve) y pulsa Enter: " V; echo
V=$(printf '%s' "$V" | tr -d '[:space:]')
[ -n "$V" ] || { echo "No pegaste nada. Vuelve a intentarlo."; exit 1; }
case "$V" in "$PREFIX"*) ;; *) echo "Aviso: no empieza por $PREFIX como suele.";; esac
printf '%s' "$V" | gh secret set "$NAME" -R "$REPO" && echo "✓ Guardado como secreto $NAME en $REPO. Vuelve a PyroHorns."
unset V
`;

/** En el paso que «compila» (aquí, baja) el APK, un token para leer las Actions del repositorio de la app. */
const PARCHE_FLUJO = `import re, sys
p = ".github/workflows/${FLUJO}"
s = open(p).read()
marca = "GH_TOKEN: \${{ secrets.APK_TOKEN || github.token }}"
if marca not in s:
    s, n = re.subn(r"(\\n(\\s+)BUILD_COMMAND: \\$\\{\\{ inputs\\.android_build \\}\\})", lambda m: m.group(1) + "\\n" + m.group(2) + marca + "   # PyroHorns: bajar el APK de las Actions del repositorio de la app", s, count=1)
    if n != 1:
        sys.exit("no encontré el paso del APK en el flujo")
    open(p, "w").write(s)
`;

/** Más profundidad (P123): 400 acciones para todos hasta hoy; 450 a los especialistas y 800 a Némesis, con más tiempo de flujo y un corte por «nada nuevo» menos nervioso. */
export const PARCHE_LIMITES = `import re, sys
ra = "scripts/android/run_agent.sh"
s = open(ra).read()
viejo = 'agent_run "\${MODEL:-sonnet}" 400 "Read'
nuevo = 'case "$PERSONA" in ph-nemesis) AGENT_TURNS=800;; ph-*) AGENT_TURNS=450;; *) AGENT_TURNS=400;; esac; export AGENT_TURNS\\n    agent_run "\${MODEL:-sonnet}" "$AGENT_TURNS" "Read'
if viejo in s:
    open(ra, "w").write(s.replace(viejo, nuevo, 1))
elif "AGENT_TURNS" not in s:
    sys.exit("no encontré el límite de acciones en run_agent.sh")
fl = ".github/workflows/${FLUJO}"
t = open(fl).read()
m = re.search(r"(  android:\\n    needs: \\[plan, build-android\\]\\n    runs-on: ubuntu-latest\\n    timeout-minutes: )(\\d+)", t)
if not m:
    sys.exit("no encontré el trabajo android del flujo")
if int(m.group(2)) < 170:
    open(fl, "w").write(t[:m.start(2)] + "170" + t[m.end(2):])
print("Límites: acciones por persona y 170 min de flujo")
`;

// ---------------------------------------------------------------------------
// Guiones
// ---------------------------------------------------------------------------

const ENCABEZADO = [
  'exec 2>&1',
  'command -v gh >/dev/null || { echo "FALTA_GH"; exit 3; }',
  'gh auth status >/dev/null 2>&1 || { echo "FALTA_SESION_GH"; exit 4; }',
];

/**
 * Deja el repositorio listo (se puede repetir sin romper nada): lo crea desde la plantilla si falta, clave propia (la privada solo aquí),
 * los archivos de PyroHorns, el token del APK en el flujo, ARTIFACT_PASSPHRASE y solo el flujo de probadores encendido.
 */
export function prepararScript(): string {
  return [
    ...ENCABEZADO,
    'set -e',
    'for p in openssl python3 git; do command -v $p >/dev/null || { apt-get update -qq && apt-get install -y -qq openssl python3 git >/dev/null; break; }; done',
    'OWNER=$(gh api user -q .login)',
    `REPO="$OWNER/${REPO_NOMBRE}"`,
    `mkdir -p ${BASE} && printf '%s' "$REPO" > ${BASE}/repo-nombre`,
    `if ! gh repo view "$REPO" >/dev/null 2>&1; then echo "Creando $REPO desde la plantilla…"; gh repo create "$REPO" --public --template ${PLANTILLA} --description "Probadores con IA de PyroHorns (plantilla MIT ${PLANTILLA})" >/dev/null; sleep 8; fi`,
    `[ -d ${CLON}/.git ] || gh repo clone "$REPO" ${CLON} -- -q`,
    `cd ${CLON} && git pull -q --ff-only || true`,
    'KEYDIR="$HOME/.mobile-agent-testers"; mkdir -p "$KEYDIR"; chmod 700 "$KEYDIR"',
    'PRIV="$KEYDIR/${REPO//\\//_}.pem"',
    '[ -f "$PRIV" ] || { openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:4096 -out "$PRIV" 2>/dev/null; chmod 600 "$PRIV"; echo "Clave privada creada (solo en este teléfono)"; }',
    'openssl pkey -in "$PRIV" -pubout -out results_public.pem',
    'mkdir -p pyrohorns briefs',
    `cat > pyrohorns/bajar-apk.sh <<'PH_APK'\n${BAJAR_APK}PH_APK`,
    `cat > ${BRIEF_PYROHORNS} <<'PH_BRIEF'\n${BRIEF_PYROHORNS_TEXTO}PH_BRIEF`,
    `cat > ${BASE}/secreto.sh <<'PH_SEC'\n${SECRETO_SH}PH_SEC`,
    `chmod 700 ${BASE}/secreto.sh`,
    `python3 - <<'PH_PY'\n${PARCHE_FLUJO}PH_PY`,
    `python3 - <<'PH_PER'\n${PARCHE_PERSONAS}PH_PER`,
    `python3 - <<'PH_LIM'\n${PARCHE_LIMITES}PH_LIM`,
    `gh variable set LOOP_LIMIT --body 30 -R "$REPO" >/dev/null 2>&1 || true`,
    `git add results_public.pem pyrohorns/bajar-apk.sh ${BRIEF_PYROHORNS} personas.json scripts/android/run_agent.sh .github/workflows/${FLUJO}`,
    'git diff --cached --quiet || { git -c user.name="$OWNER" -c user.email="$OWNER@users.noreply.github.com" commit -qm "PyroHorns: clave propia, bajar el APK de Actions e instrucciones" && git push -q && echo "Cambios subidos"; }',
    'SECRETS=$(gh secret list -R "$REPO" --json name -q ".[].name")',
    'grep -qx ARTIFACT_PASSPHRASE <<<"$SECRETS" || { openssl rand -hex 32 | gh secret set ARTIFACT_PASSPHRASE -R "$REPO"; echo "Secreto ARTIFACT_PASSPHRASE creado"; }',
    // Solo el flujo de probadores: los demás de la plantilla (pruebas propias, su web, sus versiones) no hacen falta aquí.
    `for w in $(gh workflow list -R "$REPO" --all --json path,state -q '.[] | select(.state=="active" and .path!=".github/workflows/${FLUJO}") | .path'); do gh workflow disable "\${w##*/}" -R "$REPO" >/dev/null 2>&1 || true; done`,
    'echo "LISTO:$REPO"',
  ].join('\n');
}

/** Estado sin tocar nada: repositorio, clave y secretos. */
export function estadoScript(): string {
  return [
    ...ENCABEZADO,
    `REPO=$(cat ${BASE}/repo-nombre 2>/dev/null) || { echo "SIN_PREPARAR"; exit 0; }`,
    'echo "REPO:$REPO"',
    `[ -d ${CLON}/.git ] && [ -f "$HOME/.mobile-agent-testers/\${REPO//\\//_}.pem" ] && echo "CLAVE:si" || echo "CLAVE:no"`,
    'echo "SECRETOS:$(gh secret list -R "$REPO" --json name -q ".[].name" 2>/dev/null | tr "\\n" " ")"',
  ].join('\n');
}

export interface EstadoProbadores {
  preparado: boolean;
  repo: string | null;
  clave: boolean;
  secretos: string[];
}

export function leerEstado(output: string): EstadoProbadores {
  const linea = (k: string) => output.split('\n').find((l) => l.startsWith(`${k}:`))?.slice(k.length + 1).trim();
  const repo = linea('REPO') ?? null;
  return { preparado: !!repo && linea('CLAVE') === 'si', repo, clave: linea('CLAVE') === 'si', secretos: (linea('SECRETOS') ?? '').split(/\s+/).filter(Boolean) };
}

/** OpenCode: su clave ya está en Debian (Inicio de sesión → OpenCode); pasa al secreto por una tubería, sin salir en la orden. */
export function secretoOpencodeScript(authJson = '/root/.local/share/opencode/auth.json'): string {
  return [
    ...ENCABEZADO,
    `REPO=$(cat ${BASE}/repo-nombre) || exit 1`,
    `[ -f ${q(authJson)} ] || { echo "SIN_CLAVE"; exit 5; }`,
    `python3 -c 'import json,sys;k=(json.load(open(sys.argv[1])).get("opencode") or {}).get("key","");sys.stdout.write(k) if k else sys.exit(5)' ${q(authJson)} | gh secret set LLM_API_KEY -R "$REPO" && echo "LISTO"`,
  ].join('\n');
}

/** Lo que se escribe en la terminal para pegar una llave (`secreto.sh`). */
export const ordenSecreto = (cual: Motor | 'apk'): string => `bash ${BASE}/secreto.sh ${cual}`;

export interface Lanzamiento {
  appRepo: string;
  appId: string;
  personas: string[];
  modelo: string;
}

export function lanzamientoValido(l: Lanzamiento): string | null {
  if (!repoValido(l.appRepo)) return 'El proyecto no tiene un repositorio de GitHub válido.';
  if (!appIdValido(l.appId)) return 'Falta el id de Android de la app (por ejemplo com.ejemplo.app).';
  if (!l.personas.length) return 'Elige al menos un teléfono.';
  if (!l.personas.every((p) => personaDe(p))) return 'Hay un teléfono desconocido.';
  if (!MOTORES.some((m) => m.modelos.some((x) => x.id === l.modelo))) return 'Modelo desconocido.';
  return null;
}

/** Lanza el flujo y devuelve el número del run («RUN_ID:»). Solo con un lanzamiento válido. */
export function lanzarScript(l: Lanzamiento): string {
  const err = lanzamientoValido(l);
  if (err) throw new Error(err);
  const campos: [string, string][] = [
    ['android_personas', l.personas.join(',')],
    ['ios_personas', 'none'],
    ['app_dir', '.'],
    ['app_id', l.appId],
    ['android_build', `bash pyrohorns/bajar-apk.sh ${l.appRepo}`],
    ['apk_path', APK_SALIDA],
    ['brief', briefDe(l.appRepo)],
    ['model', l.modelo],
  ];
  return [
    ...ENCABEZADO,
    `REPO=$(cat ${BASE}/repo-nombre) || exit 1`,
    // Un minuto de margen por si el reloj del teléfono va adelantado respecto al de GitHub.
    "ANTES=$(date -u -d '-60 sec' +%Y-%m-%dT%H:%M:%SZ)",
    `gh workflow run ${FLUJO} -R "$REPO" ${campos.map(([k, v]) => `-f ${k}=${q(v)}`).join(' ')} || exit 1`,
    'for i in $(seq 1 20); do',
    `  ID=$(gh run list -R "$REPO" -w ${FLUJO} -e workflow_dispatch -L 5 --json databaseId,createdAt -q "[.[] | select(.createdAt >= \\"$ANTES\\")] | last | .databaseId // empty")`,
    '  [ -n "$ID" ] && { echo "RUN_ID:$ID"; exit 0; }',
    '  sleep 3',
    'done',
    'echo "SIN_RUN"; exit 6',
  ].join('\n');
}

export const leerRunId = (output: string): number | null => {
  const m = /^RUN_ID:(\d+)$/m.exec(output);
  return m ? Number(m[1]) : null;
};

/** El estado del run y de cada trabajo. */
export function runScript(id: number): string {
  return [
    ...ENCABEZADO,
    `REPO=$(cat ${BASE}/repo-nombre) || exit 1`,
    `printf 'RUN_JSON:'; gh run view ${Math.trunc(id)} -R "$REPO" --json status,conclusion,url,jobs -q '{status,conclusion,url,jobs:[.jobs[]|{name,status,conclusion}]}'`,
  ].join('\n');
}

export interface EstadoRun {
  estado: 'en-cola' | 'en-curso' | 'terminado';
  correcto: boolean;
  url: string;
  /** Solo los teléfonos (los trabajos de agentes), no el plan ni el APK. */
  telefonos: { nombre: string; terminado: boolean; correcto: boolean }[];
  /** Falló el paso del APK: lo más probable, que GitHub no deja bajarlo con el token propio. */
  fallaApk: boolean;
}

export function leerRun(output: string): EstadoRun | null {
  const linea = output.split('\n').find((l) => l.startsWith('RUN_JSON:'));
  if (!linea) return null;
  try {
    const j = JSON.parse(linea.slice('RUN_JSON:'.length)) as { status: string; conclusion: string | null; url: string; jobs: { name: string; status: string; conclusion: string | null }[] };
    const telefonos = j.jobs
      .filter((x) => /^(android|ios|web)\b/i.test(x.name))
      .map((x) => ({ nombre: x.name, terminado: x.status === 'completed', correcto: x.conclusion === 'success' }));
    const apk = j.jobs.find((x) => x.name === 'build-android');
    return {
      estado: j.status === 'completed' ? 'terminado' : j.status === 'queued' || j.status === 'waiting' || j.status === 'pending' ? 'en-cola' : 'en-curso',
      correcto: j.conclusion === 'success',
      url: j.url,
      telefonos,
      fallaApk: apk?.status === 'completed' && apk.conclusion === 'failure',
    };
  } catch {
    return null;
  }
}

/** Baja y descifra los informes en `/workspace/probadores/<run>` (su `collect.sh`) y los resume para la app («PROBADORES_JSON:»). */
export function recogerScript(id: number): string {
  const run = Math.trunc(id);
  const salida = `${SALIDA}/${run}`;
  return [
    ...ENCABEZADO,
    `REPO=$(cat ${BASE}/repo-nombre) || exit 1`,
    `cd ${CLON} && git pull -q --ff-only || true`,
    `bash scripts/collect.sh ${run} "" ${salida} || exit 7`,
    `python3 - ${salida} <<'PH_PY'`,
    `import glob, json, os, sys
out = sys.argv[1]
FIN = {"auth": "no pudo entrar al modelo (falta la llave o caducó)", "budget": "llegó al tope de gasto", "max_turns": "llegó al tope de pasos", "timeout": "se acabó el tiempo"}
def cargar(f):
    try:
        return json.load(open(f, encoding="utf-8"))
    except Exception:
        return None
dirs = sorted({os.path.dirname(f) for pat in ("facts.json", "findings.json") for f in glob.glob(os.path.join(out, "**", pat), recursive=True)})
res = []
for d in dirs:
    persona = os.path.basename(d)
    facts = cargar(os.path.join(d, "facts.json")) or {}
    agente = facts.get("agent") or {}
    app = facts.get("app") or {}
    j = cargar(os.path.join(d, "findings.json"))
    hall = []
    for i in ((j or {}).get("issues") or [])[:60]:
        if not isinstance(i, dict):
            continue
        caps = []
        for n in (i.get("screens") or [])[:6]:
            n = "".join(c for c in str(n) if c.isalnum())[:8]
            caps += sorted(glob.glob(os.path.join(d, n + "*.png")))[:1]
        hall.append({"titulo": str(i.get("title", ""))[:300], "gravedad": str(i.get("severity", ""))[:20], "pantalla": str(i.get("screen", ""))[:120], "capturas": caps})
    rep = os.path.join(d, "report.md")
    nota = (j or {}).get("score")
    item = {"persona": persona, "nota": nota if isinstance(nota, (int, float)) else None, "informe": rep if os.path.exists(rep) else None, "hallazgos": hall,
            "costo": agente.get("costUsd") if isinstance(agente.get("costUsd"), (int, float)) else None,
            "capturas": (facts.get("screens") or {}).get("taken"), "cierres": (app.get("crashes") or 0) + (app.get("notResponding") or 0)}
    if j is None:
        item["error"] = FIN.get(str(agente.get("status", "")), "no escribió su informe" + (" (" + str(agente.get("ended")) + ")" if agente.get("ended") else ""))
    res.append(item)
resumen = os.path.join(out, "SUMMARY.md")
print("PROBADORES_JSON:" + json.dumps({"resumen": resumen if os.path.exists(resumen) else None, "personas": res}, ensure_ascii=False))
PH_PY`,
  ].join('\n');
}

export type Gravedad = 'blocker' | 'major' | 'minor' | 'cosmetic';
export interface Hallazgo {
  titulo: string;
  gravedad: string;
  pantalla: string;
  /** Rutas de Debian (`/workspace/probadores/…`). */
  capturas: string[];
}
export interface InformePersona {
  persona: string;
  nota: number | null;
  informe: string | null;
  hallazgos: Hallazgo[];
  /** Lo que gastó en el modelo (US$, lo que publica el agente; con suscripción, gasto equivalente de tu plan). */
  costo?: number | null;
  /** Capturas tomadas y cierres o bloqueos de la app («app no responde») que vieron las herramientas. */
  capturas?: number | null;
  cierres?: number;
  /** Por qué no hay informe (sin llave, tope de gasto…). */
  error?: string;
}
export interface Recogida {
  resumen: string | null;
  personas: InformePersona[];
}

export function leerRecogida(output: string): Recogida | null {
  const linea = output.split('\n').find((l) => l.startsWith('PROBADORES_JSON:'));
  if (!linea) return null;
  try {
    const j = JSON.parse(linea.slice('PROBADORES_JSON:'.length)) as Recogida;
    return Array.isArray(j.personas) ? j : null;
  } catch {
    return null;
  }
}

const ORDEN: Record<string, number> = { blocker: 0, major: 1, minor: 2, cosmetic: 3 };
export const GRAVEDAD: Record<string, string> = { blocker: 'bloquea', major: 'grave', minor: 'menor', cosmetic: 'estético' };

/** Todos los hallazgos, del más grave al menos, con su persona. */
export function hallazgosOrdenados(r: Recogida): (Hallazgo & { persona: string })[] {
  return r.personas
    .flatMap((p) => p.hallazgos.map((h) => ({ ...h, persona: p.persona })))
    .sort((a, b) => (ORDEN[a.gravedad.toLowerCase()] ?? 4) - (ORDEN[b.gravedad.toLowerCase()] ?? 4));
}

/** Una ruta de Debian bajo `/workspace` vista desde la app (la carpeta real de `/workspace`), o null si no está ahí. */
export function rutaEnTelefono(debian: string, workspace: string | null): string | null {
  if (!workspace || !debian.startsWith('/workspace/') || debian.includes('/../')) return null;
  return `${workspace.replace(/\/+$/, '')}${debian.slice('/workspace'.length)}`;
}

/** El mensaje para el agente del Taller con un hallazgo (las capturas por su ruta de Debian, que el agente puede abrir). */
export function mensajeParaTaller(h: Hallazgo & { persona: string }): string {
  const p = personaDe(h.persona);
  return [
    `Un probador con IA (${p ? `${p.nombre}: ${p.detalle}` : h.persona}) encontró este fallo en la app${h.pantalla ? `, en «${h.pantalla}»` : ''}:`,
    `«${h.titulo}» (gravedad: ${GRAVEDAD[h.gravedad.toLowerCase()] ?? h.gravedad}).`,
    ...(h.capturas.length ? ['Capturas (ábrelas antes de cambiar nada):', ...h.capturas.map((c) => `- ${c}`)] : []),
    'Comprueba si es un fallo real de la app (no del emulador), busca la causa y corrígelo.',
  ].join('\n');
}

type HallazgoDe = Hallazgo & { persona: string };

/** Identifica un hallazgo dentro de una prueba (para marcarlo como descartado). */
export const claveHallazgo = (h: HallazgoDe): string => `${h.persona}|${h.titulo}`;

const palabras = (t: string): Set<string> =>
  new Set(
    t
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3),
  );

/** Dos probadores suelen decir lo mismo con otras palabras: se tratan como uno si comparten al menos 60 % de sus palabras. */
export function parecidos(a: string, b: string): boolean {
  const x = palabras(a);
  const y = palabras(b);
  if (!x.size || !y.size) return a.trim().toLowerCase() === b.trim().toLowerCase();
  let comunes = 0;
  for (const w of x) if (y.has(w)) comunes++;
  return comunes / Math.min(x.size, y.size) >= 0.6;
}

export interface GrupoHallazgo {
  /** El más grave del grupo (el primero, si la lista viene ordenada). */
  hallazgo: HallazgoDe;
  /** Quiénes lo vieron (sin repetir). */
  personas: string[];
  capturas: string[];
}

/** Junta los hallazgos que dicen lo mismo (misma pantalla y título parecido). El orden de entrada se respeta. */
export function agruparHallazgos(lista: HallazgoDe[]): GrupoHallazgo[] {
  const grupos: GrupoHallazgo[] = [];
  for (const h of lista) {
    const g = grupos.find((x) => x.hallazgo.pantalla.trim().toLowerCase() === h.pantalla.trim().toLowerCase() && parecidos(x.hallazgo.titulo, h.titulo));
    if (!g) {
      grupos.push({ hallazgo: h, personas: [h.persona], capturas: [...h.capturas] });
      continue;
    }
    if (!g.personas.includes(h.persona)) g.personas.push(h.persona);
    for (const c of h.capturas) if (!g.capturas.includes(c)) g.capturas.push(c);
  }
  return grupos;
}

/** Los hallazgos que se mandan juntos: sin los descartados (por su clave), con «solo los que bloquean» si se pide. */
export function hallazgosParaEnviar(lista: HallazgoDe[], descartados: string[], soloBloquean: boolean): GrupoHallazgo[] {
  return agruparHallazgos(lista.filter((h) => !descartados.includes(claveHallazgo(h)) && (!soloBloquean || h.gravedad.toLowerCase() === 'blocker')));
}

const CAPTURAS_POR_HALLAZGO = 3;

/** Un solo mensaje para el agente del Taller con varios hallazgos, del más grave al menos (sin repetidos). */
export function mensajeVariosParaTaller(grupos: GrupoHallazgo[]): string {
  const cuerpo = grupos.map((g, i) => {
    const h = g.hallazgo;
    const quienes = g.personas.map((id) => personaDe(id)?.nombre ?? id).join(', ');
    return [
      `${i + 1}. «${h.titulo}» (gravedad: ${GRAVEDAD[h.gravedad.toLowerCase()] ?? h.gravedad}${h.pantalla ? `; pantalla: ${h.pantalla}` : ''}; lo vio ${quienes}).`,
      ...g.capturas.slice(0, CAPTURAS_POR_HALLAZGO).map((c) => `   - ${c}`),
    ].join('\n');
  });
  return [
    `Unos probadores con IA encontraron ${grupos.length === 1 ? 'este fallo' : `estos ${grupos.length} fallos`} en la app, del más grave al menos (ya sin repetidos). Las capturas van por su ruta: ábrelas antes de cambiar nada.`,
    '',
    ...cuerpo,
    '',
    'Para cada uno, comprueba si es un fallo real de la app (no del emulador: por ejemplo, cierres con SIGILL en libndk_translation son del traductor ARM del emulador), busca la causa y corrígelo. Hazlos en orden y dime cuáles descartaste y por qué.',
  ].join('\n');
}

/** Tiempo estimado de una prueba, en minutos: bajar el APK y arrancar los emuladores, más 4–8 min por agente (todos a la vez). */
export const minutosEstimados = (telefonos: number): [number, number] => (telefonos ? [15, telefonos > 10 ? 35 : 25] : [0, 0]);
