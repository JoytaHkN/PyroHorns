// SMO-1: CredentialVault — fachada de solo lectura sobre expo-secure-store.

import { getCloudKey, cloudAvailable } from '../cloud';
import { CLOUD_COMPANIES } from '../../data/cloud-catalog';

export const credentialVault = {
  async has(providerId: string): Promise<boolean> {
    if (!cloudAvailable) return false;
    const key = await getCloudKey(providerId);
    return key !== null && key.length > 0;
  },

  async get(providerId: string): Promise<string | null> {
    if (!cloudAvailable) return null;
    return getCloudKey(providerId);
  },

  async storedProviders(): Promise<string[]> {
    if (!cloudAvailable) return [];
    const ids: string[] = [];
    for (const c of CLOUD_COMPANIES) {
      const key = await getCloudKey(c.id);
      if (key !== null && key.length > 0) ids.push(c.id);
    }
    return ids;
  },
};
