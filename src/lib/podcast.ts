/**
 * P061 (B y C): el podcast a dos (o más) voces guardado como .m4a y el video de la presentación con imágenes y voz. Puro: elige la
 * voz de cada presentador y arma las órdenes de ffmpeg (se ejecutan en Debian con `runJob` desde `podcast-export.ts`).
 */
import type { Slide, Turn } from './cuaderno';
import { FONT_PATH, MAX_SLIDE_POINTS } from './cuaderno-video';

/** Una voz propia para un presentador: la voz, su hablante y el tono (1 = el suyo; ffmpeg lo cambia si dos comparten voz). */
export interface VozPresentador {
  voz: string;
  sid: number;
  tono: number;
}

/** Voces de mujer y de hombre del catálogo (`data/voices.ts`), con su hablante. */
const MUJER = [
  { voz: 'sharvard', sid: 1 },
  { voz: 'daniela', sid: 0 },
];
const HOMBRE = [{ voz: 'davefx', sid: 0 }];
/** Ana y Marta son voces de mujer; Luis y Pedro, de hombre (`HOSTS`). */
export const esMujer = (nombre: string): boolean => /^(ana|marta)$/i.test(nombre.trim());

/**
 * La voz de cada presentador con las voces instaladas: una distinta mientras alcancen; si dos comparten voz, la segunda suena con
 * otro tono (una mujer sin voz de mujer usa la de hombre más aguda).
 */
export function vocesPodcast(hosts: readonly string[], instaladas: readonly string[]): VozPresentador[] {
  const hay = (v: string) => instaladas.includes(v);
  const usadas = new Map<string, number>();
  return hosts.map((h) => {
    const mujer = esMujer(h);
    const propias = (mujer ? MUJER : HOMBRE).filter((x) => hay(x.voz));
    const libre = propias.find((x) => !usadas.has(x.voz));
    const base = libre ?? propias[0] ?? HOMBRE[0]!;
    const veces = usadas.get(base.voz) ?? 0;
    usadas.set(base.voz, veces + 1);
    // Mujer con voz de hombre: más aguda. Repetida: cada vez un poco distinta.
    const tono = mujer && !propias.length ? 1.18 + veces * 0.06 : veces === 0 ? 1 : veces % 2 ? 0.88 : 1.1;
    return { voz: base.voz, sid: base.sid, tono: Math.round(tono * 100) / 100 };
  });
}

