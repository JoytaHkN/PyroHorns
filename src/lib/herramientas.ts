/**
 * Registro centralizado de herramientas/pantallas de la app.
 * Lo consume `explorar.tsx` para renderizar baldosas, y los tests lo validan contra `src/app/`.
 *
 * NOTA: este modulo es puro (sin dependencias de React Native ni Expo Router)
 * para que sea testeable en node. La navegacion la resuelve `pressHerramienta`
 * con imports dinamicos.
 */

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

export type Categoria =
  | 'ia'
  | 'productividad'
  | 'multimedia'
  | 'seguridad'
  | 'archivos'
  | 'conectividad'
  | 'desarrollo'
  | 'sistema'
  | 'aprendizaje'
  | 'medicion';

export interface CategoriaInfo {
  id: Categoria;
  nombre: string;
  orden: number;
}

export interface Herramienta {
  id: string;
  ruta: string;
  titulo: string;
  /**
   * Nombre corto para donde el título no cabe (el favorito de Explorar: icono con su nombre debajo, en dos líneas). Solo si el título tiene una
   * palabra muy larga o pasa de dos líneas; `tests/favoritos.test.ts` mide todos los nombres.
   */
  corto?: string;
  icono: string;
  categoria: Categoria;
  plataforma: 'todas' | 'movil' | 'escritorio';
  requiereProyecto?: boolean;
  requiereDebian?: boolean;
  /** «archivos»: se usa `openFiles()`; «pantalla-pc» (P064): abre RustDesk con el PC (`abrirPantallaPc`). Si falta la función, `router.push(ruta)`. */
  accionEspecial?: 'archivos' | 'pantalla-pc';
}

// ---------------------------------------------------------------------------
// Categorias
// ---------------------------------------------------------------------------

export const CATEGORIAS: CategoriaInfo[] = [
  { id: 'ia', nombre: 'Inteligencia artificial', orden: 0 },
  { id: 'desarrollo', nombre: 'Desarrollo', orden: 1 },
  { id: 'aprendizaje', nombre: 'Aprendizaje', orden: 2 },
  { id: 'productividad', nombre: 'Productividad', orden: 3 },
  { id: 'multimedia', nombre: 'Multimedia', orden: 4 },
  { id: 'seguridad', nombre: 'Seguridad', orden: 5 },
  { id: 'conectividad', nombre: 'Conectividad', orden: 6 },
  { id: 'archivos', nombre: 'Archivos', orden: 7 },
  { id: 'sistema', nombre: 'Sistema', orden: 8 },
  { id: 'medicion', nombre: 'Medición', orden: 9 },
];

// ---------------------------------------------------------------------------
// Registro
// ---------------------------------------------------------------------------

