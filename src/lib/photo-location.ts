/**
 * Ubicación de una fotografía: extrae coordenadas GPS del EXIF y busca la localidad
 * más cercana en la base de GeoNames del teléfono (sin internet).
 */
import * as ImagePicker from 'expo-image-picker';
import { nearestPlaces } from '@pyrohorns/llama';
import type { NearPlace } from './place-text';

export interface PhotoGps {
  lat: number;
  lon: number;
}

export interface PhotoLocationResult {
  gps: PhotoGps;
  near: NearPlace[];
  date: string | null;
}

function dmsToDecimal(dms: number[], ref: string): number | null {
  if (!dms || dms.length < 3) return null;
  const [d, m, s] = dms as [number, number, number];
  const decimal = d + m / 60 + s / 3600;
  return ref === 'S' || ref === 'W' ? -decimal : decimal;
}

function extractGps(exif: Record<string, unknown>): PhotoGps | null {
  // Android expo-image-picker devuelve las coordenadas ya como decimales
  // en GPSLatitude/GPSLongitude (número) o como arrays DMS.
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
  // EXIF date: "2024:03:15 14:30:00" → "2024-03-15 14:30:00"
  return raw.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3');
}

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
    // Sin localidades cargadas: devuelve solo las coordenadas.
  }

  return { gps, near, date: extractDate(asset.exif) };
}

export function formatLocation(r: PhotoLocationResult): string {
  const parts: string[] = [];
  if (r.near.length > 0) {
    const p = r.near[0]!;
    parts.push(`📍 ${p.name} (${p.cc})`);
    if (r.near.length > 1) {
      parts.push(`   Cerca de: ${r.near.slice(1).map((n) => n.name).join(', ')}`);
    }
  } else {
    parts.push(`📍 Coordenadas: ${r.gps.lat.toFixed(6)}, ${r.gps.lon.toFixed(6)}`);
  }
  parts.push(`🌐 ${r.gps.lat.toFixed(6)}, ${r.gps.lon.toFixed(6)}`);
  if (r.date) parts.push(`📅 ${r.date}`);
  return parts.join('\n');
}
