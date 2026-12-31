/**
 * P061 (B y C): guarda el podcast del cuaderno como .m4a con las voces propias (frase a frase con sherpa-onnx, unidas con ffmpeg en
 * Debian) y hace el video de la presentación con una ilustración por diapositiva (dibujada en el teléfono) y su narración.
 * Sin probar en un teléfono real: la voz a archivo (`voiceToFile`) y la página del PDF son Kotlin nuevo.
 */
import { hasAllFilesAccess, voiceToFile } from '@pyrohorns/llama';
import { Directory, File } from 'expo-file-system';
import { APP_VOICES, BUNDLED_VOICE } from '@/data/voices';
import { useSettings } from '@/store/settings';
import { keepWorking } from './background';
import type { Slide, Turn } from './cuaderno';
import { sanitizeVideoName } from './cuaderno-video';
import { dejarDeDibujar, dibujar, longAnswer } from './engine';
import { cleanArtifact } from './estudio';
import { conEstudio, opcionesTurno } from './estudio-run';
import { imagePrompt } from './imagegen';
import { runJob } from './linux-job';
import { appVoiceDir, appVoiceInstalled, ensureBundledVoice, pronunciationDir } from './voice/app-voices';
import { PODCAST_DIR, leerPromptsImagenes, narracionDiapositiva, podcastScript, promptsImagenes, textoHablado, videoNarradoScript, vocesPodcast } from './podcast';

const shareStorage = (): boolean => useSettings.getState().modelAccess === 'all' && hasAllFilesAccess();
const NEED_ACCESS = 'Falta el acceso a los archivos: actívalo en Modelos → «Acceso a todos los archivos» para guardar en Documentos.';

/** Carpeta temporal visible para Debian (dentro de Documentos/PyroHorns/Cuadernos); se borra al terminar. */
function carpetaTemporal(): string {
  const path = `${PODCAST_DIR}/.tmp-${Date.now().toString(36)}`;
  new Directory(`file://${path}`).create({ idempotent: true, intermediates: true });
  return path;
}
const borrar = (path: string) => {
  try {
    const d = new Directory(`file://${path}`);
    if (d.exists) d.delete();
  } catch {
    // Debian la borra al terminar bien; si falló, queda una carpeta oculta pequeña.
  }
};

const instaladas = (): string[] => APP_VOICES.filter((v) => v.id === BUNDLED_VOICE || appVoiceInstalled(v.id)).map((v) => v.id);

export interface Avance {
  texto: string;
  /** De 0 a 1. */
  parte: number;
}

/** El podcast (diálogo «Ana: … / Luis: …») como .m4a con capítulos en Documentos/PyroHorns/Cuadernos. Devuelve su ruta. */
export async function exportarPodcast(o: { turnos: readonly Turn[]; hosts: readonly string[]; nombre: string; avance: (a: Avance) => void; signal?: AbortSignal; titulos?: readonly string[] }): Promise<string> {
  if (!o.turnos.length) throw new Error('El diálogo no tiene intervenciones.');
  if (!shareStorage()) throw new Error(NEED_ACCESS);
  const done = keepWorking('Guardando el podcast…');
  const tmp = carpetaTemporal();
  try {
    await ensureBundledVoice();
    const voces = vocesPodcast(o.hosts, instaladas());
    const speed = useSettings.getState().speechRate || 1;
    for (const [i, t] of o.turnos.entries()) {
      if (o.signal?.aborted) throw new Error('Cancelado.');
      o.avance({ texto: `Leyendo con las voces: ${i + 1} de ${o.turnos.length}`, parte: (i / o.turnos.length) * 0.85 });
      const voz = voces[t.host] ?? voces[0]!;
      await voiceToFile(appVoiceDir(voz.voz), pronunciationDir(), textoHablado(t.text) || '…', voz.sid, speed, `${tmp}/t${i}.wav`);
    }
    o.avance({ texto: 'Uniendo el audio…', parte: 0.9 });
    const out = `${PODCAST_DIR}/${sanitizeVideoName(o.nombre)}.m4a`;
    const capitulos = o.titulos ? { porCapitulo: 1, titulos: o.titulos } : {};
    const { code, output } = await runJob(podcastScript({ tmp, out, turnos: o.turnos, voces, titulo: o.nombre, hosts: o.hosts, ...capitulos }), true, 'Guardando el podcast…');
    if (code !== 0) throw new Error(`No se pudo unir el audio. ${output.split('\n').slice(-4).join(' ').slice(0, 200)}`);
    return out;
  } finally {
    borrar(tmp);
    done();
  }
}

/** Minutos que se calculan por ilustración en el teléfono (medido: 2,3 a 3 min con DreamShaper y TAESD). */
export const MIN_POR_IMAGEN = 3;

/**
 * El video de la presentación: el modelo de estudio describe en inglés una ilustración por diapositiva, el teléfono las dibuja todas,
 * la voz lee cada diapositiva y ffmpeg las une (cada una dura lo que dura su narración). Si no hay modelo de dibujo, sale sin imágenes.
 */
