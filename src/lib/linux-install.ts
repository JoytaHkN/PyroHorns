/** Descarga el sistema de Linux, comprueba la huella (S12-C) y lo instala. La usan la terminal y «Instalar todo». */
import { fileSha256 } from '@pyrohorns/llama';
import { linuxInstall } from '@pyrohorns/llama/src/terminal';
import { File, Paths } from 'expo-file-system';
import type { Distro } from '@/data/linux';
import { keepWorking } from '@/lib/background';
import { diag } from '@/lib/diag-log';
import { plainPath } from '@/lib/model-files';
import { downloadWithProgress } from '@/lib/transfer';

export async function installLinux(distro: Distro, step: (text: string) => void): Promise<void> {
  const done = keepWorking('Instalando Linux…');
  const file = `${distro.id}.paquete`;
  const archive = `${plainPath(Paths.cache.uri)}/${file}`;
  try {
    step(`Descargando ${distro.label} ${distro.version}…`);
    if (!(await downloadWithProgress(distro.url, archive, `Descargando ${distro.label} ${distro.version}`, distro.megabytes * 1e6))) throw new Error('No se pudo descargar.');
    step('Comprobando…');
    if ((await fileSha256(archive)) !== distro.sha256) {
      // Se borra: si quedara, el reintento seguiría sobre un archivo malo.
      new File(Paths.cache, file).delete();
      throw new Error('La descarga no coincide con la huella esperada: no se instala.');
    }
    step('Instalando… (puede tardar un par de minutos)');
    await linuxInstall(distro.id, archive);
    new File(Paths.cache, file).delete();
    diag('linux', 'instalado', { sistema: distro.id, version: distro.version });
  } finally {
    done();
  }
}
