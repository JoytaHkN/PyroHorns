/** Escribir la copia de Finanzas en una carpeta elegida: a mano, o sola una vez al día. */
import { Directory, File } from 'expo-file-system';
import { BACKUP_FILE, toBackup } from '@/lib/respaldo';
import { diag } from '@/lib/diag-log';
import { dayTitle } from '@/lib/note-tools';
import { useChat } from '@/store/chat';
import { useFinanzas } from '@/store/finanzas';

/** Escribe `text` en `name` dentro de la carpeta. Crea un archivo nuevo y luego borra el viejo para no perder la copia anterior si falla a mitad. */
export async function writeInFolder(folderUri: string, name: string, text: string, mime = 'application/json'): Promise<void> {
  const folder = new Directory(folderUri);
  const existing = folder.list();
  const old = existing.find((x): x is File => x instanceof File && x.name === name);
  if (old) {
    const tmpName = `${name}.bak`;
    const bak = existing.find((x): x is File => x instanceof File && x.name === tmpName);
    if (bak) bak.delete();
    const bakFile = folder.createFile(tmpName, mime);
    // Cada paso espera al anterior (`write` es asíncrona): antes la copia de seguridad se borraba sin haberse escrito.
    await bakFile.write(await old.text());
    await old.write(text);
    bakFile.delete();
  } else {
    await folder.createFile(name, mime).write(text);
  }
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
