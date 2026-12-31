import { csvSensor, magnitudVectorial, MAX_MUESTRAS_SENSOR, nombreCsvSensor } from '@/lib/sensores';
import { check, done } from './helpers';

check(magnitudVectorial(0, 0, 9.80665) === 9.80665, 'magnitud de un vector sobre un eje');
check(Math.abs(magnitudVectorial(3, 4, 12) - 13) < 1e-10, 'magnitud de un vector 3D');
check(MAX_MUESTRAS_SENSOR === 300, 'la pantalla conserva un historial acotado');

const csv = csvSensor([
  { at: 1_700_000_000_000, x: 1.25, y: -2, z: 3, value: 4.25 },
  { at: 1_700_000_000_100, value: -32.5 },
], 'm/s²');
check(csv.startsWith('timestamp_ms,x,y,z,valor,unidad\n'), 'CSV con cabecera explícita');
check(csv.includes('1700000000000,1.25,-2,3,4.25,m/s²'), 'CSV guarda ejes, magnitud y unidad');
check(csv.includes('1700000000100,,,,-32.5,m/s²'), 'CSV mantiene columnas estables para medición escalar');
check(csv.split('\n').length === 4, 'CSV termina con salto de línea y dos filas');
check(nombreCsvSensor('sonometro', Date.UTC(2026, 0, 2)).startsWith('pyrohorns-sonometro-2026-01-02T'), 'nombre de CSV incluye sensor y fecha');

done();
