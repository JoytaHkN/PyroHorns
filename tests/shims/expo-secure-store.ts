const store = new Map<string, string>();
export function getItemAsync(key: string) { return Promise.resolve(store.get(key) ?? null); }
export function setItemAsync(key: string, value: string) { store.set(key, value); return Promise.resolve(); }
export function deleteItemAsync(key: string) { store.delete(key); return Promise.resolve(); }
