/**
 * El pase de la app: nada más abrirla se pide la huella; con ella se entra (decidido el 2026-12-25: antes esperaba a que terminara la
 * intro, hasta unos 12 s con un modelo local). La intro y la carga del modelo del chat siguen por detrás, tapadas por el pase.
 * Cubre cualquier pantalla, también las que abre un aviso.
 * Si el teléfono no tiene bloqueo de pantalla, no se pide nada.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { authenticate, hasDeviceSecurity } from '@/lib/notes-lock';
import { relocks, useAppGate, useAppLock } from '@/store/app-lock';
import { usePalette } from '@/theme/use-palette';
import { Aurora } from './glass';
import { Mascot } from './mascot';
import { T } from './text';

export function AppLockGate() {
  const enabled = useAppLock((s) => s.enabled);
  const unlocked = useAppGate((s) => s.unlocked);
  const [secure, setSecure] = useState<boolean | null>(null);
  // El ajuste se lee del almacenamiento (asíncrono): hasta entonces `enabled` es el valor por defecto y no sirve para decidir.
  const [hydrated, setHydrated] = useState(() => useAppLock.persist.hasHydrated());
  useEffect(() => {
    if (useAppLock.persist.hasHydrated()) setHydrated(true);
    return useAppLock.persist.onFinishHydration(() => setHydrated(true));
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void hasDeviceSecurity().then(setSecure);
  }, []);
  // Al volver a la app tras un rato fuera, se pide otra vez.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = AppState.addEventListener('change', (state) => {
      const gate = useAppGate.getState();
      if (state !== 'active') gate.set({ leftAt: gate.leftAt || Date.now() });
      else {
        if (relocks(useAppLock.getState().after, gate.leftAt, Date.now())) gate.set({ unlocked: false });
        gate.set({ leftAt: 0 });
      }
    });
    return () => sub.remove();
  }, []);

  // Avisa al resto de la app de que el pase ya no estorba (los diálogos de la primera vez esperan a esto, para no pisar la huella).
  const open = Platform.OS !== 'android' || (hydrated && (!enabled || secure === false || unlocked));
  useEffect(() => {
    if (open) useAppGate.getState().set({ passed: true });
  }, [open]);

  if (Platform.OS !== 'android') return null;
  if (!hydrated) return <Cover />;
  if (!enabled || unlocked || secure === false) return null;
  if (secure === null) return <Cover />;
  return <Locked />;
}

/** Tapa lo que haya debajo mientras se comprueba si el teléfono tiene bloqueo. */
function Cover() {
  const pal = usePalette();
  return <View pointerEvents="auto" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: pal.bg }} />;
}

function Locked() {
  const pal = usePalette();
  const [busy, setBusy] = useState(false);
  const asked = useRef(false);
  const ask = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    // La clave del teléfono también vale: así nunca te quedas fuera si la huella no te reconoce.
    const ok = await authenticate('Entrar a PyroHorns', true);
    setBusy(false);
    if (ok) useAppGate.getState().set({ unlocked: true, leftAt: 0 });
  }, [busy]);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void ask();
  }, [ask]);

  return (
    <Animated.View entering={FadeIn.duration(180)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: pal.bg }}>
      <Aurora />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }}>
        <Mascot size={120} />
        <T weight="semibold" size={20}>PyroHorns</T>
        <T size={13} tone="muted">Usa tu huella para entrar</T>
        <Pressable hitSlop={8} onPress={() => void ask()} accessibilityRole="button" accessibilityLabel="Usar la huella" style={{ paddingHorizontal: 22, paddingVertical: 12, borderRadius: 999, backgroundColor: pal.ink }}>
          <T weight="semibold" style={{ color: pal.bg }}>{busy ? 'Esperando…' : '🔓 Usar huella'}</T>
        </Pressable>
      </View>
    </Animated.View>
  );
}