/** El texto que se lee de una intervención: sin marcas de Markdown ni enlaces. */
export function textoHablado(text: string): string {
  return text
    .replace(/\[(\d{1,2})\]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`#>]+/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Lo que se lee en el video por cada diapositiva: sus notas si las tiene; si no, el título y las viñetas. */
export function narracionDiapositiva(s: Slide): string {
  const notes = textoHablado(s.notes ?? '');
  if (notes.length > 20) return notes;
  return textoHablado([s.title, ...s.points.slice(0, MAX_SLIDE_POINTS)].join('. '));
}

/** Filtro de ffmpeg que cambia el tono sin cambiar la duración (o nada si es 1). */
export const filtroTono = (tono: number, rate = 22050): string =>
  Math.abs(tono - 1) < 0.01 ? 'anull' : `asetrate=${Math.round(rate * tono)},aresample=${rate},atempo=${(1 / tono).toFixed(4)}`;

const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
/** Metadato FFMETADATA1 sin saltos ni «;», «=», «#», «\». */
const meta = (s: string) => s.replace(/[\r\n;=#\\]/g, ' ').trim();

export const PODCAST_DIR = '/sdcard/Documents/PyroHorns/Cuadernos';

/**
 * La orden que une las frases (`tmp/t<i>.wav`, ya generadas con la voz) en un .m4a: cada una con el tono de su presentador, una
 * pausa corta entre intervenciones, el título del podcast y un capítulo cada `porCapitulo` intervenciones.
 */
export function podcastScript(o: { tmp: string; out: string; turnos: readonly Turn[]; voces: readonly VozPresentador[]; titulo: string; hosts: readonly string[]; porCapitulo?: number; titulos?: readonly string[] }): string {
  const per = o.porCapitulo ?? 8;
  const lines = [
    'exec 2>&1 </dev/null',
    'export DEBIAN_FRONTEND=noninteractive',
    'command -v ffmpeg >/dev/null || { apt-get update && apt-get install -y ffmpeg; }',
    'set -e',
    `T=${q(o.tmp)}`,
    `mkdir -p ${q(o.out.slice(0, o.out.lastIndexOf('/')))}`,
    'ffmpeg -y -loglevel error -f lavfi -i anullsrc=r=22050:cl=mono -t 0.35 -c:a pcm_s16le "$T/pausa.wav"',
    ': > "$T/lista.txt"',
  ];
  o.turnos.forEach((t, i) => {
    const voz = o.voces[t.host] ?? o.voces[0]!;
    lines.push(`ffmpeg -y -loglevel error -i "$T/t${i}.wav" -af ${q(filtroTono(voz.tono))} -ar 22050 -ac 1 -c:a pcm_s16le "$T/n${i}.wav"`);
    lines.push(`echo "file '$T/n${i}.wav'" >> "$T/lista.txt"`, `echo "file '$T/pausa.wav'" >> "$T/lista.txt"`);
  });
  lines.push('ffmpeg -y -loglevel error -f concat -safe 0 -i "$T/lista.txt" -c:a aac -b:a 128k "$T/todo.m4a"');
  // Capítulos: «Parte N · lo que dice al empezar».
  lines.push('M="$T/meta.txt"', 'echo ";FFMETADATA1" > "$M"', `echo "title=${meta(o.titulo)}" >> "$M"`, 'START=0', 'POS=0');
  o.turnos.forEach((t, i) => {
    if (i % per === 0) {
      const titulo = meta(o.titulos?.[i / per] ?? `Parte ${i / per + 1} · ${o.hosts[t.host] ?? ''}: ${textoHablado(t.text).slice(0, 40)}`);
      lines.push(`CH${i / per}=$POS; CHT${i / per}=${q(titulo)}`);
    }
    lines.push(`D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$T/n${i}.wav"); POS=$(awk -v p="$POS" -v d="$D" 'BEGIN{printf "%d", p + d*1000 + 350}')`);
  });
  const caps = Math.ceil(o.turnos.length / per);
  for (let c = 0; c < caps; c++) {
    const end = c + 1 < caps ? `$CH${c + 1}` : '$POS';
    lines.push(`{ echo "[CHAPTER]"; echo "TIMEBASE=1/1000"; echo "START=$CH${c}"; echo "END=${end}"; echo "title=$CHT${c}"; } >> "$M"`);
  }
  lines.push(`ffmpeg -y -loglevel error -i "$T/todo.m4a" -i "$M" -map_metadata 1 -codec copy ${q(o.out)}`, 'rm -rf "$T"');
  return lines.join('\n');
}

/**
 * La orden del video narrado: por cada diapositiva, su imagen (`img<i>.png`, si se dibujó) a la izquierda, el título y las viñetas
 * a la derecha sobre su color, y su narración (`v<i>.wav`); dura lo que dura lo que se lee. Así imagen y voz van juntas.
 */
