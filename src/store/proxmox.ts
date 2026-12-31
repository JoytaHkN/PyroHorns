/**
 * Ajustes NO secretos del panel Proxmox y de la guía «Laboratorio en casa» (P066).
 * El secreto del token NUNCA está aquí: vive en `expo-secure-store` (`src/lib/proxmox-cliente.ts`).
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ObjetivoId, PerfilRamId } from '@/lib/laboratorio-casa';
import { persistStorage } from './storage';

interface ProxmoxAjustes {
  url: string;
  tokenId: string;
  /** URL web del tablero Wazuh accesible desde el teléfono (IP de su segunda tarjeta en casa o Tailscale). */
  urlWazuh: string;
  /** Indica que hay secreto guardado en SecureStore (bandera para la UI, nunca el secreto). */
  tieneToken: boolean;
  ramGb: number;
  perfilRam: PerfilRamId;
  objetivo: ObjetivoId;
  /** Ejercicios «Ejercicio 1/2/3» ya verificados por el usuario. */
  ejerciciosHechos: number[];
  guardarConexion: (p: { url: string; tokenId: string; urlWazuh?: string }) => void;
  marcarToken: (si: boolean) => void;
  setUrlWazuh: (u: string) => void;
  setRamGb: (gb: number) => void;
  setPerfilRam: (p: PerfilRamId) => void;
  setObjetivo: (o: ObjetivoId) => void;
  alternarEjercicio: (id: number) => void;
}

export const useProxmoxAjustes = create<ProxmoxAjustes>()(
  persist(
    (set) => ({
      url: '',
      tokenId: '',
      urlWazuh: '',
      tieneToken: false,
      ramGb: 16,
      perfilRam: 'video',
      objetivo: 'metasploitable',
      ejerciciosHechos: [],
      guardarConexion: (p) =>
        set((s) => ({
          url: p.url,
          tokenId: p.tokenId,
          urlWazuh: p.urlWazuh !== undefined ? p.urlWazuh : s.urlWazuh,
        })),
      marcarToken: (si) => set({ tieneToken: si }),
      setUrlWazuh: (u) => set({ urlWazuh: u }),
      setRamGb: (gb) => set({ ramGb: gb }),
      setPerfilRam: (p) => set({ perfilRam: p }),
      setObjetivo: (o) => set({ objetivo: o }),
      alternarEjercicio: (id) =>
        set((s) => ({
          ejerciciosHechos: s.ejerciciosHechos.includes(id) ? s.ejerciciosHechos.filter((x) => x !== id) : [...s.ejerciciosHechos, id],
        })),
    }),
    { name: 'pyrohorns-proxmox', storage: persistStorage, version: 1 },
  ),
);
