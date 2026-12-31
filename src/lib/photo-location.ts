/**
 * Ubicación de una fotografía: extrae coordenadas GPS del EXIF y busca la localidad
 * más cercana en la base de GeoNames del teléfono (sin internet).
 */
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
  try {
    const parsed = gpsDesdeJson(await photoGps(fileName ?? '', uri));
    if (!parsed) return null;
    return { uri, gps: parsed.gps, near: await nearDe(parsed.gps), date: parsed.date, noGps: false };
  } catch {
    return null;
  }
}

/**
 * Elige una o varias fotos y devuelve TODAS las elegidas: las que tienen GPS y las que no (`noGps: true`),
 * para que la tarjeta «Esta foto no trae ubicación» ofrezca deducirla con geo-sleuth.
 */
export async function pickAllPhotoLocations(): Promise<{ items: PhotoPickItem[]; canceled: boolean }> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    exif: true,
    quality: 0.1,
    allowsMultipleSelection: true,
  });
  if (result.canceled || !result.assets.length) return { items: [], canceled: !!result.canceled };
  // P073: el selector borra la ubicación de la copia; con este permiso se puede leer el GPS del archivo original.
  await requestMediaLocationPermission().catch(() => false);
  const items: PhotoPickItem[] = [];
  for (const asset of result.assets) {
    const item = await itemDesdeExif(asset.uri, asset.exif);
    items.push(item.noGps ? ((await recuperarGps(asset.uri, asset.fileName)) ?? item) : item);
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
