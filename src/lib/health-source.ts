/**
 * Lee el último export de Gadgetbridge de la carpeta elegida. Se trabaja sobre una copia que se borra al terminar: los datos
 * de salud no se guardan en la app.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { deleteDatabaseAsync, openDatabaseAsync } from 'expo-sqlite';
import type { SqlValue } from '@/db/sql';
import { pickExport, readHealth, type HealthDay } from './health';

const COPY = 'salud-gadgetbridge.db';

export async function loadHealth(folder: string, days = 30): Promise<{ days: HealthDay[]; exported: number }> {
  const files = new Directory(folder)
    .list()
    .filter((item): item is File => item instanceof File)
    .map((file) => ({ file, name: file.name, modified: file.modificationTime ?? 0 }));
  const found = pickExport(files);
  if (!found) throw new Error('En esa carpeta no está el export de Gadgetbridge (un archivo «Gadgetbridge»).');
  const dir = new Directory(Paths.document, 'SQLite');
  dir.create({ intermediates: true, idempotent: true });
  const copy = new File(dir, COPY);
  // Copia nativa: una base grande no pasa por la memoria de la app.
  await found.file.copy(copy, { overwrite: true });
  try {
    const db = await openDatabaseAsync(COPY, { useNewConnection: true });
    try {
      const since = Math.floor(Date.now() / 1000) - days * 86400;
      return { days: await readHealth({ all: <T>(sql: string, params: SqlValue[] = []) => db.getAllAsync<T>(sql, params) }, since), exported: found.modified };
    } finally {
      await db.closeAsync();
    }
  } finally {
    await deleteDatabaseAsync(COPY).catch(() => {});
  }
}
