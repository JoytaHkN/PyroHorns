/** P133: elegir una foto de la galería como fondo y guardarla dentro de la app (la ruta del selector se borra sola). */
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

/** Devuelve la ruta de la foto guardada, o null si se canceló. Lanza un error con un texto claro si falla. */
export async function elegirFotoDeFondo(): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85, allowsMultipleSelection: false });
  const foto = r.assets?.[0];
  if (r.canceled || !foto) return null;
  const carpeta = new Directory(Paths.document, 'fondo');
  if (!carpeta.exists) carpeta.create({ intermediates: true });
  // Un nombre nuevo cada vez: así la pantalla recarga la imagen en vez de enseñar la anterior guardada en memoria.
  const destino = new File(carpeta, `fondo-${Date.now()}.jpg`);
  await new File(foto.uri).copy(destino, { overwrite: true });
  // Se borran las fotos de fondo anteriores.
  for (const x of carpeta.list()) {
    if (x instanceof File && x.uri !== destino.uri) {
      try { x.delete(); } catch { /* ya no estaba */ }
    }
  }
  return destino.uri;
}
