/**
 * Errores en palabras del usuario (P116). Los módulos nativos rechazan con textos como
 * «Call to function 'X.y' has been rejected. → Caused by: java.lang.IllegalStateException: …»: esto saca la causa y, si la conoce,
 * la explica en español y dice qué hacer. Puro, para poder probarlo.
 */
export interface ErrorAmigable {
  /** Lo que se le dice al usuario. */
  texto: string;
  /** El usuario canceló (selector de carpetas, de archivos…): no es un error y no se avisa. */
  cancelado: boolean;
  /** La causa sin adornos, por si hace falta mostrarla como detalle. */
  causa: string;
}

const CANCELADO = /cancell?ed by the user|canceled by the user|user cancell?ed|cancelado por el usuario|picker was cancel/i;

/** La causa de un error nativo: lo que sigue al último «Caused by:» sin el nombre de la clase Java. */
export function causaDe(mensaje: string): string {
  const partes = mensaje.split(/Caused by:/i);
  let causa = (partes[partes.length - 1] ?? mensaje).trim();
  causa = causa.replace(/^(?:[a-z_]\w*\.)+[A-Z]\w*(?:Exception|Error):\s*/, '').replace(/^Error:\s*/, '');
  return causa.replace(/^→\s*/, '').trim();
}

/** ¿Parece un error técnico de un módulo nativo (y no un texto ya escrito para el usuario)? */
export function esErrorTecnico(mensaje: string): boolean {
  return /Call to function|Caused by:|java\.lang\.|kotlin\.|\bat [a-z]+\.[A-Za-z.]+\(|Exception\b/.test(mensaje);
}

export function amigable(error: unknown): ErrorAmigable {
  const bruto = error instanceof Error ? error.message : String(error ?? '');
  const causa = causaDe(bruto);
  const todo = `${bruto} ${causa}`;
  if (CANCELADO.test(todo)) return { texto: '', cancelado: true, causa };
  if (/Falta Debian|Debian no está|no está instalado Debian|Linux no está (instalado|preparado)|falta linux/i.test(todo)) {
    return { texto: 'Esta herramienta necesita Linux (Debian) en el teléfono y aún no está preparado. Ábrelo desde Explorar → Terminal (se prepara una sola vez) y vuelve a intentarlo.', cancelado: false, causa };
  }
  if (/ENOENT|No such file|FileNotFound|no existe el archivo/i.test(todo)) return { texto: 'No encontré el archivo. Puede que se haya movido o borrado.', cancelado: false, causa };
  if (/EACCES|Permission denied|SecurityException|permission/i.test(todo)) return { texto: 'Android no dio el permiso necesario. Revísalo en Ajustes → Apps → PyroHorns → Permisos.', cancelado: false, causa };
  if (/UnknownHost|Unable to resolve host|ECONN|Network is unreachable|timed? ?out|SocketTimeout/i.test(todo)) return { texto: 'No hubo conexión con internet (o tardó demasiado). Revisa tu red y vuelve a intentarlo.', cancelado: false, causa };
  if (/No space left|ENOSPC/i.test(todo)) return { texto: 'No queda espacio en el teléfono. Libera espacio y vuelve a intentarlo.', cancelado: false, causa };
  if (esErrorTecnico(bruto)) {
    // Si la causa ya está en español (la escribió la app), se muestra sola; si no, un texto general.
    const enEspanol = /[áéíóúñ¿¡]|\b(el|la|no|falta|archivo|se|de)\b/i.test(causa) && !/\b(the|failed|cannot|could not|not found|has been)\b/i.test(causa);
    return { texto: enEspanol && causa ? causa : 'Algo salió mal. Vuelve a intentarlo; si sigue igual, guarda el informe en Diagnóstico.', cancelado: false, causa };
  }
  return { texto: bruto, cancelado: false, causa };
}