export const HERRAMIENTAS: Herramienta[] = [
  // --- Inteligencia artificial ---
  { id: 'models', ruta: '/models', titulo: 'Modelos', icono: '🤖', categoria: 'ia', plataforma: 'todas' },
  { id: 'modelos-hf', ruta: '/modelos-hf', titulo: 'Hugging Face', icono: '🤗', categoria: 'ia', plataforma: 'todas' },
  { id: 'servidores-modelos', ruta: '/servidores-modelos', titulo: 'Servidores locales', icono: '🖥️', categoria: 'ia', plataforma: 'movil', requiereDebian: true },
  { id: 'opencode-pc', ruta: '/opencode-pc', titulo: 'OpenCode en este PC', icono: '🤖', categoria: 'ia', plataforma: 'escritorio' },
  { id: 'agentes-pc', ruta: '/agentes-pc', titulo: 'Agentes en este PC', icono: '🧑‍💻', categoria: 'ia', plataforma: 'escritorio' },
  { id: 'modos', ruta: '/modos', titulo: 'Modos', icono: '🎭', categoria: 'ia', plataforma: 'todas' },
  { id: 'defaults', ruta: '/defaults', titulo: 'Apps predeterminadas', corto: 'Apps por defecto', icono: '📱', categoria: 'ia', plataforma: 'movil' },
  { id: 'benchmark', ruta: '/benchmark', titulo: 'Benchmark', icono: '⏱️', categoria: 'ia', plataforma: 'todas' },
  { id: 'cloud', ruta: '/cloud', titulo: 'Agente en la nube', icono: '☁️', categoria: 'ia', plataforma: 'todas' },
  { id: 'elegir-agente', ruta: '/elegir-agente', titulo: 'Elegir agente', icono: '🧭', categoria: 'ia', plataforma: 'movil', requiereDebian: true },

  // --- Desarrollo ---
  { id: 'taller', ruta: '/taller', titulo: 'Taller', icono: '🛠️', categoria: 'desarrollo', plataforma: 'todas', requiereDebian: true },
  { id: 'terminal', ruta: '/terminal/debian', titulo: 'Terminal', icono: '⌨️', categoria: 'desarrollo', plataforma: 'movil', requiereDebian: true },
  { id: 'modelo3d', ruta: '/modelo3d', titulo: 'Modelo 3D', icono: '🧊', categoria: 'desarrollo', plataforma: 'todas' },
  { id: 'artefactos', ruta: '/artefactos', titulo: 'Artefactos', icono: '🧩', categoria: 'desarrollo', plataforma: 'todas' },
  { id: 'habilidades', ruta: '/habilidades', titulo: 'Habilidades', icono: '✨', categoria: 'desarrollo', plataforma: 'todas' },
  { id: 'proyectos', ruta: '/proyectos', titulo: 'Tableros', icono: '🗂️', categoria: 'desarrollo', plataforma: 'todas' },
  { id: 'mis-repos', ruta: '/mis-repos', titulo: 'Mis repos', icono: '🗂️', categoria: 'desarrollo', plataforma: 'todas' },
  { id: 'agentes-cli', ruta: '/agentes-cli', titulo: 'Agentes CLI', icono: '🤖', categoria: 'desarrollo', plataforma: 'movil', requiereDebian: true },
  { id: 'metodologia', ruta: '/metodologia', titulo: 'Metodología', icono: '🧭', categoria: 'desarrollo', plataforma: 'movil', requiereDebian: true },
  { id: 'mcp-servidores', ruta: '/mcp-servidores', titulo: 'Servidores MCP', icono: '🔌', categoria: 'desarrollo', plataforma: 'movil', requiereDebian: true },
  { id: 'opencode-proveedores', ruta: '/opencode-proveedores', titulo: 'Proveedores OpenCode', icono: '🔑', categoria: 'desarrollo', plataforma: 'movil', requiereDebian: true },

  // --- Aprendizaje ---
  { id: 'cuadernos', ruta: '/cuadernos', titulo: 'Cuadernos', icono: '📓', categoria: 'aprendizaje', plataforma: 'todas' },
  { id: 'idiomas', ruta: '/idiomas', titulo: 'Idiomas', icono: '🌍', categoria: 'aprendizaje', plataforma: 'todas' },
  { id: 'supervivencia', ruta: '/supervivencia', titulo: 'Supervivencia', corto: 'Superviv.', icono: '🏕️', categoria: 'aprendizaje', plataforma: 'todas' },
  { id: 'materia-drive', ruta: '/materia-drive', titulo: 'Materia Drive', icono: '☁️', categoria: 'aprendizaje', plataforma: 'todas' },
  { id: 'ciberseguridad', ruta: '/ciberseguridad', titulo: 'Ciberseguridad', corto: 'Ciber', icono: '🛡️', categoria: 'aprendizaje', plataforma: 'todas' },
  { id: 'aprender', ruta: '/aprender', titulo: 'Aprender informática', icono: '🧠', categoria: 'aprendizaje', plataforma: 'todas' },
  { id: 'bandit', ruta: '/bandit', titulo: 'Bandit: hackear jugando', corto: 'Bandit', icono: '🕹️', categoria: 'aprendizaje', plataforma: 'todas', requiereDebian: true },
  { id: 'aprendizaje', ruta: '/aprendizaje', titulo: 'Aprendizaje', icono: '📚', categoria: 'aprendizaje', plataforma: 'todas' },

  // --- Productividad ---
  { id: 'agenda', ruta: '/agenda', titulo: 'Notas', icono: '📝', categoria: 'productividad', plataforma: 'todas' },
  { id: 'calendario', ruta: '/calendario', titulo: 'Agenda', icono: '📅', categoria: 'productividad', plataforma: 'todas' },
  { id: 'events', ruta: '/events', titulo: 'Eventos de PyroHorns', icono: '🗓️', categoria: 'productividad', plataforma: 'todas' },
  { id: 'finanzas', ruta: '/finanzas', titulo: 'Finanzas', icono: '💰', categoria: 'productividad', plataforma: 'todas' },
  { id: 'salud', ruta: '/salud', titulo: 'Salud', icono: '❤️', categoria: 'productividad', plataforma: 'todas' },
  { id: 'escaner', ruta: '/escaner', titulo: 'Escáner', icono: '📷', categoria: 'productividad', plataforma: 'movil' },
  { id: 'sellos', ruta: '/sellos', titulo: 'Firmas', icono: '✍️', categoria: 'productividad', plataforma: 'movil' },
  { id: 'transcribir', ruta: '/transcribir', titulo: 'Transcribir', icono: '🎙️', categoria: 'productividad', plataforma: 'todas' },
  { id: 'tareas', ruta: '/tareas', titulo: 'Tareas', icono: '✅', categoria: 'productividad', plataforma: 'todas' },
  { id: 'rutinas', ruta: '/rutinas', titulo: 'Rutinas', icono: '🔄', categoria: 'productividad', plataforma: 'movil' },

  // --- Multimedia ---
  { id: 'fotos-pro', ruta: '/fotos-pro', titulo: 'Fotos pro', icono: '🖼️', categoria: 'multimedia', plataforma: 'todas', requiereDebian: true },
  { id: 'ubicar-foto', ruta: '/ubicar-foto', titulo: 'Ubicar foto', icono: '📍', categoria: 'multimedia', plataforma: 'movil' },
  { id: 'descargar-videos', ruta: '/descargar-videos', titulo: 'Descargar videos', icono: '🎬', categoria: 'multimedia', plataforma: 'movil', requiereDebian: true },
  { id: 'descargar-imagenes', ruta: '/descargar-imagenes', titulo: 'Descargar imágenes', icono: '🖼️', categoria: 'multimedia', plataforma: 'todas' },
  { id: 'transmitir', ruta: '/transmitir', titulo: 'Transmitir', icono: '📺', categoria: 'multimedia', plataforma: 'movil' },
  { id: 'control-tv', ruta: '/control-tv', titulo: 'Control remoto de TV', corto: 'Mando TV', icono: '🎛️', categoria: 'multimedia', plataforma: 'todas', requiereDebian: true },
  { id: 'torrents', ruta: '/torrents', titulo: 'Torrents', icono: '🧲', categoria: 'multimedia', plataforma: 'movil', requiereDebian: true },

  // --- Seguridad ---
  { id: 'arsenal-osint', ruta: '/arsenal-osint', titulo: 'Arsenal OSINT', corto: 'OSINT', icono: '🛰️', categoria: 'seguridad', plataforma: 'todas' },
  { id: 'laboratorio-casa', ruta: '/laboratorio-casa', titulo: 'Laboratorio en casa', corto: 'Lab. casa', icono: '🧪', categoria: 'seguridad', plataforma: 'todas' },
  { id: 'auditoria', ruta: '/auditoria', titulo: 'Auditoría de proyectos', icono: '🔍', categoria: 'seguridad', plataforma: 'movil', requiereDebian: true },
  { id: 'privacidad', ruta: '/privacidad', titulo: 'Privacidad de apps', icono: '🔒', categoria: 'seguridad', plataforma: 'movil' },
  { id: 'vpn', ruta: '/vpn', titulo: 'VPN propia', icono: '🛡️', categoria: 'seguridad', plataforma: 'movil' },

  // --- Conectividad ---
  { id: 'compartir-cerca', ruta: '/compartir-cerca', titulo: 'Compartir cerca', icono: '📡', categoria: 'conectividad', plataforma: 'movil' },
  { id: 'mi-pc', ruta: '/mi-pc', titulo: 'Mi PC', icono: '🖥️', categoria: 'conectividad', plataforma: 'todas' },
  { id: 'pantalla-pc', ruta: '/mi-pc', titulo: 'Ver la pantalla del PC', corto: 'Pantalla del PC', icono: '🖱️', categoria: 'conectividad', plataforma: 'movil', accionEspecial: 'pantalla-pc' },
  { id: 'conectores', ruta: '/conectores', titulo: 'Conectores', icono: '🔌', categoria: 'conectividad', plataforma: 'todas' },
  { id: 'nubes', ruta: '/nubes', titulo: 'Nubes', icono: '☁️', categoria: 'conectividad', plataforma: 'todas' },

  // --- Archivos ---
  { id: 'archivos', ruta: '/files', titulo: 'Archivos', icono: '📁', categoria: 'archivos', plataforma: 'todas', accionEspecial: 'archivos' },
  { id: 'documentos', ruta: '/documentos', titulo: 'Documentos', icono: '📄', categoria: 'archivos', plataforma: 'todas' },
  { id: 'instalar', ruta: '/instalar', titulo: 'Instalar todo', icono: '📦', categoria: 'archivos', plataforma: 'movil', requiereDebian: true },

  // --- Medición (P075) ---
  { id: 'conversor', ruta: '/conversor', titulo: 'Conversor', icono: '🔄', categoria: 'medicion', plataforma: 'todas' },
  { id: 'sensores', ruta: '/sensores', titulo: 'Sensores', icono: '📡', categoria: 'medicion', plataforma: 'movil' },

  // --- Sistema ---
  { id: 'actividad', ruta: '/actividad', titulo: 'Centro de actividad', icono: '📋', categoria: 'sistema', plataforma: 'todas' },
  { id: 'smo-dashboard', ruta: '/smo-dashboard', titulo: 'Orquestador SMO', icono: '🎛️', categoria: 'sistema', plataforma: 'todas' },
  { id: 'permisos-agente', ruta: '/permisos-agente', titulo: 'Permisos por agente', icono: '🛡️', categoria: 'sistema', plataforma: 'todas' },
  { id: 'uso', ruta: '/uso', titulo: 'Uso y consumo', icono: '📊', categoria: 'sistema', plataforma: 'todas' },
  { id: 'diagnostico', ruta: '/diagnostico', titulo: 'Diagnóstico', icono: '🩺', categoria: 'sistema', plataforma: 'todas' },
  { id: 'search', ruta: '/search', titulo: 'Búsqueda web', icono: '🔎', categoria: 'sistema', plataforma: 'todas' },
  { id: 'borrar-datos', ruta: '/borrar-datos', titulo: 'Borrar mis datos', icono: '🧹', categoria: 'sistema', plataforma: 'todas' },
];

