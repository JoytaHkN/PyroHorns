/** La puerta de las notas: si hay bloqueo, pide el PIN (o la huella) antes de mostrar nada. Vuelve a pedirlo si sales de la app más de 30 s. */
import { useEffect, useState, type ReactNode } from 'react';
import { AppState, Pressable, TextInput, View } from 'react-native';
import { Alert } from '@/components/dialog';
import { T } from '@/components/text';
import { authenticate, biometricAvailable, checkPin, clearPin, relock, remaining, validPin } from '@/lib/notes-lock';
import { useNotesGate, useNotesLock } from '@/store/notes-lock';
import { fonts } from '@/theme/tokens';
import { usePalette } from '@/theme/use-palette';

export function NotesGate({ children }: { children: ReactNode }) {
  const enabled = useNotesLock((s) => s.enabled);
  const unlocked = useNotesGate((s) => s.unlocked);
  useEffect(() => {
    // Al salir de la app se anota cuándo; al volver, si pasó mucho, se bloquea otra vez.
    const sub = AppState.addEventListener('change', (state) => {
      const gate = useNotesGate.getState();
      if (state !== 'active') gate.set({ leftAt: Date.now() });
      else if (relock(gate.leftAt, Date.now())) gate.set({ unlocked: false, leftAt: 0 });
    });
    return () => sub.remove();
  }, []);
  if (enabled && !unlocked) return <LockScreen />;
  return <>{children}</>;
}

function LockScreen() {
  const pal = usePalette();
  const lock = useNotesLock();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const wait = remaining(lock.failures, lock.lastFail, now);
  useEffect(() => {
    if (!wait) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [wait]);

  const open = () => useNotesGate.getState().set({ unlocked: true, leftAt: 0 });
  const bio = async () => {
    if ((await biometricAvailable()) && (await authenticate('Desbloquear tus notas'))) {
      useNotesLock.getState().set({ failures: 0 });
      open();
    }
  };
  // Con huella activada, se ofrece apenas se abre la pantalla.
  useEffect(() => {
    if (lock.biometric) void bio();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const unlock = async () => {
    if (wait || !validPin(pin)) return;
    if (await checkPin(pin)) {
      lock.set({ failures: 0 });
      open();
      return;
    }
    const failures = lock.failures + 1;
    lock.set({ failures, lastFail: Date.now() });
    setNow(Date.now());
    setPin('');
    setError('PIN incorrecto.');
  };
  const forgot = () =>
    Alert.alert('¿Olvidaste el PIN?', 'Para quitar el bloqueo hay que confirmar que eres tú con la huella o la clave de tu teléfono. Tus notas no se borran.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Quitar el bloqueo',
        onPress: () =>
          void authenticate('Quitar el bloqueo de las notas', true).then(async (ok) => {
            if (!ok) return;
            await clearPin();
            lock.set({ enabled: false, biometric: false, failures: 0 });
            open();
          }),
      },
    ]);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14, backgroundColor: pal.bg }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: pal.surface2, alignItems: 'center', justifyContent: 'center' }}>
        <T size={34}>💡</T>
      </View>
      <T weight="semibold" size={22}>Notas bloqueadas</T>
      <T size={13} tone="muted">Escribe tu PIN de 4 a 6 dígitos</T>
      <TextInput
        value={pin}
        onChangeText={(t) => (setPin(t.replace(/\D/g, '').slice(0, 6)), setError(''))}
        onSubmitEditing={() => void unlock()}
        keyboardType="number-pad"
        secureTextEntry
        autoComplete="off"
        importantForAutofill="no"
        placeholder="PIN"
        placeholderTextColor={pal.muted}
        accessibilityLabel="PIN"
        style={{ width: 220, textAlign: 'center', borderWidth: 2, borderColor: pal.ink, borderRadius: 14, paddingVertical: 12, color: pal.text, fontFamily: fonts.ui, fontSize: 22, letterSpacing: 6 }}
      />
      {error || wait ? <T size={12} style={{ color: pal.ink }}>{wait ? `Demasiados intentos. Espera ${Math.ceil(wait / 1000)} s.` : error}</T> : null}
      <Pressable hitSlop={8} onPress={() => void unlock()} disabled={!validPin(pin) || wait > 0} accessibilityRole="button" style={{ width: 220, borderRadius: 14, paddingVertical: 12, alignItems: 'center', backgroundColor: validPin(pin) && !wait ? pal.ink : pal.surface2 }}>
        <T weight="semibold" style={{ color: validPin(pin) && !wait ? pal.bg : pal.muted }}>Desbloquear</T>
      </Pressable>
      {lock.biometric ? (
        <Pressable onPress={() => void bio()} accessibilityRole="button" accessibilityLabel="Usar la huella" hitSlop={8}>
          <T>🔓 Usar huella</T>
        </Pressable>
      ) : null}
      <Pressable onPress={forgot} accessibilityRole="button" hitSlop={8}>
        <T size={12} tone="muted">¿Olvidaste el PIN?</T>
      </Pressable>
    </View>
  );
}
