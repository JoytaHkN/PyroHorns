/** En el escritorio responde el motor llama.cpp que trae el paquete, sea cual sea el modo. */
import { modelById } from '@/data/models';
import { MY_PC_MODEL_ID } from '@/data/my-pc';
import { desktop } from '@/lib/desktop';
import { setCloudProvider, setProvider } from '@/lib/engine';
import { createCloudProvider, type CloudFetch } from '@/providers/cloud';
import type { ProviderMessage, StreamOptions } from '@/providers/types';
import { useSettings } from '@/store/settings';

export function setupDesktop(): void {
  if (!desktop) return;
  const mine = createCloudProvider(((url: string, init: Record<string, unknown>) => fetch(url, init as RequestInit)) as unknown as CloudFetch, async () => null);
  setCloudProvider(mine);
  const asMine = (o: StreamOptions): StreamOptions => ({ ...o, modelId: MY_PC_MODEL_ID });
  setProvider({
    id: 'escritorio',
    stream: (messages: ProviderMessage[], opts: StreamOptions) => mine.stream(messages, asMine(opts)),
    complete: async (messages, opts) => {
      let out = '';
      for await (const event of mine.stream(messages, asMine(opts))) {
        if (event.type === 'error') throw new Error(event.message);
        if (event.type === 'token') out += event.text;
      }
      return opts.singleLine ? (out.trim().split('\n')[0] ?? '') : out;
    },
  });
  const choose = () => {
    const s = useSettings.getState();
    if (!s.modelOverride || !modelById(s.modelOverride).cloud) s.setModelOverride(MY_PC_MODEL_ID);
  };
  if (useSettings.persist.hasHydrated()) choose();
  else useSettings.persist.onFinishHydration(choose);
}
