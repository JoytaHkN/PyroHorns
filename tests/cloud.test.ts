import { CLOUD_MODELS, LOCAL_MODELS, modelById } from '@/data/models';
import { extractOptions } from '@/lib/options';
import { systemPrompt } from '@/lib/system-prompt';
import { CloudError, createCloudProvider, wireMessage, type CloudFetch } from '@/providers/cloud';
import type { StreamEvent } from '@/providers/types';
import { check, done } from './helpers';

const sse = (chunks: string[]) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      for (const x of chunks) c.enqueue(new TextEncoder().encode(x));
      c.close();
    },
  });
const delta = (d: object) => `data: ${JSON.stringify({ choices: [{ delta: d }] })}\n\n`;
const opts = { modelId: 'nvidia:nvidia/nemotron-3-ultra-550b-a55b', mode: 'general' as const, deep: false, contextTokens: 32768 };

async function run(fetcher: CloudFetch, key: string | null = 'clave-secreta', modelId = opts.modelId) {
  const events: StreamEvent[] = [];
  const provider = createCloudProvider(fetcher, async () => key);
  try {
    for await (const ev of provider.stream([{ role: 'user', content: 'hola' }], { ...opts, modelId })) events.push(ev);
    return { events, error: null };
  } catch (e) {
    return { events, error: e as Error };
  }
}

