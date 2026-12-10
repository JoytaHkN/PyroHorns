/** Transmitir: qué probar con cada televisor y cómo saber si de verdad se está viendo. Puro. */

export interface Attempt {
  mime: string;
  /** Pasar antes el video a MP4, sin recomprimir. */
  remux: boolean;
}

export interface CastStatus {
  state: 'playing' | 'paused' | 'buffering' | 'stopped' | 'error' | 'unknown';
  /** Segundos. */
  position: number;
  duration: number;
  /** 0–100; -1 si el televisor no deja cambiarlo. */
  volume: number;
  /** Bytes que el televisor ya pidió al teléfono. */
  served: number;
}

/** Cada marca de televisor llama distinto al mismo formato. */
const ALIASES: Record<string, string[]> = {
  'video/x-matroska': ['video/x-matroska', 'video/x-mkv', 'video/mkv'],
  'video/x-msvideo': ['video/x-msvideo', 'video/avi', 'video/msvideo', 'video/divx'],
  'video/mp2t': ['video/mp2t', 'video/vnd.dlna.mpeg-tts', 'video/mpeg'],
  'audio/mpeg': ['audio/mpeg', 'audio/mp3'],
  'audio/mp4': ['audio/mp4', 'audio/x-m4a'],
  'audio/wav': ['audio/wav', 'audio/x-wav'],
  'audio/flac': ['audio/flac', 'audio/x-flac'],
};

/** Contenedores cuyo video y audio suelen caber en un MP4 tal cual. */
const REMUXABLE = ['video/x-matroska', 'video/mp2t', 'video/3gpp'];

/** Los tipos que el televisor dice saber abrir (`GetProtocolInfo`). */
export const sinkTypes = (sink: string): Set<string> =>
  new Set(sink.split(',').map((entry) => entry.split(':')[2]?.trim().toLowerCase() ?? '').filter(Boolean));

export function attempts(type: 'dlna' | 'cast', mime: string, sink = ''): Attempt[] {
  const direct = (m: string): Attempt => ({ mime: m, remux: false });
  const remux: Attempt = { mime: 'video/mp4', remux: true };
  if (type === 'cast') {
    if (!REMUXABLE.includes(mime)) return [direct(mime)];
    // Chromecast no abre MKV de forma oficial: primero MP4. Si trae VP9/Opus no cabe en MP4, pero se abre como WebM.
    return [remux, direct(mime === 'video/x-matroska' ? 'video/webm' : mime)];
  }
  const declared = sinkTypes(sink);
  const names = ALIASES[mime] ?? [mime];
  const ordered = [...names.filter((m) => declared.has(m)), ...names.filter((m) => !declared.has(m))].map(direct);
  return REMUXABLE.includes(mime) ? [...ordered, remux] : ordered;
}

const PATIENCE_MS = 8000;

/** `silent`: la tele aceptó la orden pero aún no ha pedido el archivo (aviso en la tele, VPN o red de invitados). */
export function verdict(status: CastStatus, elapsedMs: number, image: boolean): 'ok' | 'wait' | 'fail' | 'silent' {
  if (status.state === 'error') return 'fail';
  const going = status.state === 'playing' || status.state === 'paused';
  if (status.served > 0 && (going || image)) return 'ok';
  if (elapsedMs < PATIENCE_MS) return 'wait';
  if (status.served === 0) return 'silent';
  // Pidió el archivo y se quedó parada: no entiende ese formato.
  return status.state === 'stopped' ? 'fail' : 'ok';
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}
