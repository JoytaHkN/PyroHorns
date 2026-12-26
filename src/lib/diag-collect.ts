/** Reúne el informe completo con lo que sabe la app y el módulo nativo (P36). */
import { LOCAL_MODELS } from '@/data/models';
import { SCHEMA_VERSION } from '@/db/schema';
import { useChat } from '@/store/chat';
import { useEngine } from '@/store/engine';
import { activeModelId, useSettings } from '@/store/settings';
import { CLOUD_PROVIDERS } from '@/providers/cloud';
import type { CloudProviderId } from '@/data/models';
import { fullDiagnostics, readCpuInfo, readDeviceStatus } from '@pyrohorns/llama';
import { APP_BUILD } from './app-build';
import { describeCpu, describeDevice, parseDeviceStatus } from './bench';
import { cpuLine, cpuSummary } from './cpu-monitor';
import { cpuEntries, sampleCpu } from './cpu-sampler';
import { cloudAvailable, getCloudKey } from './cloud';
import { formatFullReport, parseFull, type AppSnapshot } from './full-report';
import { locateModel } from './native';
import { dictationModel, dictationName, voiceModelInstalled } from './voice/model';
import { spanishVoiceAvailable } from './voice/speak';

async function snapshot(): Promise<AppSnapshot> {
  // El intervalo hasta ahora también cuenta.
  await sampleCpu();
  const cpu = cpuEntries();
  const s = useSettings.getState();
  const chat = useChat.getState();
  const keys: string[] = [];
  if (cloudAvailable) {
    for (const id of Object.keys(CLOUD_PROVIDERS) as CloudProviderId[]) {
      if (await getCloudKey(id).catch(() => null)) keys.push(id);
    }
  }
  const models = LOCAL_MODELS.filter((m) => {
    try {
      return !!locateModel(m.file);
    } catch {
      return false;
    }
  }).map((m) => `${m.id} (${(m.bytes / 1e9).toFixed(1)} GB)`);
  return {
    app: APP_BUILD,
    cpu: describeCpu(readCpuInfo()),
    status: describeDevice(parseDeviceStatus(readDeviceStatus())),
    settings: {
      modo: s.mode,
      modelo: activeModelId(s),
      modeloManual: s.modelOverride ?? 'automático',
      profundo: s.deep,
      asistente: s.assistant,
      vozAlta: s.voiceReply,
      acceso: s.modelAccess,
      tema: s.scheme,
      motorNativo: useEngine.getState().native,
      modeloDeVoz: voiceModelInstalled() ? dictationModel().file : false,
      dictado: dictationName(),
      vozEnEspanol: await spanishVoiceAvailable(),
      clavesNube: keys.join(',') || 'ninguna',
    },
    counts: {
      conversaciones: chat.conversations.length,
      mensajes: chat.conversations.reduce((n, c) => n + c.messages.length, 0),
      notasYTareas: chat.items.length,
      proyectos: chat.projects.length,
      esquema: SCHEMA_VERSION,
    },
    models,
    cpuUse: [...cpuSummary(cpu), '', ...cpu.map(cpuLine).reverse()].join('\n'),
  };
}

/** El informe como texto, o null si el módulo nativo no está. */
export async function collectFullReport(): Promise<string | null> {
  const native = parseFull(await fullDiagnostics());
  return native ? formatFullReport(native, await snapshot(), new Date()) : null;
}
