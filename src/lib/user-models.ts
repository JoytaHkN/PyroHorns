/**
 * Los .gguf que dejas en tus carpetas y la app no trae en su lista: se leen sus cabeceras y aparecen solos en Modelos y en el
 * selector del chat. Se vuelve a mirar al abrir esas pantallas.
 */
import { Directory, File, FileMode } from 'expo-file-system';
import { Platform } from 'react-native';
import { LOCAL_MODELS, type LocalModel } from '@/data/models';
import { diag } from '@/lib/diag-log';
import { PREFIX, readGgufInfo, userModel, type GgufInfo } from '@/lib/gguf';
import { searchFolders } from '@/lib/native';

const catalog = new Set(LOCAL_MODELS.map((m) => m.file.toLowerCase()));
/** Cabeceras ya leídas (por ruta y tamaño): releerlas en cada pantalla no aporta. */
const read = new Map<string, GgufInfo | null>();

function header(file: File): GgufInfo | null {
  const key = `${file.uri}:${file.size ?? 0}`;
  if (!read.has(key)) {
    let info: GgufInfo | null = null;
    try {
      const handle = file.open(FileMode.ReadOnly);
      try {
        info = readGgufInfo((offset, length) => {
          handle.offset = offset;
          return handle.readBytesSync(length);
        });
      } finally {
        handle.close();
      }
    } catch {
      info = null;
    }
    read.set(key, info);
  }
  return read.get(key)!;
}

/** Mira las carpetas y deja en la lista de modelos los que haya ahora. */
export function scanUserModels(): number {
  // Fuera de Android no hay carpetas del teléfono: pedirlas dejaba en blanco el selector de modo del escritorio.
  if (Platform.OS === 'web') return 0;
  const found = new Map<string, LocalModel>();
  for (const folder of searchFolders()) {
    let entries: (Directory | File)[] = [];
    try {
      entries = new Directory(`file://${folder}`).list();
    } catch {
      continue;
    }
    for (const entry of entries) {
      const name = entry.name;
      if (!(entry instanceof File) || !/\.gguf$/i.test(name) || catalog.has(name.toLowerCase()) || found.has(name)) continue;
      const info = header(entry);
      const model = info ? userModel(name, entry.size ?? 0, info) : null;
      if (model) found.set(name, model);
    }
  }
  for (let i = LOCAL_MODELS.length - 1; i >= 0; i--) if (LOCAL_MODELS[i]!.id.startsWith(PREFIX)) LOCAL_MODELS.splice(i, 1);
  LOCAL_MODELS.push(...found.values());
  if (found.size) diag('modelo', 'carpeta', { propios: found.size });
  return found.size;
}
