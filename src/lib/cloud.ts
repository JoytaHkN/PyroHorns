/** Conexión del agente en la nube con la app: streaming de Expo y claves en el almacén seguro de Android (S5-B). */
import { fetch as expoFetch } from 'expo/fetch';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { CloudProviderId } from '@/data/models';
import { createCloudProvider, type CloudFetch } from '@/providers/cloud';
import { setCloudProvider } from './engine';
import { cuentaDe, keyFromRun, OPENROUTER_TERMINAL_FILE } from '@/lib/cuentas-dobles';
import { useSettings } from '@/store/settings';
import { linuxRun, linuxState } from '@pyrohorns/llama/src/terminal';

const keyName = (p: CloudProviderId) => `pyrohorns-cloud-${p}`;

/** En el visor web no hay almacén seguro: la nube queda para la app de Android. */
export const cloudAvailable = Platform.OS !== 'web';

export const getCloudKey = (p: CloudProviderId) => SecureStore.getItemAsync(keyName(p));
export const saveCloudKey = (p: CloudProviderId, key: string) => SecureStore.setItemAsync(keyName(p), key.trim());
export const deleteCloudKey = (p: CloudProviderId) => SecureStore.deleteItemAsync(keyName(p));

/**
 * La llave que usan el chat y los agentes: la del almacén cifrado o, si para OpenRouter se eligió la cuenta de la terminal (spec 002), la
 * de la terminal (en el Debian de la app).
 */
export async function agentCloudKey(p: CloudProviderId): Promise<string | null> {
  if (p !== 'openrouter' || cuentaDe(useSettings.getState().cuentaAgente, 'openrouter') !== 'terminal') return getCloudKey(p);
  if (!linuxState('debian').installed) return null;
  return keyFromRun(await linuxRun(`cat ${OPENROUTER_TERMINAL_FILE}`, false, 10).catch(() => ''));
}

export function registerCloud() {
  if (cloudAvailable) setCloudProvider(createCloudProvider(expoFetch as unknown as CloudFetch, agentCloudKey));
}
