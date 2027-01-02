/**
 * Mapeo de rutas a pestanas. Puro (sin dependencias de React Native ni Expo Router)
 * para que sea testeable en node.
 */

export type TabId = 'chat' | 'projects' | 'explorar' | 'profile';

export function tabIdFor(pathname: string): TabId {
  if (pathname === '/projects' || pathname === '/proyecto-archivos' || pathname === '/taller' || pathname === '/taller-chat' || pathname === '/taller-conversaciones' || pathname === '/taller-leer' || pathname === '/taller-eliminar' || pathname === '/taller-publicar' || pathname === '/probadores' || pathname === '/probador-real' || pathname === '/vista-previa' || pathname === '/mis-repos' || pathname === '/mcp-servidores' || pathname === '/opencode-proveedores' || pathname === '/reparto-modelos' || pathname === '/metodologia' || pathname === '/permisos-agente') return 'projects';
  if (pathname === '/mi-perfil' || pathname === '/perfil-identidad' || pathname === '/perfil-asistente' || pathname === '/perfil-preferencias' || pathname === '/perfil-privacidad' || pathname === '/aprendizaje' || pathname === '/inicio-sesion' || pathname === '/settings' || pathname === '/vpn' || pathname === '/agentes-cli' || pathname === '/cloud' || pathname === '/tareas' || pathname === '/rutinas' || pathname === '/elegir-agente' || pathname === '/defaults' || pathname === '/notas-ajustes') return 'profile';
  if (
    pathname === '/explorar' || pathname === '/models' || pathname === '/modos' || pathname === '/benchmark' || pathname === '/modelos-hf' ||
    pathname === '/ciberseguridad' || pathname === '/auditoria' || pathname === '/arsenal-osint' || pathname === '/privacidad' ||
    pathname === '/aprender' || pathname === '/aprender-curso' || pathname === '/aprender-leccion' || pathname === '/aprender-web' || pathname === '/bandit' ||
    pathname === '/cuadernos' || pathname === '/idiomas' || pathname === '/idioma' || pathname === '/supervivencia' ||
    pathname === '/materia-drive' || pathname === '/material' || pathname === '/biblioteca-nueva' ||
    pathname === '/agenda' || pathname === '/calendario' || pathname === '/events' || pathname === '/finanzas' ||
    pathname === '/salud' || pathname === '/escaner' || pathname === '/sellos' || pathname === '/transcribir' ||
    pathname === '/transmitir' || pathname === '/control-tv' || pathname === '/compartir-cerca' || pathname === '/fotos-pro' ||
    pathname === '/servidores-modelos' || pathname === '/instalar' || pathname === '/proyectos' ||
    pathname === '/borrar-datos' || pathname === '/descargar-imagenes' || pathname === '/descargar-videos' || pathname === '/torrents' ||
    pathname === '/modelo3d' || pathname === '/artefactos' || pathname === '/habilidades' ||
    pathname === '/mi-pc' || pathname === '/conectores' || pathname === '/nubes' || pathname === '/uso' || pathname === '/sensores' ||
    pathname === '/actividad' || pathname === '/smo-dashboard' || pathname === '/diagnostico' || pathname === '/search' || pathname === '/documentos' ||
    pathname === '/note' || pathname === '/files' || pathname === '/ubicar-foto'
  ) return 'explorar';
  return 'chat';
}
