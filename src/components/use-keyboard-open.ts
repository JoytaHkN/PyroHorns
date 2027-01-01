import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

/** ¿Está el teclado abierto? Lo usan las franjas que van sobre el cuadro de escribir para encogerse y cederle el sitio. */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(Keyboard.isVisible());
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}
