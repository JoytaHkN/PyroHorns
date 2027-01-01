/**
 * OpenCode en el PC (P101): el binario oficial (MIT, `anomalyco/opencode`) que la app baja la primera vez, con tamaño y huella fijados.
 * La versión debe ser la misma que `VERSION` en `desktop-tauri/src/opencode.rs` (una prueba las compara).
 */
export const OPENCODE_PC_VERSION = 'v2.7.0';

export interface PaqueteOpenCode {
  url: string;
  bytes: number;
  sha256: string;
  /** Extensión del paquete (decide cómo lo abre el núcleo). */
  ext: 'tar.gz' | 'zip';
}

const BASE = `https://github.com/anomalyco/opencode/releases/download/${OPENCODE_PC_VERSION}`;

export const OPENCODE_PC: Record<'linux' | 'windows', PaqueteOpenCode> = {
  linux: { url: `${BASE}/opencode-linux-x64.tar.gz`, bytes: 131118988, sha256: 'da3079ad0a80fa2c4c751ac5a14e1d6f7877f2529cbc417a039fe563e7171c60', ext: 'tar.gz' },
  windows: { url: `${BASE}/opencode-windows-x64.zip`, bytes: 132624136, sha256: 'f4c6984bf4c2a1992ddaba521ffb6d2010928257b625a73c503f7f793c0dd7fa', ext: 'zip' },
};