export function videoNarradoScript(o: { tmp: string; out: string; slides: readonly Slide[]; conImagen: readonly boolean[]; colores: readonly string[] }): string {
  const lines = [
    'exec 2>&1 </dev/null',
    'export DEBIAN_FRONTEND=noninteractive',
    'command -v ffmpeg >/dev/null || { apt-get update && apt-get install -y ffmpeg; }',
    'fc-list 2>/dev/null | grep -qi dejavu || { apt-get update && apt-get install -y fonts-dejavu-core; }',
    'set -e',
    `T=${q(o.tmp)}`,
    `mkdir -p ${q(o.out.slice(0, o.out.lastIndexOf('/')))}`,
    ': > "$T/vlista.txt"',
  ];
  o.slides.forEach((s, i) => {
    const color = (o.colores[i % o.colores.length] ?? '1F2937').replace(/^#/, '');
    const img = !!o.conImagen[i];
    const x = img ? 720 : 80;
    const ancho = img ? 22 : 40;
    lines.push(`cat <<'TITULO_${i}_EOF' > "$T/titulo_${i}.txt"\n${partir(s.title, ancho, 2)}\nTITULO_${i}_EOF`);
    const filtros = [`drawtext=fontfile=${FONT_PATH}:textfile='$T/titulo_${i}.txt':fontcolor=white:fontsize=46:line_spacing=8:x=${x}:y=70`];
    s.points.slice(0, MAX_SLIDE_POINTS).forEach((p, j) => {
      lines.push(`cat <<'PUNTO_${i}_${j}_EOF' > "$T/punto_${i}_${j}.txt"\n• ${partir(p, ancho + 6, 2)}\nPUNTO_${i}_${j}_EOF`);
      filtros.push(`drawtext=fontfile=${FONT_PATH}:textfile='$T/punto_${i}_${j}.txt':fontcolor=white:fontsize=26:line_spacing=6:x=${x}:y=${230 + j * 78}`);
    });
    lines.push(`D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$T/v${i}.wav"); D=$(awk -v d="$D" 'BEGIN{printf "%.2f", d + 0.6}')`);
    const fondo = `color=c=0x${color}:s=1280x720:d=$D`;
    const graf = img
      ? `-f lavfi -i "${fondo}" -loop 1 -t "$D" -i "$T/img${i}.png" -i "$T/v${i}.wav" -filter_complex "[1:v]scale=600:600[im];[0:v][im]overlay=60:60,${filtros.join(',')}[v]" -map "[v]" -map 2:a`
      : `-f lavfi -i "${fondo}" -i "$T/v${i}.wav" -filter_complex "[0:v]${filtros.join(',')}[v]" -map "[v]" -map 1:a`;
    lines.push(`ffmpeg -y -loglevel error ${graf} -c:v libx264 -preset veryfast -pix_fmt yuv420p -r 24 -c:a aac -b:a 128k -ar 44100 -t "$D" "$T/d${i}.mp4"`);
    lines.push(`echo "file '$T/d${i}.mp4'" >> "$T/vlista.txt"`);
  });
  lines.push(`ffmpeg -y -loglevel error -f concat -safe 0 -i "$T/vlista.txt" -c copy ${q(o.out)}`, 'rm -rf "$T"');
  return lines.join('\n');
}

/** Parte un texto en renglones de `ancho` letras, como mucho `max` renglones (el último con «…» si sobra). */
export function partir(text: string, ancho: number, max: number): string {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const out: string[] = [];
  let line = '';
  for (const w of words) {
    if (line && (line + ' ' + w).length > ancho) {
      out.push(line);
      line = w;
    } else line = line ? `${line} ${w}` : w;
  }
  if (line) out.push(line);
  if (out.length > max) {
    const kept = out.slice(0, max);
    kept[max - 1] = `${kept[max - 1]!.replace(/[.,;:]?$/, '')}…`;
    return kept.join('\n');
  }
  return out.join('\n');
}

/** El pedido de descripciones en inglés para dibujar cada diapositiva (ilustración sin texto). */
export function promptsImagenes(slides: readonly Slide[], tema: string): string {
  const list = slides.map((s, i) => `${i + 1}. ${s.title}: ${s.points.slice(0, 3).join('; ')}`).join('\n');
  return (
    `Slides of a study presentation about «${tema}»:\n${list}\n\n` +
    'For each slide, write ONE short English description (max 25 words) of an illustration for it: a clear, simple, educational image, ' +
    'flat or semi-realistic style, no text, no letters, no logos, no people\'s faces in close-up. ' +
    'Answer only with the numbered list, one line per slide, in the same order: «1. …».'
  );
}

/** Lee la lista numerada de descripciones; si falta alguna, usa el título de su diapositiva. */
export function leerPromptsImagenes(raw: string, slides: readonly Slide[]): string[] {
  const found = new Map<number, string>();
  for (const line of raw.replace(/<think>[\s\S]*?<\/think>/g, '').split('\n')) {
    const m = line.replace(/\*\*/g, '').match(/^\s*(\d{1,2})[.)]\s*(.+)$/);
    if (m) found.set(Number(m[1]), m[2]!.trim().replace(/^["«]|["»]$/g, ''));
  }
  return slides.map((s, i) => found.get(i + 1) ?? `educational illustration about ${s.title}`);
}