// ---------------------------------------------------------------------------
// Busqueda
// ---------------------------------------------------------------------------

/** Busca herramientas cuyo titulo o id contenga `term` (sin tildes, minusculas). */
export function buscarHerramientas(term: string): Herramienta[] {
  if (!term.trim()) return HERRAMIENTAS;
  const q = normalize(term);
  return HERRAMIENTAS.filter((h) => normalize(h.titulo).includes(q) || normalize(h.id).includes(q));
}

/** Devuelve las herramientas de una categoria, en el orden del registro. */
export function porCategoria(cat: Categoria): Herramienta[] {
  return HERRAMIENTAS.filter((h) => h.categoria === cat);
}

/**
 * Accion al presionar una herramienta.
 * Recibe `router` y `openFiles` como parametros para evitar
 * que el modulo dependa de expo-router/files-app a nivel de import.
 */
export function pressHerramienta(
  h: Herramienta,
  nav: { push: (ruta: string) => void },
  extras?: { openFiles?: () => void; pantallaPc?: () => void },
): void {
  if (h.accionEspecial === 'archivos' && extras?.openFiles) extras.openFiles();
  else if (h.accionEspecial === 'pantalla-pc' && extras?.pantallaPc) extras.pantallaPc();
  else nav.push(h.ruta);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

// ---------------------------------------------------------------------------
// Pantallas excluidas del registro (no son herramientas, son pantallas
// internas, de navegacion o secundarias que no aparecen en Explorar):
//
//   _layout        — enrutamiento de Expo Router
//   index          — redirige a /chat
//   +native-intent — manejo de intents nativos
//   chat           — pantalla principal, es una pestana
//   projects       — pantalla principal, es una pestana
//   mi-perfil      — pantalla principal, es una pestana
//   note           — editor de nota individual (se abre desde notas)
//   notas-ajustes  — ajustes de notas (se abre desde notas)
//   material       — pantalla de material de un cuaderno
//   biblioteca-nueva — crear biblioteca (se abre desde cuadernos)
//   proyecto-archivos — archivos de un proyecto (se abre desde projects)
//   taller-chat    — chat del taller (se abre desde taller)
//   taller-conversaciones — conversaciones del taller (se abre desde taller)
//   taller-leer    — lectura de una conversación del taller (se abre desde taller-conversaciones)
//   taller-eliminar — eliminar un proyecto (papelera o GitHub; se abre desde el menú de un proyecto del taller)
//   taller-publicar — publicar un proyecto en la web con GitHub Pages (se abre desde el menú de un proyecto del taller)
//   probadores     — probadores con IA en teléfonos virtuales de GitHub (se abre desde el menú de un proyecto del taller)
//   vista-previa   — maqueta HTML de un cambio propuesto (se abre desde el chat del taller)
//   idioma         — pantalla de un idioma individual
//   perfil-identidad    — sub-pantalla de mi-perfil
//   perfil-asistente    — sub-pantalla de mi-perfil
//   perfil-preferencias — sub-pantalla de mi-perfil
//   perfil-privacidad   — sub-pantalla de mi-perfil
//   inicio-sesion       — pantalla de login
//   terminal/[kind]     — se accede como /terminal/debian desde la herramienta Terminal
// ---------------------------------------------------------------------------

/** IDs de pantallas excluidas del registro con justificacion. */
export const PANTALLAS_EXCLUIDAS: Record<string, string> = {
  _layout: 'Enrutamiento de Expo Router',
  index: 'Redirige a /chat',
  '+native-intent': 'Manejo de intents nativos',
  chat: 'Pestana principal',
  projects: 'Pestana principal',
  'mi-perfil': 'Pestana principal',
  explorar: 'Pestana principal',
  settings: 'Absorbido en Perfil',
  note: 'Editor de nota individual, se abre desde notas',
  'notas-ajustes': 'Ajustes de notas, se abre desde notas',
  material: 'Material de un cuaderno, se abre desde cuadernos',
  'aprender-curso': 'Un curso de Aprender informática, se abre desde aprender',
  'aprender-leccion': 'Una lección de Aprender informática, se abre desde un curso',
  'aprender-web': 'Una web para practicar, se abre desde aprender',
  'biblioteca-nueva': 'Crear biblioteca, se abre desde cuadernos/documentos',
  'proyecto-archivos': 'Archivos de un proyecto, se abre desde projects',
  'taller-chat': 'Chat del taller, se abre desde taller',
  'taller-conversaciones': 'Conversaciones del taller, se abre desde taller',
  'taller-leer': 'Lectura de una conversación del taller, se abre desde taller-conversaciones',
  'taller-eliminar': 'Eliminar un proyecto (papelera o GitHub), se abre desde el menú de un proyecto del taller',
  'taller-publicar': 'Publicar un proyecto en la web con GitHub Pages, se abre desde el menú de un proyecto del taller',
  probadores: 'Probadores con IA en teléfonos virtuales de GitHub (P065), se abre desde el menú de un proyecto del taller',
  'probador-real': 'Probador de PyroHorns en otro teléfono o tablet real por adb (P126), se abre desde Probadores con IA',
  'vista-previa': 'Maqueta HTML de un cambio propuesto, se abre desde el chat del taller',
  idioma: 'Pantalla de un idioma, se abre desde idiomas',
  'perfil-identidad': 'Sub-pantalla de mi-perfil',
  'perfil-asistente': 'Sub-pantalla de mi-perfil',
  'perfil-preferencias': 'Sub-pantalla de mi-perfil',
  'perfil-privacidad': 'Sub-pantalla de mi-perfil',
  'inicio-sesion': 'Pantalla de login',
  'reparto-modelos': 'Se abre desde el selector de agente (reparto de modelos de OpenCode por actividad)',
};
