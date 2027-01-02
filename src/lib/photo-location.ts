/**
 * Ubicación de una fotografía: extrae coordenadas GPS del EXIF y busca la localidad
 * más cercana en la base de GeoNames del teléfono (sin internet).
 */
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { nearestPlaces, photoGps, requestMediaLocationPermission } from '@pyrohorns/llama';
import type { NearPlace } from './place-text';

export interface PhotoGps {
  lat: number;
  lon: number;
}

export interface PhotoLocationResult {
  gps: PhotoGps;
  near: NearPlace[];
  date: string | null;
  uri: string;
}

function dmsToDecimal(dms: number[], ref: string): number | null {
  if (!dms || dms.length < 3) return null;
  const [d, m, s] = dms as [number, number, number];
  const decimal = d + m / 60 + s / 3600;
  return ref === 'S' || ref === 'W' ? -decimal : decimal;
}

function extractGps(exif: Record<string, unknown>): PhotoGps | null {
  let lat: number | null = null;
  let lon: number | null = null;

  const rawLat = exif.GPSLatitude;
  const rawLon = exif.GPSLongitude;
  const latRef = (exif.GPSLatitudeRef as string) ?? 'N';
  const lonRef = (exif.GPSLongitudeRef as string) ?? 'E';

  if (typeof rawLat === 'number' && typeof rawLon === 'number') {
    lat = latRef === 'S' ? -Math.abs(rawLat) : Math.abs(rawLat);
    lon = lonRef === 'W' ? -Math.abs(rawLon) : Math.abs(rawLon);
  } else if (Array.isArray(rawLat) && Array.isArray(rawLon)) {
    lat = dmsToDecimal(rawLat as number[], latRef);
    lon = dmsToDecimal(rawLon as number[], lonRef);
  }

  if (lat == null || lon == null || (lat === 0 && lon === 0)) return null;
  return { lat, lon };
}

function extractDate(exif: Record<string, unknown>): string | null {
  const raw = (exif.DateTimeOriginal ?? exif.DateTime ?? exif.DateTimeDigitized) as string | undefined;
  if (!raw) return null;
  return raw.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3');
}

/** Una foto elegida en «Ubicar foto», con GPS o sin él (P070: las que no traen GPS ya no se descartan en silencio). */
export interface PhotoPickItem {
  uri: string;
  gps: PhotoGps | null;
  near: NearPlace[];
  date: string | null;
  noGps: boolean;
  /** Por qué no se pudo recuperar la ubicación del archivo original (lo explica la tarjeta). */
  why?: string;
}

/** Las localidades más cercanas a un punto (vacío si no hay base cargada). */
async function nearDe(gps: PhotoGps): Promise<NearPlace[]> {
  try {
    const parsed: unknown = JSON.parse(await nearestPlaces(gps.lat, gps.lon, 3));
    return Array.isArray(parsed) ? (parsed as NearPlace[]) : [];
  } catch {
    // Sin localidades cargadas: se muestran solo las coordenadas.
    return [];
  }
}

/**
 * P073: el Selector de fotos de Android borra la ubicación de la copia que recibe la app. Este JSON ({lat, lon, date}) viene de leer
 * el archivo ORIGINAL en el módulo nativo; se convierte en coordenadas y fecha, o null. Separado para poder probarlo.
 */
export function gpsDesdeJson(json: string): { gps: PhotoGps; date: string | null } | null {
  if (!json) return null;
  try {
    const o = JSON.parse(json) as { lat?: unknown; lon?: unknown; date?: unknown };
    if (typeof o.lat !== 'number' || typeof o.lon !== 'number') return null;
    if (o.lat === 0 && o.lon === 0) return null;
    const raw = typeof o.date === 'string' ? o.date : null;
    const date = raw ? raw.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3') : null;
    return { gps: { lat: o.lat, lon: o.lon }, date };
  } catch {
    return null;
  }
}

/** El motivo que da el módulo nativo cuando no halla el GPS del original, en palabras del usuario. */
export function motivoDesdeJson(json: string): string | undefined {
  if (!json) return 'La app no pudo buscar el archivo original.';
  try {
    const o = JSON.parse(json) as { reason?: unknown; detalle?: unknown };
    const r = o.reason;
    if (typeof r !== 'string') return undefined;
    const det = typeof o.detalle === 'string' && o.detalle ? `\n(${o.detalle})` : '';
    if (r === 'sin_nombre') return 'El selector no dio el nombre del archivo, así que no pude buscar el original en la galería. Prueba «Elegir desde Archivos».';
    if (r === 'no_en_galeria') return 'No encontré el archivo original en la galería (¿se movió o es una copia?). Prueba «Elegir desde Archivos».';
    if (r === 'sin_permiso_ubicacion') return 'Android no dio a PyroHorns el permiso «Ubicación de multimedia», por eso borra el GPS del original. Ábrelo en Ajustes → Apps → PyroHorns → Permisos → Fotos y videos (Permitir todo) y Ubicación de multimedia. En Huawei ese permiso sale dentro de «Localización»: déjalo en «Permitir solo durante el uso» y activa «Ubicación precisa». Luego vuelve a elegir la foto.' + det;
    if (r === 'sin_gps_en_original') return 'Encontré el archivo original y tampoco trae ubicación: la cámara la tenía apagada, o la foto es editada o descargada.' + det;
    return `No pude leer el archivo original (${r.replace(/^error:/, '')}).`;
  } catch {
    return undefined;
  }
}

