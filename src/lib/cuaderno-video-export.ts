/**
 * Genera el .mp4 de una presentación de Cuadernos con ffmpeg en el Debian de la app (ver cuaderno-video.ts para el
 * porqué del enfoque). No sincroniza el audio palabra por palabra con cada diapositiva: solo suena de fondo mientras
 * pasan. Sin probar en un teléfono real; en un ARM de gama media, ffmpeg con libx264 puede tardar varios minutos.
 */
import { hasAllFilesAccess } from '@pyrohorns/llama';
import type { Slide } from './cuaderno';
import { DEFAULT_SLIDE_COLORS, sanitizeVideoName, slideScript } from './cuaderno-video';
import { runJob } from './linux-job';
import { useSettings } from '@/store/settings';

const shareStorage = (): boolean => useSettings.getState().modelAccess === 'all' && hasAllFilesAccess();

/** Genera el video de la presentación; `audioPath` es un `file://…` de cuaderno-audio-export.ts (opcional). */
export async function exportPresentationVideo(slides: Slide[], audioPath: string | null, filename: string, colors: string[] = DEFAULT_SLIDE_COLORS): Promise<string> {
  if (!slides.length) throw new Error('No hay diapositivas para exportar.');
  if (!shareStorage()) throw new Error('Falta el acceso a los archivos: actívalo en Modelos → «Acceso a todos los archivos» para guardar el video en Documentos.');

  const dir = '/sdcard/Documents/PyroHorns/Cuadernos';
  const safe = sanitizeVideoName(filename);
  const outPath = `${dir}/${safe}.mp4`;
  const audioLocal = audioPath ? audioPath.replace(/^file:\/\//, '') : null;

  const slidesScript = slides.map((s, i) => slideScript(s, i, colors[i % colors.length]!)).join('\n');
  const listLines = slides.map((_, i) => `echo "file '$TMP/slide_${i}.mp4'" >> "$TMP/vlist.txt"`).join('\n');
  const mux = audioLocal
    ? `ffmpeg -y -i "$TMP/video.mp4" -i "${audioLocal}" -c:v copy -c:a aac -shortest "${outPath}"`
    : `cp "$TMP/video.mp4" "${outPath}"`;

  const script = `exec 2>&1 </dev/null
export DEBIAN_FRONTEND=noninteractive
command -v ffmpeg >/dev/null || { apt-get update && apt-get install -y ffmpeg; }
fc-list 2>/dev/null | grep -qi dejavu || { apt-get update && apt-get install -y fonts-dejavu-core; }
set -e
TMP=$(mktemp -d)
mkdir -p "${dir}"
${slidesScript}
: > "$TMP/vlist.txt"
${listLines}
ffmpeg -y -f concat -safe 0 -i "$TMP/vlist.txt" -c copy "$TMP/video.mp4"
${mux}
rm -rf "$TMP"`;

  const { code, output } = await runJob(script, true, 'Generando el video de la presentación… puede tardar varios minutos');
  if (code !== 0) throw new Error(`No se pudo generar el video. ${output.split('\n').slice(-6).join(' ').slice(0, 200)}`);
  return `file://${outPath}`;
}
