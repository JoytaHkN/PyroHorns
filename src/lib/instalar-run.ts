/** Ejecuta los pasos de `instalar-todo.ts` con lo que ya tiene la app (Debian, modelos, voces, dictado y trabajos de Linux). */
import { hasAllFilesAccess } from '@pyrohorns/llama';
import { cliInstalled, linuxRun, linuxState } from '@pyrohorns/llama/src/terminal';
import { DICTATION_MODELS } from '@/data/dictation';
import { DISTROS } from '@/data/linux';
import { modelById } from '@/data/models';
import { appVoiceById } from '@/data/voices';
import { runJob } from '@/lib/linux-job';
import { installLinux } from '@/lib/linux-install';
import { locateMmproj, locateModel } from '@/lib/native';
import { ensureNode } from '@/lib/node-setup';
import { appVoiceInstalled } from '@/lib/voice/app-voices';
import { dictationInstalled } from '@/lib/voice/dictation-models';
import { downloadVoice, downloadDictation } from '@/store/voice-downloads';
import { downloadMmproj, downloadModel } from '@/store/downloads';
import { useSettings } from '@/store/settings';
import type { Step } from '@/lib/instalar-todo';

const share = () => useSettings.getState().modelAccess === 'all' && hasAllFilesAccess();

/** ¿Ya está puesto? Los pasos de Linux se miran con su propia comprobación (rápida y sin mostrar progreso). */
export async function isInstalled(step: Step): Promise<boolean> {
  switch (step.kind) {
    case 'debian':
      return linuxState('debian').installed;
    case 'node':
      return linuxState('debian').installed && cliInstalled('node');
    case 'model':
      return locateModel(modelById(step.ref!).file) !== null;
    case 'mmproj':
      return locateMmproj(modelById(step.ref!)) !== null;
    case 'voice':
      return appVoiceInstalled(step.ref!);
    case 'dictation':
      return dictationInstalled(step.ref!);
    case 'script': {
      if (!linuxState('debian').installed || !step.check) return false;
      try {
        const out = await linuxRun(`${step.check} && echo @@si`, false, 20);
        return String(out).includes('@@si');
      } catch {
        return false;
      }
    }
  }
}

/** Instala un paso. Si falla, lanza el error con una pista; el planificador sigue con el resto. */
export async function runStep(step: Step, note: (text: string) => void): Promise<void> {
  switch (step.kind) {
    case 'debian':
      return installLinux(DISTROS[0]!, note);
    case 'node':
      return ensureNode();
    case 'model':
      await downloadModel(step.ref!);
      if (!locateModel(modelById(step.ref!).file)) throw new Error('No terminó la descarga o la huella no coincide.');
      return;
    case 'mmproj':
      await downloadMmproj(modelById(step.ref!));
      if (!locateMmproj(modelById(step.ref!))) throw new Error('No terminó la descarga del complemento.');
      return;
    case 'voice':
      await downloadVoice(appVoiceById(step.ref!)!);
      if (!appVoiceInstalled(step.ref!)) throw new Error('No terminó la descarga de la voz.');
      return;
    case 'dictation':
      await downloadDictation(DICTATION_MODELS.find((m) => m.id === step.ref)!);
      if (!dictationInstalled(step.ref!)) throw new Error('No terminó la descarga del dictado.');
      return;
    case 'script': {
      if (!linuxState('debian').installed) throw new Error('Falta Linux: se instala en el primer paso.');
      const { code, output } = await runJob(step.script!, share(), `Instalando ${step.label}…`, (l) => note(l.trim().slice(0, 80)));
      if (code !== 0) throw new Error(output.split('\n').filter(Boolean).slice(-3).join(' ') || `Código ${code}`);
    }
  }
}