/** Convierte los metadatos (pueden faltar o no traer GPS) en un elemento para la pantalla. Separado para poder probarlo. */
export async function itemDesdeExif(uri: string, exif: Record<string, unknown> | null | undefined): Promise<PhotoPickItem> {
  const gps = exif ? extractGps(exif) : null;
  const near = gps ? await nearDe(gps) : [];
  return { uri, gps, near, date: exif ? extractDate(exif) : null, noGps: !gps };
}

/**
 * P073: para una foto que llegó sin GPS (el selector lo quitó), intenta leerlo del archivo original por su nombre. Devuelve el
 * elemento ya con ubicación, o null si el archivo tampoco lo trae (foto descargada, re-sincronizada o captura).
 */
export async function recuperarGps(uri: string, fileName: string | null | undefined): Promise<PhotoPickItem | null> {
  const [item, why] = await buscarGps(uri, fileName);
  if (item) return item;
  return why ? { uri, gps: null, near: [], date: null, noGps: true, why } : null;
}

async function buscarGps(uri: string, fileName: string | null | undefined): Promise<[PhotoPickItem | null, string | undefined]> {
  try {
    const json = await photoGps(fileName ?? '', uri);
    const parsed = gpsDesdeJson(json);
    if (!parsed) return [null, motivoDesdeJson(json)];
    return [{ uri, gps: parsed.gps, near: await nearDe(parsed.gps), date: parsed.date, noGps: false }, undefined];
  } catch {
    return [null, 'No pude leer el archivo original.'];
  }
}

/** Pide los permisos de fotos y de ubicación de multimedia. Falso si Android no los dio (por ejemplo, negados antes con «no volver a preguntar»: entonces ni muestra el diálogo). */
export const pedirPermisoUbicacion = (): Promise<boolean> => requestMediaLocationPermission().catch(() => false);

/**
 * Elige una o varias fotos y devuelve TODAS las elegidas: las que tienen GPS y las que no (`noGps: true`),
 * para que la tarjeta «Esta foto no trae ubicación» ofrezca deducirla con geo-sleuth.
 */
export async function pickAllPhotoLocations(): Promise<{ items: PhotoPickItem[]; canceled: boolean }> {
  // P116: los permisos se piden ANTES de elegir (después, Android ya había entregado la copia sin ubicación).
  await requestMediaLocationPermission().catch(() => false);
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    exif: true,
    // Sin recomprimir: al 10 % la foto quedaba pixelada y no servía para deducir el lugar por sus pistas.
    quality: 1,
    allowsMultipleSelection: true,
  });
  if (result.canceled || !result.assets.length) return { items: [], canceled: !!result.canceled };
  const items: PhotoPickItem[] = [];
  for (const asset of result.assets) {
    const item = await itemDesdeExif(asset.uri, asset.exif);
    if (!item.noGps) {
      items.push(item);
      continue;
    }
    const [recuperada, why] = await buscarGps(asset.uri, asset.fileName);
    items.push(recuperada ?? (why ? { ...item, why } : item));
  }
  return { items, canceled: false };
}

/**
 * Elegir desde «Archivos» (el selector de documentos de Android): entrega la dirección real de la foto en la galería, de la que
 * se saca su id y se lee el original, con ubicación. El selector de fotos la borra de la copia que entrega.
 */
export async function pickAllFromFiles(): Promise<{ items: PhotoPickItem[]; canceled: boolean }> {
  const result = await DocumentPicker.getDocumentAsync({ type: 'image/*', multiple: true, copyToCacheDirectory: false });
  if (result.canceled || !result.assets.length) return { items: [], canceled: true };
  await requestMediaLocationPermission().catch(() => false);
  const items: PhotoPickItem[] = [];
  for (const asset of result.assets) {
    const [item, why] = await buscarGps(asset.uri, asset.name);
    items.push(item ?? { uri: asset.uri, gps: null, near: [], date: null, noGps: true, ...(why ? { why } : {}) });
  }
  return { items, canceled: false };
}

export async function pickPhotoLocations(): Promise<PhotoLocationResult[]> {
  const { items } = await pickAllPhotoLocations();
  return items.filter((it): it is PhotoPickItem & { gps: PhotoGps } => it.gps != null).map((it) => ({ gps: it.gps, near: it.near, date: it.date, uri: it.uri }));
}

// Mantener compatibilidad con la función original (una sola foto).
export async function pickPhotoLocation(): Promise<PhotoLocationResult | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    exif: true,
    quality: 0.1,
  });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  if (!asset.exif) return null;

  const gps = extractGps(asset.exif);
  if (!gps) return null;

  let near: NearPlace[] = [];
  try {
    near = JSON.parse(await nearestPlaces(gps.lat, gps.lon, 3)) as NearPlace[];
  } catch {
    // Sin localidades cargadas.
  }

  return { gps, near, date: extractDate(asset.exif), uri: asset.uri };
}

export function formatLocation(r: PhotoLocationResult): string {
  const parts: string[] = [];
  if (r.near.length > 0) {
    const p = r.near[0]!;
    parts.push(`📍 ${p.name} (${p.cc}) — ${p.km.toFixed(1)} km ${p.dir}`);
    for (const n of r.near.slice(1)) {
      parts.push(`   ${n.name} (${n.cc}) — ${n.km.toFixed(1)} km ${n.dir}`);
    }
  }
  parts.push(`🌐 ${r.gps.lat.toFixed(6)}, ${r.gps.lon.toFixed(6)}`);
  if (r.date) parts.push(`📅 ${r.date}`);
  return parts.join('\n');
}

export function mapsUrl(gps: PhotoGps): string {
  return `geo:${gps.lat},${gps.lon}?q=${gps.lat},${gps.lon}`;
}