export async function exportarVideoNarrado(o: { slides: readonly Slide[]; nombre: string; cuaderno: string; colores: readonly string[]; conImagenes: boolean; avance: (a: Avance) => void; signal?: AbortSignal }): Promise<{ ruta: string; imagenes: number }> {
  if (!o.slides.length) throw new Error('No hay diapositivas.');
  if (!shareStorage()) throw new Error(NEED_ACCESS);
  const done = keepWorking('Haciendo el video con imágenes…');
  const tmp = carpetaTemporal();
  const cancel = () => dejarDeDibujar();
  o.signal?.addEventListener('abort', cancel, { once: true });
  try {
    const conImagen = o.slides.map(() => false);
    if (o.conImagenes) {
      o.avance({ texto: 'Pensando qué dibujar en cada diapositiva…', parte: 0.02 });
      const { valor: raw } = await conEstudio(o.cuaderno, (t) => longAnswer(promptsImagenes(o.slides, o.cuaderno), { maxChars: 4000, ...(o.signal ? { signal: o.signal } : {}), ...opcionesTurno(t) }));
      const prompts = leerPromptsImagenes(cleanArtifact(raw), o.slides);
      for (const [i, p] of prompts.entries()) {
        if (o.signal?.aborted) throw new Error('Cancelado.');
        const base = 0.05 + (i / prompts.length) * 0.75;
        o.avance({ texto: `Dibujando la imagen ${i + 1} de ${prompts.length} (≈ ${MIN_POR_IMAGEN} min cada una; sigue aunque salgas)`, parte: base });
        try {
          await dibujar(imagePrompt(p, p), (d, total) => o.avance({ texto: `Dibujando la imagen ${i + 1} de ${prompts.length} · paso ${d} de ${total}`, parte: base + (total ? (d / total) * (0.75 / prompts.length) : 0) }), { out: `${tmp}/img${i}.png`, gallery: false });
          conImagen[i] = new File(`file://${tmp}/img${i}.png`).exists;
        } catch (e) {
          // Sin modelo de dibujo no se insiste: el resto sale sin imagen.
          if (o.signal?.aborted) throw e;
          if (/falta el modelo|no puede/i.test(String(e))) break;
        }
      }
    }
    await ensureBundledVoice();
    const [voz] = vocesPodcast(['Luis'], instaladas());
    const speed = useSettings.getState().speechRate || 1;
    for (const [i, s] of o.slides.entries()) {
      if (o.signal?.aborted) throw new Error('Cancelado.');
      o.avance({ texto: `Narrando la diapositiva ${i + 1} de ${o.slides.length}`, parte: 0.82 + (i / o.slides.length) * 0.1 });
      await voiceToFile(appVoiceDir(voz!.voz), pronunciationDir(), narracionDiapositiva(s) || s.title, voz!.sid, speed, `${tmp}/v${i}.wav`);
    }
    o.avance({ texto: 'Armando el video… (puede tardar unos minutos)', parte: 0.94 });
    const out = `${PODCAST_DIR}/${sanitizeVideoName(o.nombre)}.mp4`;
    const { code, output } = await runJob(videoNarradoScript({ tmp, out, slides: o.slides, conImagen, colores: o.colores }), true, 'Armando el video de la presentación…');
    if (code !== 0) throw new Error(`No se pudo armar el video. ${output.split('\n').slice(-4).join(' ').slice(0, 200)}`);
    return { ruta: out, imagenes: conImagen.filter(Boolean).length };
  } finally {
    o.signal?.removeEventListener('abort', cancel);
    borrar(tmp);
    done();
  }
}

/** Una ilustración para un diagrama del cuaderno (C): el modelo de estudio la describe en inglés y el teléfono la dibuja. */
export async function ilustrar(o: { tema: string; texto: string; cuaderno: string; destino: string; avance: (a: Avance) => void; signal?: AbortSignal }): Promise<string> {
  const done = keepWorking('Dibujando una ilustración…');
  try {
    o.avance({ texto: 'Pensando qué dibujar…', parte: 0.05 });
    const slide: Slide = { title: o.tema, points: o.texto.split('\n').map((l) => l.replace(/^[\s\-*•\d.)]+/, '').trim()).filter(Boolean).slice(0, 4), notes: '' };
    const { valor: raw } = await conEstudio(o.cuaderno, (t) => longAnswer(promptsImagenes([slide], o.cuaderno), { maxChars: 800, ...(o.signal ? { signal: o.signal } : {}), ...opcionesTurno(t) }));
    const [p] = leerPromptsImagenes(cleanArtifact(raw), [slide]);
    o.avance({ texto: `Dibujando (≈ ${MIN_POR_IMAGEN} min)…`, parte: 0.1 });
    return await dibujar(imagePrompt(p!, p!), (d, total) => o.avance({ texto: `Dibujando · paso ${d} de ${total}`, parte: 0.1 + (total ? (d / total) * 0.9 : 0) }), { out: o.destino, gallery: false });
  } finally {
    done();
  }
}
