import { applyScript, removeScript } from '@/lib/metodologia';
import { runJob } from '@/lib/linux-job';
import { useSettings } from '@/store/settings';

const tail = (output: string) => output.split('\n').slice(-6).join('\n');

/** Aplica la metodología a un proyecto del Taller con lo que haya activado el usuario y lo recuerda. */
export async function applyMethodology(path: string, share: boolean): Promise<{ ok: boolean; output: string }> {
  const { methodology, setMethodProject } = useSettings.getState();
  const { code, output } = await runJob(applyScript(path, methodology), share, 'Aplicando la metodología…');
  if (code === 0) setMethodProject(path, true);
  return { ok: code === 0, output: tail(output) };
}

export async function removeMethodology(path: string, share: boolean): Promise<{ ok: boolean; output: string }> {
  const { code, output } = await runJob(removeScript(path), share, 'Quitando la metodología…');
  if (code === 0) useSettings.getState().setMethodProject(path, false);
  return { ok: code === 0, output: tail(output) };
}
