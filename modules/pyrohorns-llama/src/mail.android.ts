/** «Pagos del mes» (P102): el correo entero y abrir un adjunto (ver PyroHornsMailModule.kt). */
import { requireNativeModule } from 'expo';

const native = requireNativeModule<{
  bankMailFetch(host: string, user: string, password: string, messageId: string, uid: number): Promise<string>;
  viewFile(path: string, mime: string): Promise<void>;
}>('PyroHornsMail');

/** Un correo entero, buscado por su Message-ID (o por su número si no lo tiene). */
export const bankMailFetch = async (host: string, user: string, password: string, messageId: string, uid: number): Promise<{ uid: number; date: number; raw: string }> =>
  JSON.parse(await native.bankMailFetch(host, user, password, messageId, uid)) as { uid: number; date: number; raw: string };

/** Abre un archivo de la caché de la app con la app que corresponda (visor de PDF, galería…). */
export const viewFile = (path: string, mime: string): Promise<void> => native.viewFile(path, mime);
