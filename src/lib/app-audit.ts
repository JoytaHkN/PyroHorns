/**
 * Privacidad de las apps y revisión de un APK: pasa los permisos de Android a «qué datos puede ver» y señala lo que conviene mirar.
 * Puro. Idea tomada de NOIR (MIT); el análisis es nuestro y no sube nada a ninguna parte.
 */
export interface AppInfo {
  package: string;
  label: string;
  system: boolean;
  targetSdk: number;
  requested: number;
  granted: string[];
}

/** Qué dato deja ver cada permiso concedido (solo los delicados). Peso: cuánto pesa en la nota de riesgo. */
const DATA: { match: RegExp; data: string; weight: number }[] = [
  { match: /\.(ACCESS_FINE_LOCATION|ACCESS_COARSE_LOCATION|ACCESS_BACKGROUND_LOCATION)$/, data: 'Ubicación', weight: 3 },
  { match: /\.(RECORD_AUDIO)$/, data: 'Micrófono', weight: 3 },
  { match: /\.(CAMERA)$/, data: 'Cámara', weight: 3 },
  { match: /\.(READ_CONTACTS|WRITE_CONTACTS|GET_ACCOUNTS)$/, data: 'Contactos y cuentas', weight: 2 },
  { match: /\.(READ_SMS|RECEIVE_SMS|SEND_SMS|RECEIVE_MMS)$/, data: 'Mensajes SMS', weight: 3 },
  { match: /\.(READ_CALL_LOG|WRITE_CALL_LOG|CALL_PHONE|ANSWER_PHONE_CALLS|PROCESS_OUTGOING_CALLS)$/, data: 'Llamadas', weight: 3 },
  { match: /\.(READ_PHONE_STATE|READ_PHONE_NUMBERS)$/, data: 'Número y estado del teléfono', weight: 1 },
  { match: /\.(READ_CALENDAR|WRITE_CALENDAR)$/, data: 'Calendario', weight: 1 },
  { match: /\.(READ_EXTERNAL_STORAGE|WRITE_EXTERNAL_STORAGE|MANAGE_EXTERNAL_STORAGE|READ_MEDIA_IMAGES|READ_MEDIA_VIDEO|READ_MEDIA_AUDIO)$/, data: 'Archivos y fotos', weight: 2 },
  { match: /\.(BODY_SENSORS|ACTIVITY_RECOGNITION)$/, data: 'Sensores del cuerpo y actividad', weight: 1 },
  { match: /\.(SYSTEM_ALERT_WINDOW)$/, data: 'Dibujar encima de otras apps', weight: 2 },
  { match: /\.(REQUEST_INSTALL_PACKAGES)$/, data: 'Instalar otras apps', weight: 2 },
  { match: /\.(BIND_ACCESSIBILITY_SERVICE)$/, data: 'Leer y controlar la pantalla', weight: 3 },
];

export function dataSeen(permissions: string[]): { data: string; weight: number }[] {
  const out = new Map<string, number>();
  for (const p of permissions) for (const d of DATA) if (d.match.test(p)) out.set(d.data, d.weight);
  return [...out].map(([data, weight]) => ({ data, weight }));
}

export interface Rated {
  app: AppInfo;
  data: string[];
  /** 0 a 10: cuántos datos delicados ve. */
  score: number;
  hasInternet: boolean;
}

export function rateApps(apps: AppInfo[]): Rated[] {
  return apps
    .map((app) => {
      const seen = dataSeen(app.granted);
      return { app, data: seen.map((s) => s.data), score: Math.min(10, seen.reduce((n, s) => n + s.weight, 0)), hasInternet: app.granted.some((p) => p.endsWith('.INTERNET')) };
    })
    .sort((a, b) => b.score - a.score || a.app.label.localeCompare(b.app.label));
}

export interface ApkInfo {
  package: string;
  label: string;
  version: string;
  targetSdk: number;
  minSdk: number;
  debuggable: boolean;
  allowBackup: boolean;
  cleartext: boolean;
  permissions: string[];
  components: { kind: string; name: string; exported: boolean; permission: string }[];
}

export interface Finding {
  level: 'alto' | 'medio' | 'info';
  text: string;
}

/** Qué conviene mirar de un APK. No es una prueba de penetración: son avisos sobre su manifiesto. */
export function apkFindings(a: ApkInfo, currentSdk = 36): Finding[] {
  const out: Finding[] = [];
  if (a.debuggable) out.push({ level: 'alto', text: 'Es «depurable» (debuggable): otra app con permisos podría leer sus datos y controlarla. No debe publicarse así.' });
  if (a.cleartext) out.push({ level: 'medio', text: 'Permite tráfico sin cifrar (http): lo que envía puede leerse en la red.' });
  if (a.allowBackup) out.push({ level: 'medio', text: 'Permite copias de seguridad de sus datos: quien tenga acceso al teléfono por adb podría extraerlos.' });
  if (a.targetSdk < currentSdk - 3) out.push({ level: 'medio', text: `Apunta a Android ${a.targetSdk}: no usa las protecciones modernas del sistema.` });
  const open = a.components.filter((c) => c.exported && !c.permission);
  const byKind = (k: string) => open.filter((c) => c.kind === k).length;
  if (open.length) {
    out.push({ level: open.some((c) => c.kind === 'provider') ? 'alto' : 'medio', text: `${open.length} componentes expuestos sin permiso: ${byKind('activity')} pantallas, ${byKind('service')} servicios, ${byKind('receiver')} receptores y ${byKind('provider')} proveedores de datos. Cualquier app puede llamarlos.` });
  }
  const seen = dataSeen(a.permissions);
  if (seen.length) out.push({ level: seen.some((s) => s.weight >= 3) ? 'medio' : 'info', text: `Pide acceso a: ${seen.map((s) => s.data).join(', ')}.` });
  if (!out.length) out.push({ level: 'info', text: 'No encontré nada llamativo en el manifiesto. Eso no garantiza que sea seguro.' });
  return out.sort((x, y) => ['alto', 'medio', 'info'].indexOf(x.level) - ['alto', 'medio', 'info'].indexOf(y.level));
}
