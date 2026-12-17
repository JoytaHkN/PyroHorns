/** El puente con el paquete de escritorio (desktop/preload.js). En el teléfono y en el navegador no existe. */
export interface DesktopModels {
  dir: string;
  files: { name: string; bytes: number; vision?: boolean }[];
  /** El sistema tiene llavero: los datos se guardan cifrados. */
  secure: boolean;
}

export interface EngineStatus {
  running: boolean;
  ready: boolean;
  model: string;
  log: string;
  progress: { file: string; done: number; total: number } | null;
}

export interface DesktopBridge {
  storeGet(key: string): string | null;
  storeSet(key: string, value: string): void;
  models(): Promise<DesktopModels>;
  chooseFolder(): Promise<DesktopModels>;
  start(file: string): Promise<void>;
  stop(): Promise<void>;
  status(): Promise<EngineStatus>;
  download(url: string, file: string, sha256: string): Promise<{ verified: boolean }>;
}

export const desktop: DesktopBridge | null = (globalThis as { pyrohornsDesktop?: DesktopBridge }).pyrohornsDesktop ?? null;
