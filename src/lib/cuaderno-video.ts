/**
 * Arma el guion de ffmpeg para exportar una presentación de Cuadernos a .mp4 (P142, Fase 4). Puro (se ejecuta con
 * `runJob` desde cuaderno-video-export.ts, separado de este archivo para que las pruebas no carguen react-native).
 * Se eligió el camino más simple y confiable en vez del más elaborado: nada de capturas de pantalla ni navegador
 * headless (no hay Chromium disponible por apt de forma liviana en este Debian); cada diapositiva se dibuja directo
 * con los filtros `color` + `drawtext` de ffmpeg (fondo de color + título + viñetas como texto).
 */
import type { Slide } from './cuaderno';

/** Cuatro colores por defecto (del tema «Plasma»); el que integre esto en la UI puede pasar los del tema activo (theme.orb). */
export const DEFAULT_SLIDE_COLORS = ['FF3366', 'FF9900', 'FFCC00', 'FF5C29'];

/** Segundos en pantalla según cuánto texto tiene: un mínimo fijo más un poco por cada viñeta, con un tope. */
export function slideDuration(slide: Slide): number {
  return Math.min(12, 4 + slide.points.length * 1.6);
}

export const sanitizeVideoName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'presentacion';
export const FONT_PATH = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
export const MAX_SLIDE_POINTS = 6;

/** El trozo de script que dibuja y renderiza una sola diapositiva a `$TMP/slide_<i>.mp4`. */
export function slideScript(slide: Slide, i: number, color: string): string {
  const dur = slideDuration(slide);
  const titleDelim = `TITLE_${i}_EOF`;
  const lines: string[] = [`cat <<'${titleDelim}' > "$TMP/title_${i}.txt"\n${slide.title}\n${titleDelim}`];
  const filters: string[] = [`drawtext=fontfile=${FONT_PATH}:textfile='$TMP/title_${i}.txt':fontcolor=white:fontsize=58:x=80:y=100`];
  slide.points.slice(0, MAX_SLIDE_POINTS).forEach((p, j) => {
    const delim = `POINT_${i}_${j}_EOF`;
    lines.push(`cat <<'${delim}' > "$TMP/point_${i}_${j}.txt"\n•  ${p}\n${delim}`);
    filters.push(`drawtext=fontfile=${FONT_PATH}:textfile='$TMP/point_${i}_${j}.txt':fontcolor=white:fontsize=38:x=80:y=${260 + j * 68}`);
  });
  lines.push(`ffmpeg -y -f lavfi -i "color=c=0x${color}:s=1280x720:d=${dur}" -vf "${filters.join(',')}" -c:v libx264 -pix_fmt yuv420p -t ${dur} "$TMP/slide_${i}.mp4"`);
  return lines.join('\n');
}
