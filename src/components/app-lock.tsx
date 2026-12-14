/**
 * El pase de la app (pedido del 2026-12-14): después de la pantalla de carga se pide la huella; con ella se entra. Mientras tanto el modelo
 * del chat sigue cargando por detrás (la intro lo empieza y nada de aquí lo detiene). Cubre cualquier pantalla, también las que abre un aviso.
 * Si el teléfono no tiene bloqueo de pantalla, no se pide nada.
 */
import { usePathname } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { authenticate, hasDeviceSecurity } from '@/lib/notes-lock';
import { APP_LOCK_GRACE_MS, useAppGate, useAppLock } from '@/store/app-lock';
import { useIncoming } from '@/store/incoming';
import { usePalette } from '@/theme/use-palette';
import { Aurora } from './glass';
import { Mascot } from './mascot';
import { T } from './text';

export function AppLockGate() {
  const enabled = useAppLock((s) => s.enabled);
  const unlocked = useAppGate((s) => s.unlocked);
  const introDone = useIncoming((s) => s.introDone);
  const path = usePathname();
  const [secure, setSecure] = useState<boolean | null>(null);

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
        if (gate.leftAt && Date.now() - gate.leftAt > APP_LOCK_GRACE_MS) gate.set({ unlocked: false });
        gate.set({ leftAt: 0 });
      }
    });
    return () => sub.remove();
  }, []);

  if (Platform.OS !== 'android' || !enabled || unlocked || secure === false) return null;
  // La pantalla de carga se ve primero (está en «/»); cualquier otra pantalla que se abra antes queda cubierta.
  if (path === '/' && !introDone) return null;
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
        <Pressable onPress={() => void ask()} accessibilityRole="button" accessibilityLabel="Usar la huella" style={{ paddingHorizontal: 22, paddingVertical: 12, borderRadius: 999, backgroundColor: pal.ink }}>
          <T weight="semibold" style={{ color: pal.bg }}>{busy ? 'Esperando…' : '🔓 Usar huella'}</T>
        </Pressable>
      </View>
    </Animated.View>
  );
}
