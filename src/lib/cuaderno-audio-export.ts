/**
 * Sintetiza el audio por capítulos y lo exporta. La voz propia (sherpa-onnx, src/lib/voice/speak.ts) solo lee en vivo y
 * no guarda a archivo; por eso el audio exportable se genera con espeak-ng (offline, sin modelo) dentro del Debian de
 * la app y se arma con ffmpeg, que sí sabe escribir .m4a con capítulos reales (metadata FFMETADATA1) que cualquier
 * reproductor de podcasts reconoce.
 */
import { hasAllFilesAccess } from '@pyrohorns/llama';
import type { Chapter } from './cuaderno-audio';
import { sanitizeAudioName, sanitizeChapterTitle } from './cuaderno-audio';
import { runJob } from './linux-job';
import { useSettings } from '@/store/settings';

const shareStorage = (): boolean => useSettings.getState().modelAccess === 'all' && hasAllFilesAccess();

/**
 * Sintetiza cada capítulo con espeak-ng, los une con ffmpeg y escribe un .m4a con capítulos reales en
 * Documentos/PyroHorns/Cuadernos. Requiere compartir todo el almacenamiento con el Debian de la app (como el resto de
 * exportaciones a Documentos: Escáner, Firmas).
 */
export async function exportAudioWithChapters(chapters: Chapter[], filename: string): Promise<string> {
  if (!chapters.length) throw new Error('No hay capítulos para generar audio.');
  if (!shareStorage()) throw new Error('Falta el acceso a los archivos: actívalo en Modelos → «Acceso a todos los archivos» para guardar el audio en Documentos.');

  const dir = '/sdcard/Documents/PyroHorns/Cuadernos';
  const safe = sanitizeAudioName(filename);
  const outPath = `${dir}/${safe}.m4a`;

  const writeChapter = (c: Chapter, i: number) => {
    const delim = `CHAP_${i}_EOF`;
    return `cat <<'${delim}' > "$TMP/${i}.txt"\n${c.body}\n${delim}\nespeak-ng -v es -s 150 -f "$TMP/${i}.txt" -w "$TMP/${i}.wav"`;
  };

  const metaLines = chapters
    .map(
      (c, i) => `DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$TMP/${i}.wav")
DURMS=$(awk -v d="$DUR" 'BEGIN{printf "%d", d*1000}')
END=$((START + DURMS))
{
  echo "[CHAPTER]"
  echo "TIMEBASE=1/1000"
  echo "START=$START"
  echo "END=$END"
  echo "title=${sanitizeChapterTitle(c.title)}"
} >> "$META"
START=$END`,
    )
    .join('\n');

  const listLines = chapters.map((_, i) => `echo "file '$TMP/${i}.wav'" >> "$TMP/list.txt"`).join('\n');

  const script = `exec 2>&1 </dev/null
export DEBIAN_FRONTEND=noninteractive
command -v espeak-ng >/dev/null || { apt-get update && apt-get install -y espeak-ng; }
command -v ffmpeg >/dev/null || { apt-get update && apt-get install -y ffmpeg; }
set -e
TMP=$(mktemp -d)
mkdir -p "${dir}"
${chapters.map(writeChapter).join('\n')}
: > "$TMP/list.txt"
${listLines}
ffmpeg -y -f concat -safe 0 -i "$TMP/list.txt" -c:a aac -b:a 128k "$TMP/combined.m4a"
META="$TMP/chapters.txt"
echo ";FFMETADATA1" > "$META"
START=0
${metaLines}
ffmpeg -y -i "$TMP/combined.m4a" -i "$META" -map_metadata 1 -codec copy "${outPath}"
rm -rf "$TMP"`;

  const { code, output } = await runJob(script, true, 'Generando el audio del cuaderno…');
  if (code !== 0) throw new Error(`No se pudo generar el audio. ${output.split('\n').slice(-6).join(' ').slice(0, 200)}`);
  return `file://${outPath}`;
}