(async () => {
  let seen: { url: string; auth: string | undefined; body: { model: string; stream: boolean } } | undefined;
  const line = delta({ content: 'Hola ' });
  const ok = await run(async (url, init) => {
    seen = { url, auth: init.headers.Authorization, body: JSON.parse(init.body) };
    // La primera línea llega partida en dos trozos.
    return { ok: true, status: 200, body: sse([delta({ reasoning_content: 'pienso' }), line.slice(0, 15), line.slice(15), delta({ content: 'mundo' }), 'data: [DONE]\n\n']) };
  });
  const text = ok.events.flatMap((e) => (e.type === 'token' ? [e.text] : [])).join('');
  check(text === 'Hola mundo' && ok.events.some((e) => e.type === 'thinking_delta'), 'respuesta en streaming y razonamiento aparte');
  check(ok.events.at(-1)?.type === 'done' && ok.events.some((e) => e.type === 'usage'), 'métricas y fin');
  check(
    seen!.url === 'https://integrate.api.nvidia.com/v1/chat/completions' && seen!.auth === 'Bearer clave-secreta' && seen!.body.model === modelById('nvidia:nvidia/nemotron-3-ultra-550b-a55b').cloud!.apiModel,
    'dirección, clave y modelo',
  );
  let sent: Record<string, unknown> = {};
  await run(async (_url, init) => {
    sent = JSON.parse(init.body) as Record<string, unknown>;
    return { ok: true, status: 200, body: sse(['data: [DONE]\n\n']) };
  }, 'clave-secreta', 'anthropic:claude-haiku-5-5');
  check(sent.model === 'claude-haiku-5-5' && !('temperature' in sent) && !('top_p' in sent), 'a Claude no se le manda temperatura (daba error 400)');
  const noKey = await run(async () => {
    throw new Error('no debe llamarse');
  }, null);
  check(noKey.error instanceof CloudError && noKey.error.message.includes('Falta la clave'), 'sin clave no sale nada');
  for (const [status, word] of [[401, 'no es válida'], [429, 'límite'], [404, 'ya no ofrece'], [500, '500']] as const) {
    const r = await run(async () => ({ ok: false, status, body: null }));
    check(r.error instanceof CloudError && r.error.message.includes(word) && !r.error.message.includes('clave-secreta'), `error ${status}`);
  }
  const offline = await run(async () => {
    throw new Error('Bearer clave-secreta');
  });
  check(offline.error instanceof CloudError && !offline.error.message.includes('clave-secreta'), 'S9: el error no lleva la clave');

  // Pollinations no pide clave: sin cabecera de autorización y con su ruta propia.
  let keyless: { url: string; auth: string | undefined } | undefined;
  const free = await run(
    async (url, init) => {
      keyless = { url, auth: init.headers.Authorization };
      return { ok: true, status: 200, body: sse([delta({ content: 'hola' }), 'data: [DONE]\n\n']) };
    },
    null,
    'pollinations:openai',
  );
  check(free.error === null && keyless?.url === 'https://text.pollinations.ai/openai/chat/completions' && keyless?.auth === undefined, 'sin clave: Pollinations responde sin cabecera de autorización');
  check(modelById('nvidia:nvidia/nemotron-3-ultra-550b-a55b').cloud?.provider === 'nvidia', 'el catálogo asigna cada modelo a su empresa');

  const block = extractOptions('¿Qué prefieres?\n```opciones\nUna web\n- Una app\n```');
  check(block.text === '¿Qué prefieres?' && block.options.join('|') === 'Una web|Una app', 'bloque de opciones');
  check(extractOptions('Elige:\n```opciones\nA').options.length === 1, 'bloque aún sin cerrar (streaming)');
  check(extractOptions('¿Con cuál sigo?\n\n1. **HTML**\n2. Python').options.join('|') === 'HTML|Python', 'pregunta y lista');
  check(extractOptions('Opciones:\n- Sí\n- No\n\n¿Te sirve alguna?').options.length === 2, 'lista y pregunta');
  check(extractOptions('Los pasos son:\n1. Instalar\n2. Abrir').options.length === 0, 'una lista sin pregunta no se convierte');
  const facts = '- 2019: fue subcampeón tras perder la final del torneo.\n- 2022: no se clasificó para la fase final.\n\n¿Te interesan más detalles?';
  check(extractOptions(facts).options.length === 0, 'datos largos seguidos de una pregunta no son botones');
  const choice = extractOptions('¿Con cuál sigo?\n\n- HTML\n- Python');
  check(choice.rest === '¿Con cuál sigo?', 'la lista convertida en botones no se repite en el texto');
  check(extractOptions('¿Ejemplo?\n- ' + 'x'.repeat(200) + '\n- b').options.length === 0, 'opciones demasiado largas: no');
  // P32-1: los modelos del teléfono copiaban el ejemplo; solo la nube recibe la instrucción.
  check(LOCAL_MODELS.every((m) => !systemPrompt(m.id).includes('Primera respuesta')), 'modelos del teléfono: sin ejemplo de opciones');
  check(systemPrompt(CLOUD_MODELS[0]!.id).includes('```opciones'), 'nube: conserva las opciones');
  // Se corta a mitad: se vuelve a pedir desde donde quedó, sin repetir.
const broken = (first: string) =>
  new ReadableStream<Uint8Array>({
    pull(c) {
      if (first) {
        c.enqueue(new TextEncoder().encode(first));
        first = '';
      } else c.error(new Error('red'));
    },
  });
const bodies: { messages: { role: string; content: string }[] }[] = [];
const retried = createCloudProvider(
  async (_url, init) => {
    bodies.push(JSON.parse(init.body) as (typeof bodies)[number]);
    return { ok: true, status: 200, body: bodies.length === 1 ? broken(delta({ content: 'Hola ' })) : sse([delta({ content: 'mundo' }), 'data: [DONE]\n\n']) };
  },
  async () => 'k',
  async () => {},
);
let resumed = '';
for await (const ev of retried.stream([{ role: 'user', content: 'saluda' }], opts)) if (ev.type === 'token') resumed += ev.text;
check(resumed === 'Hola mundo' && bodies.length === 2 && bodies[1]!.messages.length === 3 && bodies[1]!.messages[1]!.content === 'Hola ', 'retoma la respuesta cortada');
const wired = wireMessage({ role: 'user', content: '¿qué ves?', attachments: [{ kind: 'image', uri: 'data:image/png;base64,AAAA', name: 'x', mime: 'image/png' }] });
check(JSON.stringify(wired.content) === JSON.stringify([{ type: 'text', text: '¿qué ves?' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } }]), 'una imagen va como parte image_url');
check(wireMessage({ role: 'user', content: 'hola' }).content === 'hola', 'sin imagen, el contenido sigue siendo texto');

done();
})();
