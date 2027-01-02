/**
 * Avisos con el estilo de la app (pedido del 2026-12-10): reemplazan a los cuadros blancos de Android y siguen el tema, el color
 * y el día o la noche. Se usa igual que el `Alert` de React Native, y no tiene el tope de tres botones de Android.
 */
import { useEffect } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { noticeMs, QUICK_NOTICE } from '@/lib/aviso-rapido';
import { amigable, esErrorTecnico } from '@/lib/error-amigable';
import { useScheme } from '@/theme/use-palette';
import { CapaVidrio, FondoProvider, useGlass } from './glass';
import { Pill } from './premium';
import { T } from './text';

export interface DialogButton {
  text?: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

interface Dialog {
  id: number;
  title: string;
  message?: string | undefined;
  buttons: DialogButton[];
  onDismiss?: (() => void) | undefined;
}

let next = 0;
const useDialogs = create<{ queue: Dialog[] }>(() => ({ queue: [] }));
const close = (id: number) => useDialogs.setState((s) => ({ queue: s.queue.filter((d) => d.id !== id) }));

/**
 * Aviso rápido (pedido del 2026-12-30): una franja que se va sola, sin «Aceptar» ni oscurecer la pantalla. Para confirmar lo hecho
 * («Copiado», «Guardado», «Listo»…); los errores y las preguntas siguen en ventana.
 */
interface Notice {
  id: number;
  title: string;
  message?: string | undefined;
}
const useNotice = create<{ notice: Notice | null }>(() => ({ notice: null }));

export const Alert = {
  /** Aviso que se va solo. */
  notice(title: string, message?: string) {
    useNotice.setState({ notice: { id: ++next, title, message } });
  },
  alert(title: string, message?: string, buttons?: DialogButton[], options?: { cancelable?: boolean; onDismiss?: () => void }) {
    // P116: un error nativo («Call to function … Caused by: java…») se dice en español; si solo fue cancelar un selector, no se avisa.
    if (message && !buttons?.length && esErrorTecnico(message)) {
      const a = amigable(message);
      if (a.cancelado) return;
      message = a.texto;
    }
    // Confirmar algo hecho no necesita que se toque «Aceptar».
    // Solo confirmaciones cortas: las que traen instrucciones o advertencias (o esperan al cerrarse) siguen en ventana.
    if (!buttons?.length && !options?.onDismiss && QUICK_NOTICE.has(title) && (!message || message.length <= 80)) return Alert.notice(title, message);
    const dialog = { id: ++next, title, message, buttons: buttons?.length ? buttons : [{ text: 'Aceptar' }], onDismiss: options?.onDismiss };
    useDialogs.setState((s) => ({ queue: [...s.queue, dialog] }));
  },
};

function NoticeHost() {
  const notice = useNotice((s) => s.notice);
  const insets = useSafeAreaInsets();
  const look = useGlass();
  const dark = useScheme() === 'dark';
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => useNotice.setState((s) => (s.notice?.id === notice.id ? { notice: null } : s)), noticeMs(notice.title, notice.message));
    return () => clearTimeout(id);
  }, [notice]);
  if (!notice) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 96, alignItems: 'center', zIndex: 200 }}>
      <Pressable
        onPress={() => useNotice.setState({ notice: null })}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityLabel={notice.message ? `${notice.title}. ${notice.message}` : notice.title}
        style={{ maxWidth: 420, borderRadius: 18, borderWidth: 1, borderColor: look.border, backgroundColor: dark ? '#1B1B22F2' : '#FBF8FAF2', paddingHorizontal: 16, paddingVertical: 10, gap: 2 }}
      >
        <T weight="semibold" size={14}>{`✓ ${notice.title}`}</T>
        {notice.message ? <T size={12} tone="muted" numberOfLines={3}>{notice.message}</T> : null}
      </Pressable>
    </View>
  );
}

/** Se pone una vez en la raíz: muestra los avisos de uno en uno, y los rápidos en su franja. */
export function DialogHost() {
  return (
    <>
      <NoticeHost />
      <DialogWindow />
    </>
  );
}

function DialogWindow() {
  const dialog = useDialogs((s) => s.queue[0]);
  const look = useGlass();
  const dark = useScheme() === 'dark';
  // Con el teclado abierto, la ventana quedaba debajo y sus botones no se veían (probador Grace, letra al 200 %).
  const dialogId = dialog?.id;
  useEffect(() => {
    if (dialogId != null) Keyboard.dismiss();
  }, [dialogId]);
  if (!dialog) return null;
  const press = (button?: DialogButton) => {
    close(dialog.id);
    button?.onPress?.();
  };
  // Tocar fuera o «atrás» equivale a cancelar; sin botón de cancelar y con varias opciones, hay que elegir.
  const dismiss = () => {
    const cancel = dialog.buttons.find((b) => b.style === 'cancel');
    if (cancel || dialog.buttons.length === 1) return press(cancel);
    if (dialog.onDismiss) {
      close(dialog.id);
      dialog.onDismiss();
    }
  };
  const stacked = dialog.buttons.length > 2 || dialog.buttons.some((b) => (b.text?.length ?? 0) > 16);
  const main = [...dialog.buttons].reverse().find((b) => b.style !== 'cancel' && b.style !== 'destructive');
  return (
    <Modal transparent visible animationType="fade" statusBarTranslucent onRequestClose={dismiss}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Pressable onPress={dismiss} accessibilityLabel="Cerrar" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)' }} />
        <View
          accessibilityViewIsModal
          style={{ width: '100%', maxWidth: 420, maxHeight: '86%', borderRadius: 26, overflow: 'hidden', borderWidth: 1, borderColor: look.border, borderTopColor: look.shine, backgroundColor: dark ? '#1B1B22' : '#FBF8FA', padding: 20, gap: 12 }}
        >
          <FondoProvider>
            <CapaVidrio />
          </FondoProvider>
          <T weight="bold" size={18} accessibilityRole="header">{dialog.title}</T>
          {dialog.message ? (
            <ScrollView style={{ flexGrow: 0, flexShrink: 1 }}>
              <T size={14} tone="muted" selectable>{dialog.message}</T>
            </ScrollView>
          ) : null}
          <View style={stacked ? { gap: 8 } : { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
            {dialog.buttons.map((b, i) => (
              <Pill key={i} small label={b.text ?? 'Aceptar'} primary={b === main} danger={b.style === 'destructive'} onPress={() => press(b)} />
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}
