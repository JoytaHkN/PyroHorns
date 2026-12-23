/** Pruebas del Centro de actividad: store y clasificación de origen. */
import { check, done } from './helpers';

// --- Lógica del store (simulada sin zustand) ---

type ActividadEstado = 'pendiente' | 'ejecutando' | 'completada' | 'error' | 'cancelada';
interface Actividad { id: string; titulo: string; origen: string; estado: ActividadEstado; inicio: number; fin?: number; resultado?: string; }

const MAX = 200;
let items: Actividad[] = [];
let seq = 0;
const uid = () => `act_${Date.now()}_${++seq}`;

const registrar = (titulo: string, origen: string, estado: ActividadEstado = 'ejecutando'): string => {
  const id = uid();
  items = [{ id, titulo, origen, estado, inicio: Date.now() }, ...items].slice(0, MAX);
  return id;
};
const actualizar = (id: string, cambios: Partial<Actividad>) => {
  items = items.map((x) => (x.id === id ? { ...x, ...cambios } : x));
};

// Tests del store
const id1 = registrar('Descargando modelo', 'Descargas');
check(items.length === 1, 'registra una actividad');
check(items[0]!.estado === 'ejecutando', 'estado inicial es ejecutando');

actualizar(id1, { estado: 'completada', fin: Date.now(), resultado: 'OK' });
check(items[0]!.estado === 'completada', 'actualiza el estado');
check(items[0]!.resultado === 'OK', 'guarda el resultado');

items = items.filter((x) => x.id !== id1);
check(items.length === 0, 'elimina una actividad');

for (let i = 0; i < 210; i++) registrar(`Tarea ${i}`, 'Sistema');
check(items.length === MAX, 'respeta el límite máximo de 200');

// Depuración
items = [];
const viejaId = registrar('Vieja', 'Sistema', 'completada');
items = items.map((x) => (x.id === viejaId ? { ...x, inicio: Date.now() - 8 * 24 * 60 * 60 * 1000 } : x));
const nuevaId = registrar('Nueva', 'Sistema', 'completada');
const enCursoId = registrar('En curso', 'Sistema', 'ejecutando');
items = items.map((x) => (x.id === enCursoId ? { ...x, inicio: Date.now() - 8 * 24 * 60 * 60 * 1000 } : x));

const corte = Date.now() - 7 * 24 * 60 * 60 * 1000;
items = items.filter((x) => x.estado === 'ejecutando' || x.inicio > corte).slice(0, MAX);
check(!items.some((x) => x.id === viejaId), 'depura actividades completadas viejas');
check(items.some((x) => x.id === nuevaId), 'conserva actividades recientes');
check(items.some((x) => x.id === enCursoId), 'conserva en ejecución aunque sean viejas');

// --- Clasificación de origen ---

const origenDesdeLabel = (label: string): string => {
  if (label.includes('respuesta') || label.includes('chat')) return 'Chat';
  if (label.includes('Taller') || label.includes('turno')) return 'Taller';
  if (label.includes('voz')) return 'Voz';
  if (label.includes('Descargando')) return 'Descargas';
  if (label.includes('Instalando')) return 'Instalación';
  if (label.includes('materia') || label.includes('material') || label.includes('biblioteca')) return 'Cuadernos';
  if (label.includes('finanzas')) return 'Finanzas';
  if (label.includes('imagen')) return 'Imágenes';
  if (label.includes('modelo')) return 'Modelos';
  if (label.includes('Linux')) return 'Sistema';
  return 'Sistema';
};

check(origenDesdeLabel('Descargando un modelo…') === 'Descargas', 'clasifica descargas');
check(origenDesdeLabel('Importando el modelo…') === 'Modelos', 'clasifica modelos');
check(origenDesdeLabel('Preparando la respuesta…') === 'Chat', 'clasifica chat');
check(origenDesdeLabel('Turno del Taller…') === 'Taller', 'clasifica taller');
check(origenDesdeLabel('Instalando Linux…') === 'Instalación', 'clasifica instalación');
check(origenDesdeLabel('Actualizando tus finanzas…') === 'Finanzas', 'clasifica finanzas');
check(origenDesdeLabel('Descargando la voz…') === 'Voz', 'clasifica voz');
check(origenDesdeLabel('Otra cosa') === 'Sistema', 'por defecto es Sistema');

done();
