import { router } from 'expo-router';
import { Linking } from 'react-native';
import { Alert } from '@/components/dialog';
import { RUSTDESK_FDROID_URL, RUSTDESK_PLAY_URL, remoteHost, rustdeskLink } from '@/data/my-pc';
import { useSettings } from '@/store/settings';

/**
 * P064: «Ver la pantalla del PC». Abre la app oficial de RustDesk ya conectando a la dirección del PC (la de Tailscale del paso 3 de Mi PC,
 * o la escrita en el paso 5). PyroHorns no lleva nada de RustDesk: solo abre su enlace `rustdesk://`.
 */

/** La dirección guardada para RustDesk, o null si aún no hay ninguna. */
export function direccionPantallaPc(): string | null {
  const s = useSettings.getState();
  return remoteHost(s.myPcRemoteHost, s.myPcTargets);
}

/** ¿Está RustDesk en el teléfono? (el manifiesto declara el esquema `rustdesk` en `<queries>` para poder preguntarlo). */
export async function rustdeskInstalado(): Promise<boolean> {
  try {
    return await Linking.canOpenURL('rustdesk://');
  } catch {
    return false;
  }
}

/** Ofrece instalar RustDesk desde F-Droid o Play Store. */
export function ofrecerInstalarRustdesk(): void {
  Alert.alert('Falta RustDesk en el teléfono', 'Instala la app oficial de RustDesk (gratis y de código abierto) y vuelve a intentarlo.', [
    { text: 'F-Droid', onPress: () => void Linking.openURL(RUSTDESK_FDROID_URL) },
    { text: 'Play Store', onPress: () => void Linking.openURL(RUSTDESK_PLAY_URL) },
    { text: 'Cancelar', style: 'cancel' },
  ]);
}

/** Abre RustDesk conectando al PC. Sin dirección guardada lleva a Mi PC; sin RustDesk, ofrece instalarlo. */
export async function abrirPantallaPc(): Promise<void> {
  const host = direccionPantallaPc();
  if (!host) {
    Alert.alert('Falta la dirección del PC', 'En Mi PC, paso 5, escribe la dirección de Tailscale de tu computador (empieza por 100…).', [
      { text: 'Ir a Mi PC', onPress: () => router.push('/mi-pc') },
      { text: 'Cancelar', style: 'cancel' },
    ]);
    return;
  }
  try {
    await Linking.openURL(rustdeskLink(host));
  } catch {
    ofrecerInstalarRustdesk();
  }
}
