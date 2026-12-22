/** Alto que ocupa el aviso de descargas de arriba: las pantallas lo reservan para que no tape su título. */
import { create } from 'zustand';

export const useBannerSpace = create<{ height: number; set: (height: number) => void }>()((set) => ({ height: 0, set: (height) => set((s) => (Math.abs(s.height - height) < 1 ? s : { height })) }));
