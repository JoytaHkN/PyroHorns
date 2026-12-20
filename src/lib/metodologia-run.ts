import { Alert } from '@/components/dialog';
import { applyScript, parseStatus, removeScript, statusScript, updateMapScript, type MethodStatus } from '@/lib/metodologia';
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

/** Lo que se escribe en el proyecto, dicho antes de hacerlo. Llama a `ok` solo si el usuario acepta. */
export function confirmMethodology(name: string, ok: () => void, cancel?: () => void) {
  const { map, understand } = useSettings.getState().methodology;
  Alert.alert(
    'Aplicar la metodología',
    `Se va a crear o cambiar en «${name}»:\n• AGENTS.md: un bloque con marcas (se puede quitar)\n• CLAUDE.md: una línea @AGENTS.md si falta${map ? '\n• .claude/ y un hook de git para el mapa (Graphify); .gitattributes puede cambiar\n• graphify-out/: el mapa, que no entra en tus commits' : ''}${understand ? '\n• Understand Anything: sus comandos para los agentes' : ''}\n\nAGENTS.md, CLAUDE.md, .claude/ y .gitattributes aparecerán como cambios en git.`,
    [
      { text: 'Cancelar', style: 'cancel', onPress: cancel },
      { text: 'Crear', onPress: ok },
    ],
  );
}

export async function methodologyStatus(path: string, share: boolean): Promise<MethodStatus> {
  const { output } = await runJob(statusScript(path), share, 'Leyendo el estado de la metodología…');
  return parseStatus(output);
}

export async function updateMap(path: string, share: boolean): Promise<{ ok: boolean; output: string }> {
  const { code, output } = await runJob(updateMapScript(path), share, 'Actualizando el mapa…');
  return { ok: code === 0, output: tail(output) };
}
