import * as SecureStore from 'expo-secure-store';

const NAME = 'pyrohorns-metodo-proxy';

export const getProxyKey = () => SecureStore.getItemAsync(NAME);
export const saveProxyKey = (key: string) => SecureStore.setItemAsync(NAME, key.trim());
const OC = 'pyrohorns-metodo-opencode';
export const getOpencodeKey = () => SecureStore.getItemAsync(OC);
export const saveOpencodeKey = (key: string) => SecureStore.setItemAsync(OC, key.trim());
export const deleteOpencodeKey = () => SecureStore.deleteItemAsync(OC);
export const deleteProxyKey = () => SecureStore.deleteItemAsync(NAME);
