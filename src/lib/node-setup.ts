/** Node.js dentro del Debian de la app: se pone solo al prepararlo, sin pedir nada al usuario. */
import { fileSha256, hasAllFilesAccess } from '@pyrohorns/llama';
import { cliInstalled, linuxState } from '@pyrohorns/llama/src/terminal';
import { File } from 'expo-file-system';
import { NODE, nodeInstallScript } from '@/data/linux';
import { diag } from '@/lib/diag-log';
import { runJob } from '@/lib/linux-job';
import { errorSummary } from '@/lib/log';
import { downloadWithProgress } from '@/lib/transfer';
import { useSettings } from '@/store/settings';

let running: Promise<void> | null = null;

async function install(): Promise<void> {
  // Se baja a la carpeta workspace, que Debian ve como /workspace.
  const file = 'node.paquete';
  const archive = `${linuxState('debian').workspace}/${file}`;
  const remove = () => {
    const f = new File(`file://${encodeURI(archive)}`);
    if (f.exists) f.delete();
  };
  if (!(await downloadWithProgress(NODE.url, archive, `Descargando Node.js ${NODE.version}`, NODE.megabytes * 1e6))) throw new Error('No se pudo descargar Node.js.');
  if ((await fileSha256(archive)) !== NODE.sha256) {
    remove();
    throw new Error('La descarga de Node.js no coincide con la huella esperada: no se instala.');
  }
  const share = useSettings.getState().modelAccess === 'all' && hasAllFilesAccess();
  const { code, output } = await runJob(nodeInstallScript(`/workspace/${file}`), share, 'Instalando Node.js…');
  remove();
  if (code !== 0) throw new Error(output.split('\n').slice(-4).join('\n') || `No se pudo instalar Node.js (código ${code}).`);
  diag('linux', 'node_instalado', { version: NODE.version });
}

/** Lo instala si hay Debian y le falta Node. Varias llamadas a la vez comparten la misma instalación. */
export function ensureNode(): Promise<void> {
  if (!linuxState('debian').installed || cliInstalled('node')) return Promise.resolve();
  running ??= install()
    .catch((e: unknown) => {
      diag('linux', 'node_fallo', { error: errorSummary(e) });
      throw e;
    })
    .finally(() => (running = null));
  return running;
}
