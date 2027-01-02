import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, type View } from 'react-native';

/**
 * Red de seguridad para el cuadro de escribir (P124): el esquivador de teclado mide su posición aparte y, si esa medida
 * llega vieja (por ejemplo al aparecer o quitarse el aviso de arriba con el teclado abierto), el cuadro queda debajo del
 * teclado. Aquí no se calcula nada: cuando el teclado ya terminó de abrirse se mira cuánto de la caja queda por debajo
 * de su borde superior y se sube justo eso. Si el esquivador acertó, `extra` es 0 y no cambia nada.
 */
export function useSinTapar() {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [extra, setExtra] = useState(0);
  const tecladoY = useRef<number | null>(null);
  const turno = useRef(0);

  const medir = useCallback(() => {
    const y0 = tecladoY.current;
    if (y0 == null) return;
    const id = ++turno.current;
    ref.current?.measureInWindow((_x, y, _w, h) => {
      if (id !== turno.current || tecladoY.current == null || !(h > 0)) return; // una medida más nueva manda
      const tapado = Math.max(0, Math.round(y + h - tecladoY.current));
      setExtra((antes) => (Math.abs(antes - tapado) >= 2 ? tapado : antes));
    });
  }, []);

  useEffect(() => {
    const mostrar = Keyboard.addListener('keyboardDidShow', (e) => {
      tecladoY.current = e.endCoordinates.screenY;
      setTimeout(medir, 80); // tras la animación del esquivador
      setTimeout(medir, 500); // y otra vez por si el aviso de arriba cambió mientras tanto
    });
    const ocultar = Keyboard.addListener('keyboardDidHide', () => {
      tecladoY.current = null;
      turno.current++;
      setExtra(0);
    });
    return () => {
      mostrar.remove();
      ocultar.remove();
    };
  }, [medir]);

  return { ref, extra, onLayout: medir };
}
