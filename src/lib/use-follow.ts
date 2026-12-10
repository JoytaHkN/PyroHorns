import { useCallback, useRef, useState } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { isNearBottom } from './scroll-follow';

type ScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;

/** `following` dice si hay que bajar al llegar texto; `away`, si conviene ofrecer «Ir al final». */
export function useFollow() {
  const following = useRef(true);
  const [away, setAway] = useState(false);
  const settle = useCallback((e: ScrollEvent) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    following.current = isNearBottom(contentOffset.y, layoutMeasurement.height, contentSize.height);
    setAway(!following.current);
  }, []);
  const scrollProps = {
    // Mientras el dedo está puesto no se mueve nada.
    onScrollBeginDrag: () => {
      following.current = false;
    },
    // Si el gesto deja impulso, se decide cuando se detiene.
    onScrollEndDrag: (e: ScrollEvent) => {
      if (Math.abs(e.nativeEvent.velocity?.y ?? 0) < 0.1) settle(e);
    },
    onMomentumScrollEnd: settle,
  };
  const resume = useCallback(() => {
    following.current = true;
    setAway(false);
  }, []);
  return { following, away, resume, scrollProps };
}
