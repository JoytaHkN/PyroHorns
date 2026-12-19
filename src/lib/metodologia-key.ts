import * as SecureStore from 'expo-secure-store';

const NAME = 'pyrohorns-metodo-proxy';

export const getProxyKey = () => SecureStore.getItemAsync(NAME);
export const saveProxyKey = (key: string) => SecureStore.setItemAsync(NAME, key.trim());
export const deleteProxyKey = () => SecureStore.deleteItemAsync(NAME);
