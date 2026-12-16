/** Mete archivos de cualquier tipo en la biblioteca de una asignatura: documentos tal cual; audio, video y fotos pasados a texto. */
import { ocrClose, ocrImage, unzipFiles } from '@pyrohorns/llama';
import { Directory, File, Paths } from 'expo-file-system';
import { keepWorking } from '@/lib/background';
import { addFiles, type Picked } from '@/lib/doc-index';
import { dataDir, installOcr, ocrInstalled } from '@/lib/ocr';
import { folderName, materialKind, whyUnreadable } from '@/lib/materia';
import { decodePacketTracer, describePacketTracer } from '@/lib/packet-tracer';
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

export async function addMaterial(library: string, picked: Picked[], status: (text: string) => void, stopped: () => boolean): Promise<MaterialReport> {
  const report: MaterialReport = { added: 0, same: 0, unreadable: [], failed: [] };
  const ready: Picked[] = [];
  const folder = new Directory(Paths.document, 'materia', folderName(library));
  folder.create({ idempotent: true, intermediates: true });
  const done = keepWorking('Leyendo tu material…');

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
    if (kind === 'documento') return void ready.push(file);
    // Lo ya pasado a texto no se vuelve a procesar.
    if (useChat.getState().docs.some((d) => d.library === library && d.scope === 'notebook' && d.source === `materia:${file.name}` && d.stamp === file.stamp)) return void report.same++;
    if (kind === 'zip') {
      status(`Descomprimiendo ${file.name}…`);
      for (const inner of await unzipFiles(file.uri)) {
        if (stopped()) return;
        const info = new File(inner.uri);
        await safe({ name: inner.name, uri: inner.uri, source: `zip:${file.name}/${inner.name}`, stamp: `${info.size ?? 0}` }, depth + 1);
      }
      return;
    }
    if (kind === 'paquete') {
      status(`Abriendo ${file.name} (Packet Tracer)…`);
      const bytes = await new File(file.uri).bytes();
      // Descifrar ocupa unos segundos al teléfono: se deja pintar el aviso antes.
      await new Promise((resolve) => setTimeout(resolve, 50));
      keep(file, 'Packet Tracer', describePacketTracer(decodePacketTracer(bytes), file.name));
      return;
    }
    if (kind === 'audio') {
      if (!dictationReady()) return void report.failed.push(`${file.name}: falta la voz de dictado (descárgala en Modelos)`);
      const text = await transcribeFile(file.uri, (i, total) => status(`Transcribiendo ${file.name}: parte ${Math.min(i + 1, total)} de ${total}`), stopped);
      if (!stopped()) keep(file, 'transcripción', text);
      return;
    }
    status(`Reconociendo el texto de ${file.name}…`);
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
    for (const file of picked) {
      if (stopped()) break;
      await safe(file, 0);
    }
    if (ready.length && !stopped()) {
      status('Preparando la búsqueda…');
      const indexed = await useLibrary.getState().run((progress, cancelled) => addFiles(ready, library, progress, () => cancelled() || stopped(), 'notebook'));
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
