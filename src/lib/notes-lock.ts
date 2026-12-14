/**
 * Bloqueo de las notas con PIN de 4 a 6 dígitos y huella (como el de Open Keep). Solo guarda el PIN con sal y repetido en el almacén seguro del
 * teléfono, nunca el PIN mismo. Las notas ya viven en la base cifrada; esto cierra la pantalla de notas a quien tenga el teléfono desbloqueado.
 */
import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const KEY = 'notas-pin';
const ROUNDS = 1000;

export { relock, remaining, validPin, waitMs } from './notes-lock-rules';
import { validPin } from './notes-lock-rules';

async function digest(pin: string, salt: string): Promise<string> {
  let h = `${salt}:${pin}`;
  for (let i = 0; i < ROUNDS; i++) h = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${h}:${salt}`);
  return h;
}

export async function setPin(pin: string): Promise<void> {
  if (!validPin(pin)) throw new Error('El PIN debe tener de 4 a 6 dígitos.');
  const salt = Array.from(await Crypto.getRandomBytesAsync(16), (b) => b.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(KEY, JSON.stringify({ salt, hash: await digest(pin, salt) }));
}

export async function checkPin(pin: string): Promise<boolean> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    if (!raw) return false;
    const { salt, hash } = JSON.parse(raw) as { salt: string; hash: string };
    return (await digest(pin, salt)) === hash;
  } catch {
    return false;
  }
}

export const clearPin = (): Promise<void> => SecureStore.deleteItemAsync(KEY);

/** ¿El teléfono tiene huella o rostro registrados? */
export async function biometricAvailable(): Promise<boolean> {
  try {
    return (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
  } catch {
    return false;
  }
}

/** Pide la huella o el rostro. Con `deviceFallback`, también acepta el patrón o la clave del teléfono (para «olvidé mi PIN»). */
export async function authenticate(message: string, deviceFallback = false): Promise<boolean> {
  try {
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: message, cancelLabel: 'Cancelar', disableDeviceFallback: !deviceFallback });
    return r.success;
  } catch {
    return false;
  }
}

/** ¿El teléfono tiene algún bloqueo de pantalla (huella, rostro, PIN, patrón o clave)? Sin ninguno no hay con qué pedir el pase. */
export async function hasDeviceSecurity(): Promise<boolean> {
  try {
    return (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE;
  } catch {
    return false;
  }
}
