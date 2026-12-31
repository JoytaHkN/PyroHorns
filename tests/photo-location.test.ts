import { check, done } from './helpers';
import type { PhotoLocationResult } from '@/lib/photo-location';
import { formatLocation, gpsDesdeJson, mapsUrl } from '@/lib/photo-location';

const r1: PhotoLocationResult = {
  gps: { lat: 19.4326, lon: -99.1332 },
  near: [{ name: 'Ciudad de México', cc: 'MX', km: 1.2, dir: 'N' }],
  date: '2024-03-15 14:30:00',
  uri: '',
};
const out1 = formatLocation(r1);
check(out1.includes('Ciudad de México'), 'incluye el nombre de la localidad');
check(out1.includes('MX'), 'incluye el código de país');
check(out1.includes('1.2 km N'), 'incluye distancia y dirección');
check(out1.includes('19.432600'), 'incluye coordenadas');
check(out1.includes('2024-03-15'), 'incluye la fecha');

const r2: PhotoLocationResult = {
  gps: { lat: -34.6037, lon: -58.3816 },
  near: [],
  date: null,
  uri: '',
};
const out2 = formatLocation(r2);
check(out2.includes('-34.603700'), 'sin localidades muestra coordenadas');
check(out2.includes('-34.603700'), 'incluye latitud negativa');

const r3: PhotoLocationResult = {
  gps: { lat: 40.4168, lon: -3.7038 },
  near: [
    { name: 'Madrid', cc: 'ES', km: 0.5, dir: 'N' },
    { name: 'Getafe', cc: 'ES', km: 12, dir: 'S' },
  ],
  date: null,
  uri: '',
};
const out3 = formatLocation(r3);
check(out3.includes('Madrid'), 'muestra la localidad principal');
check(out3.includes('Getafe'), 'muestra localidades cercanas');

const url = mapsUrl({ lat: 19.4326, lon: -99.1332 });
check(url.startsWith('geo:'), 'mapsUrl genera URI geo:');
check(url.includes('19.4326'), 'mapsUrl incluye latitud');
check(url.includes('-99.1332'), 'mapsUrl incluye longitud');

// P073: el GPS leído del archivo original (JSON del módulo nativo).
const g1 = gpsDesdeJson('{"lat":-33.45,"lon":-70.66,"date":"2026:12:31 12:44:00"}');
check(g1?.gps.lat === -33.45 && g1?.gps.lon === -70.66, 'lee lat/lon del JSON nativo');
check(g1?.date === '2026-12-31 12:44:00', 'reformatea la fecha del EXIF (YYYY:MM:DD → YYYY-MM-DD)');
const g2 = gpsDesdeJson('{"lat":40.4,"lon":-3.7}');
check(g2?.date === null, 'sin fecha devuelve null');
check(gpsDesdeJson('') === null, 'cadena vacía (sin GPS) → null');
check(gpsDesdeJson('{"lat":0,"lon":0}') === null, '0,0 no se toma por ubicación');
check(gpsDesdeJson('no es json') === null, 'texto inválido → null');
check(gpsDesdeJson('{"lon":-70}') === null, 'falta la latitud → null');

done();
