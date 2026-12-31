/** Mete archivos de cualquier tipo en la biblioteca de una asignatura: documentos tal cual; audio, video y fotos pasados a texto. */
import { ocrClose, ocrImage, unzipFiles } from '@pyrohorns/llama';
import { Directory, File, Paths } from 'expo-file-system';
import { keepWorking } from '@/lib/background';
import { addFiles, type Picked } from '@/lib/doc-index';
import { dataDir, installOcr, ocrInstalled } from '@/lib/ocr';
import { folderName, materialKind, whyUnreadable } from '@/lib/materia';
import { overall, type ImportProgress } from '@/lib/import-progress';
import { dictationReady, transcribeFile } from '@/lib/transcribe-file';
import { useChat } from '@/store/chat';
import { useLibrary } from '@/store/library';

export interface MaterialReport {
  added: number;
  same: number;
  /** Archivos que no se pueden leer, con el motivo. */
  unreadable: { name: string; why: string }[];
  failed: string[];
}

export async function addMaterial(
  library: string,
  picked: Picked[],
  status: (text: string) => void,
  stopped: () => boolean,
  /** Avance con porcentaje y archivo en curso (para la barra de la pantalla). */
  onProgress?: (p: ImportProgress) => void,
): Promise<MaterialReport> {
  const report: MaterialReport = { added: 0, same: 0, unreadable: [], failed: [] };
  const ready: Picked[] = [];
  const folder = new Directory(Paths.document, 'materia', folderName(library));
  folder.create({ idempotent: true, intermediates: true });
  const done = keepWorking('Leyendo tu material…');
  const heavy = picked.some((f) => materialKind(f.name) !== 'documento');
  let at = 0;
  /** Avisa del texto y, si se sabe, de cuánto va (`within`: avance dentro del archivo en curso). */
  const say = (text: string, within = 0) => {
    status(text);
    onProgress?.({ text, fraction: overall('convert', (at + within) / Math.max(1, picked.length), heavy), file: Math.min(picked.length, at + 1), files: picked.length });
  };

  /** Guarda como texto lo que salió de un audio o una foto, y lo deja para indexar. */
  const keep = (file: Picked, suffix: string, text: string) => {
    if (!text.trim()) return void report.failed.push(`${file.name}: no encontré texto`);
    const out = new File(folder, `${file.name} (${suffix}).txt`.replace(/[\\/:*?"<>|]+/g, ' '));
    out.writeSync(text);
    ready.push({ name: out.name, uri: out.uri, source: `materia:${file.name}`, stamp: file.stamp });
  };

  const visit = async (file: Picked, depth: number) => {
    const kind = materialKind(file.name);
    if (kind === 'otro' || (kind === 'zip' && depth > 1)) return void report.unreadable.push({ name: file.name, why: whyUnreadable(file.name) });
    if (kind === 'documento') {
      // P061: el PDF se guarda junto a la materia para abrir la página de una cita (la ruta del selector puede desaparecer).
      if (/\.pdf$/i.test(file.name)) {
        try {
          const copy = new File(folder, file.name.replace(/[\\/:*?"<>|]+/g, ' '));
          if (copy.uri !== file.uri) await new File(file.uri).copy(copy, { overwrite: true });
          return void ready.push({ ...file, uri: copy.uri });
        } catch {
          // Sin copia se lee del original: la cita dirá la página, pero no se podrá abrir.
        }
      }
      return void ready.push(file);
    }
    // Lo ya pasado a texto no se vuelve a procesar.
    if (useChat.getState().docs.some((d) => d.library === library && d.scope === 'notebook' && d.source === `materia:${file.name}` && d.stamp === file.stamp)) return void report.same++;
    if (kind === 'zip') {
      say(`Descomprimiendo ${file.name}…`);
      for (const inner of await unzipFiles(file.uri)) {
        if (stopped()) return;
        const info = new File(inner.uri);
        await safe({ name: inner.name, uri: inner.uri, source: `zip:${file.name}/${inner.name}`, stamp: `${info.size ?? 0}` }, depth + 1);
      }
      return;
    }
    if (kind === 'audio') {
      if (!dictationReady()) return void report.failed.push(`${file.name}: falta la voz de dictado (descárgala en Modelos)`);
      const text = await transcribeFile(file.uri, (i, total) => say(`Transcribiendo ${file.name}: parte ${Math.min(i + 1, total)} de ${total}`, total ? Math.min(i + 1, total) / total : 0), stopped);
      if (!stopped()) keep(file, 'transcripción', text);
      return;
    }
    say(`Reconociendo el texto de ${file.name}…`, 0.2);
    if (!ocrInstalled()) await installOcr();
    keep(file, 'foto', (await ocrImage(file.uri, dataDir(), 'spa')).text);
  };
  const safe = async (file: Picked, depth: number) => {
    try {
      await visit(file, depth);
    } catch (e) {
      report.failed.push(`${file.name}: ${e instanceof Error ? e.message : 'no se pudo leer'}`);
    }
  };

  try {
    for (const [i, file] of picked.entries()) {
      if (stopped()) break;
      at = i;
      say(`Leyendo ${file.name}…`);
      await safe(file, 0);
    }
    at = picked.length;
    if (ready.length && !stopped()) {
      status('Preparando la búsqueda…');
      onProgress?.({ text: 'Preparando la búsqueda…', fraction: overall('index', 0, heavy), file: 0, files: ready.length });
      const indexed = await useLibrary.getState().run((progress, cancelled) =>
        addFiles(
          ready,
          library,
          (n, total, name) => {
            progress(n, total, name);
            onProgress?.({ text: `Guardando «${name}» para buscar`, fraction: overall('index', total ? n / total : 0, heavy), file: Math.min(total, Math.floor(n) + 1), files: total });
          },
          () => cancelled() || stopped(),
          'notebook',
        ),
      );
      if (!indexed) report.failed.push('Hay otra lectura en marcha: repite cuando termine.');
      else {
        report.added += indexed.added;
        report.same += indexed.same;
        report.failed.push(...indexed.failed);
      }
    }
  } finally {
    done();
    // Suelta el reconocedor de texto.
    void ocrClose().catch(() => {});
  }
  return report;
}
