/** Escribir la copia de Finanzas en una carpeta elegida: a mano, o sola una vez al día. */
import { Directory, File } from 'expo-file-system';
import { BACKUP_FILE, toBackup } from '@/lib/respaldo';
import { diag } from '@/lib/diag-log';
import { dayTitle } from '@/lib/note-tools';
import { useChat } from '@/store/chat';
import { useFinanzas } from '@/store/finanzas';

/** Escribe `text` en `name` dentro de la carpeta, reemplazando el archivo si ya estaba (así queda siempre uno solo). */
export async function writeInFolder(folderUri: string, name: string, text: string, mime = 'application/json'): Promise<void> {
  const folder = new Directory(folderUri);
  const old = folder.list().find((x): x is File => x instanceof File && x.name === name);
  if (old) old.write(text);
  else folder.createFile(name, mime).write(text);
}

/** La copia diaria: si está activada, hay carpeta y hoy aún no se hizo. Devuelve si escribió. */
export async function runAutoBackup(): Promise<boolean> {
  const f = useFinanzas.getState();
  const today = dayTitle(new Date());
  const records = useChat.getState().money;
  if (!f.autoBackup || !f.backupFolder || f.lastBackup === today || !records.length) return false;
  try {
    await writeInFolder(f.backupFolder, BACKUP_FILE, toBackup(records, f.customCategories));
    f.set({ lastBackup: today });
    diag('finanzas', 'copia_diaria', { registros: records.length });
    return true;
  } catch (e) {
    diag('finanzas', 'copia_diaria_fallo', { error: e instanceof Error ? e.name : 'desconocido' });
    return false;
  }
}
