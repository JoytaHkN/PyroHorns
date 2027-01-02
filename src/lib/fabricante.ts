/** Fabricante del equipo (P116): las instrucciones de Huawei/EMUI solo se muestran en un Huawei u Honor. */
import { Platform } from 'react-native';

export function esHuaweiTexto(brand: unknown, manufacturer: unknown): boolean {
  const t = `${String(brand ?? '')} ${String(manufacturer ?? '')}`.toLowerCase();
  return /huawei|honor/.test(t);
}

export function esHuawei(): boolean {
  if (Platform.OS !== 'android') return false;
  const c = Platform.constants as { Brand?: string; Manufacturer?: string } | undefined;
  return esHuaweiTexto(c?.Brand, c?.Manufacturer);
}
