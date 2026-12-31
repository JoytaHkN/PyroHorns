import { modelForMode } from '@/data/agents';
import { estimateRamGiB, fitsInMemory, modelById } from '@/data/models';
import { migrate } from '@/db/schema';
import { SqlChatRepo } from '@/db/sql-repo';
import { currentAgent, regenerate, runAutomation, runTool, send, setEmbedder, setPainter, setProvider, setToolHost, stop } from '@/lib/engine';
import { MockProvider } from '@/providers/mock';
import { usageLine } from '@/lib/stats';
import { attachRepo, flushWrites, searchConversations, useChat } from '@/store/chat';
import { activeModelId, useSettings } from '@/store/settings';
import { check, done, nodeDb } from './helpers';

const conv = (id: string) => useChat.getState().conversations.find((c) => c.id === id)!;

(async () => {
  // D1: el modo elige el modelo.
  check(
    modelForMode('general').id === 'lfm3-1.7b' &&
      modelForMode('plan').id === 'lfm3-1.7b' &&
      modelForMode('code').id === 'qwen3-1.7b-libre' &&
      modelForMode('debug').id === 'qwen3-1.7b' &&
      modelForMode('red').id === 'cybersecqwen-4b' &&
      modelForMode('blue').id === 'cybersecqwen-4b',
    'el modo elige el modelo (D1)',
  );

  // Regla de memoria (PLAN, sección 3).
  const lfm = estimateRamGiB(modelById('lfm3-1.7b'), 8192);
  check(lfm > 1.4 && lfm < 1.6, `LFM3 con 8K ≈ 1,5 GiB (${lfm.toFixed(2)})`);
  check(!fitsInMemory(modelById('phi-3.5-mini'), 8192, 4), 'Phi-3.5 con 8K no cabe con 4 GiB libres');
  check(fitsInMemory(modelById('cybersecqwen-4b'), 4096, 4.2), 'CyberSecQwen con 4K cabe con 4,2 GiB libres');

  // Ajustes: modo, modelo manual (Avanzado) y Profundo.
  const s = useSettings.getState();
  s.setMode('code');
  check(activeModelId(useSettings.getState()) === 'qwen3-1.7b-libre', 'Programación usa Qwen3 sin restricciones');
  useSettings.getState().setModelOverride('lfm3-1.7b');
  check(activeModelId(useSettings.getState()) === 'lfm3-1.7b', 'modelo manual en Avanzado');
  useSettings.getState().setMode('red');
  check(
    useSettings.getState().modelOverride === null && activeModelId(useSettings.getState()) === 'cybersecqwen-4b',
    'cambiar de modo vuelve al modelo automático',
  );
  useSettings.getState().toggleDeep();
  check(useSettings.getState().deep, 'interruptor Profundo');

  // Persistencia real en SQLite (las mismas consultas que en Android).
  const db = nodeDb();
  const { fts } = await migrate(db);
  check(fts, 'FTS5 disponible');
  attachRepo(new SqlChatRepo(db, fts));

  useSettings.getState().setMode('code');
  useSettings.getState().setDeep(true);
  const id = await send('¿Cómo invierto una lista en Python?');
  await flushWrites();
  let c = conv(id);
  const ai = c.messages[1]!;
  check(c.messages.length === 2, 'mensaje del usuario + respuesta');
  check(ai.status === 'done' && ai.content.includes('Qwen3 1.7B'), 'streaming completo con el modelo del modo');
  check(!!ai.thinking && ai.thinking.length > 20, 'Profundo: razonamiento separado de la respuesta');
  check((ai.thinkMs ?? 0) > 0, 'Pensó N s: tiempo del razonamiento');
  check((ai.usage?.tokPerSec ?? 0) > 0 && (ai.usage?.completionTokens ?? 0) > 0, 'métricas de la respuesta');
  check(ai.modelId === 'qwen3-1.7b-libre', 'modelo registrado en el mensaje');
  check(c.agent.mode === 'code' && c.agent.deep && c.agent.modelId === 'qwen3-1.7b-libre', 'instantánea del agente');
  check(c.title.startsWith('¿Cómo invierto'), 'título automático');

  const reloaded = (await new SqlChatRepo(db, fts).loadAll()).conversations.find((x) => x.id === id)!;
  const rai = reloaded.messages[1]!;
  check(
    reloaded.messages.length === 2 &&
      rai.content === ai.content &&
      rai.thinking === ai.thinking &&
      rai.usage?.completionTokens === ai.usage?.completionTokens &&
      rai.status === 'done',
    'lo guardado en SQLite coincide con la memoria',
  );
  check(reloaded.agent.deep && reloaded.agent.modelId === 'qwen3-1.7b-libre', 'instantánea del agente guardada');

  check((ai.usage?.totalMs ?? 0) > 0, 'tiempo total de la respuesta');
  check(
    usageLine({ promptTokens: 1, completionTokens: 149, ttftMs: 1, tokPerSec: 4.3, totalMs: 34100 }) ===
      '149 tokens · 34 s · 4,3 tok/s',
    'línea de métricas',
  );

  // Valoración y rama.
  useChat.getState().patchMessage(id, ai.id, { feedback: 'up' });
  const branched = useChat.getState().branch(id, ai.id)!;
  await flushWrites();
  check(
    conv(branched).messages.length === 2 && conv(branched).title.endsWith('(rama)') && conv(branched).messages[1]!.id !== ai.id,
    'ramificar copia la conversación hasta ese mensaje',
  );
  const saved = (await new SqlChatRepo(db, fts).loadAll()).conversations;
  check(saved.find((x) => x.id === id)!.messages[1]!.feedback === 'up', 'la valoración se guarda');
  check(saved.find((x) => x.id === branched)!.messages.length === 2, 'la rama se guarda');

  // Regenerar sustituye la última respuesta sin duplicar mensajes.
  await regenerate(branched);
  await flushWrites();
  check(
    conv(branched).messages.length === 2 && conv(branched).messages[1]!.status === 'done' && !conv(branched).messages[1]!.feedback,
    'regenerar sustituye la respuesta',
  );
  useChat.getState().select(id);

  // Detener a mitad.
  const p = send('segundo mensaje', id);
  setTimeout(() => stop(id), 700);
  await p;
  await flushWrites();
  c = conv(id);
  check(c.messages.length === 4 && c.messages[3]!.status === 'stopped', 'detener generación');
  const r2 = (await new SqlChatRepo(db, fts).loadAll()).conversations.find((x) => x.id === id)!;
  check(r2.messages[3]?.status === 'stopped', 'el estado detenido se guarda');

  // El motor del teléfono, al detenerlo, termina sin lanzar error: queda detenida y no se ejecuta nada a medias.
  const nid = useChat.getState().newConversation(currentAgent());
  setProvider({
    id: 'como-el-nativo',
    async *stream() {
      yield { type: 'token' as const, text: '```accion\ntipo: nota\ntexto: pan\n```' };
      stop(nid);
      yield { type: 'done' as const };
    },
  });
  await send('necesito que organices una reunión con el equipo el viernes', nid);
  setProvider(MockProvider);
  const halted = conv(nid).messages[1]!;
  check(halted.status === 'stopped' && !halted.toolCalls?.length && halted.content.includes('pan'), 'detener sin error del motor: detenida y sin acciones');
  useChat.getState().remove(nid);
  useChat.getState().select(id);

  // P074: tras «Detener», los tokens que sigan llegando no se añaden ni reponen «streaming» (antes el botón parecía no reaccionar).
  const sid = useChat.getState().newConversation(currentAgent());
  setProvider({
    id: 'sigue-tras-parar',
    async *stream() {
      yield { type: 'token' as const, text: 'hola' };
      stop(sid);
      yield { type: 'token' as const, text: ' y más' };
      yield { type: 'token' as const, text: ' y más' };
      yield { type: 'done' as const };
    },
  });
  await send('cuéntame algo largo', sid);
  setProvider(MockProvider);
  const corte = conv(sid).messages[1]!;
  check(corte.status === 'stopped', 'P074: tras parar, la respuesta queda detenida');
  check(corte.content === 'hola', 'P074: no se añade el texto que llega después de parar');
  useChat.getState().remove(sid);
  useChat.getState().select(id);

  // Búsqueda (FTS5, sin mayúsculas ni tildes).
  check((await searchConversations('python')).includes(id), 'búsqueda encuentra la conversación');
  check((await searchConversations('INVIÉRTO')).includes(id), 'búsqueda sin mayúsculas ni tildes');
  check((await searchConversations('zzzz')).length === 0, 'búsqueda sin resultados');

  // Borrar.
  useChat.getState().remove(branched);
  useChat.getState().select(id);
  useChat.getState().remove(id);
  await flushWrites();
  const after = await new SqlChatRepo(db, fts).loadAll();
  const left = await db.get<{ n: number }>('SELECT count(*) AS n FROM messages');
  check(after.conversations.length === 0 && left?.n === 0, 'borrar conversación (y sus mensajes en cascada)');
  check(useChat.getState().activeId === null, 'sin conversación activa tras borrar');

  // Internet: los resultados acompañan a la pregunta y las fuentes a la respuesta.
  useSettings.getState().setSearchEngine('ddg'); // aquí se prueba el flujo con DuckDuckGo
  const realFetch = globalThis.fetch;
  let searches = 0;
  globalThis.fetch = (async () => {
    searches++;
    return new Response(
      '<h2 class="result__title"><a href="https://fuente.example/a">Fuente</a></h2><a class="result__snippet">dato</a>',
      { status: 200 },
    );
  }) as typeof fetch;
  const wid = await send('¿Qué pasó hoy?', null, { web: true });
  await flushWrites();
  const found = (await new SqlChatRepo(db, fts).loadAll()).conversations.find((x) => x.id === wid)!;
  check(!!found.messages[0]!.web?.context?.includes('[1] Fuente. dato'), 'los resultados se guardan con la pregunta');
  check(found.messages[1]!.web?.sources?.[0]?.url === 'https://fuente.example/a', 'las fuentes se guardan con la respuesta');
  await regenerate(wid);
  check(searches === 1 && conv(wid).messages[1]!.web?.sources?.length === 1, 'regenerar reutiliza la búsqueda');
  await send('sin internet', wid);
  check(searches === 1, 'sin el botón no se busca');

  // 112: «léeme la página» tras una respuesta con fuentes abre ESA página, sin buscar la frase y sin tener que volver a tocar el globo.
  const opened: string[] = [];
  globalThis.fetch = (async (url: unknown) => {
    opened.push(String(url));
    return new Response(`<p>${'La página cuenta el dato con detalle. '.repeat(10)}</p>`, { status: 200, headers: { 'content-type': 'text/html' } });
  }) as typeof fetch;
  await send('Léeme la página', wid);
  const asked = conv(wid).messages.at(-2)!;
  check(opened.join() === 'https://fuente.example/a', '112: abre la fuente de la respuesta anterior, no busca «léeme la página»');
  check(!!asked.web?.context?.includes('La página cuenta el dato') && conv(wid).messages.at(-1)!.web?.sources?.[0]?.url === 'https://fuente.example/a', '112: el modelo recibe el texto y la respuesta muestra la fuente');
  const lone = await send('léeme la página', null);
  check(opened.length === 1 && conv(lone).messages.at(-1)!.content.includes('globo'), '112: sin una búsqueda antes, explica cómo hacerlo');

  // Bloqueo: se informa y no se responde como si hubiera buscado.
  globalThis.fetch = (async () => new Response('<div class="anomaly"></div>', { status: 202 })) as typeof fetch;
  const bid = await send('otra', null, { web: true });
  const failed = conv(bid).messages[1]!;
  check(failed.status === 'error' && failed.content.includes('bloqueó') && !failed.web, 'bloqueo de DuckDuckGo visible en el chat');
  // Un mensaje largo se convierte en una búsqueda corta antes de salir del teléfono.
  let sent = '';
  globalThis.fetch = (async (url: unknown) => {
    sent = String(url);
    return new Response('<h2 class="result__title"><a href="https://fuente.example/b">Otra</a></h2>', { status: 200 });
  }) as typeof fetch;
  setProvider({ ...MockProvider, complete: async () => 'Búsqueda: modelos para celular' });
  const qid = await send('me podrias buscar en internes si ahi algun modelo como tu para el celular', null, { web: true });
  check(conv(qid).messages[1]!.web?.query === 'modelos para celular', 'la consulta resumida se muestra con la respuesta');
  check(sent.endsWith('?q=modelos%20para%20celular'), 'al buscador sale la consulta resumida');
  setProvider(MockProvider);
  globalThis.fetch = realFetch;

  // Visto en el móvil: el modelo del chat no cabía en memoria y el generador recibió la frase en español (dibujó una mujer).
  let painted = '';
  const tried: string[] = [];
  setPainter({ run: async (p) => ((painted = p), { uri: 'file:///x.png', label: 'prueba' }), cancel: () => {} });
  setProvider({
    ...MockProvider,
    complete: async (_m, o) => {
      tried.push(o.modelId);
      if (tried.length === 1) throw new Error('No cabe en memoria');
      return 'the first world war';
    },
  });
  await send('@dibuja una imagen de la 1ra guerra mundial', null);
  check(tried.length === 2 && tried[1] !== tried[0] && ['qwen3-1.7b', 'lfm3-1.7b'].includes(tried[1]!) && painted.startsWith('the first world war'), 'si el modelo del chat no cabe, traduce uno pequeño');
  painted = '';
  setProvider({ ...MockProvider, complete: async () => '' });
  const none = await send('@dibuja la cordillera', null);
  check(painted === '' && conv(none).messages.at(-1)!.content.includes('no generé la imagen'), 'sin traducción no se dibuja en español');
  setProvider(MockProvider);
  setPainter(null);

  // v1 etapa 2: la respuesta pide una herramienta, se hace según el permiso y el resultado vuelve al modelo.
  const replies = ['```herramienta\nleer: lista.txt\n```', 'La lista dice pan y leche.'];
  let seen = '';
  const script = {
    ...MockProvider,
    stream: async function* (history: { content: string }[]) {
      seen = history.at(-1)!.content;
      yield { type: 'token' as const, text: replies.shift() ?? 'fin' };
      yield { type: 'done' as const };
    },
  };
  const written: string[] = [];
  setToolHost({ list: async () => '', read: async () => 'pan, leche', write: async (p2) => (written.push(p2), { done: 'Creado', undo: 'u' }), undo: async () => {} });
  setProvider(script as never);
  useSettings.getState().setTools('edits');
  const tid = await send('lee lista.txt', null);
  const msgs = conv(tid).messages;
  check(msgs.length === 4 && msgs[1]!.toolCalls?.[0]?.status === 'done' && seen.startsWith('[Resultado de herramienta]') && seen.includes('pan, leche') && msgs[3]!.content.includes('pan y leche'), 'herramienta sola: el resultado vuelve al modelo');
  replies.push('```herramienta\nescribir: a.txt\nhola\n```');
  useSettings.getState().setTools('ask');
  const aid = await send('crea a.txt', null);
  check(conv(aid).messages[1]!.toolCalls?.[0]?.status === 'pending' && written.length === 0, '«Preguntar» espera el toque');
  replies.push('listo');
  await runTool(aid, conv(aid).messages[1]!.id, conv(aid).messages[1]!.toolCalls![0]!.id);
  check(written.join() === 'a.txt' && conv(aid).messages[1]!.toolCalls?.[0]?.ref === 'u', 'al tocar «Hacer» se hace y queda «Deshacer»');
  // El caso del móvil: herramientas apagadas → ofrece encenderlas; encendidas, guarda y ejecuta sin fiarse del modelo.
  const ran: string[] = [];
  const files: string[] = [];
  setToolHost({ list: async () => '', read: async () => '', write: async (path) => (files.push(path), { done: 'Creado', undo: 'u' }), undo: async () => {}, linux: () => true, run: async (c) => (ran.push(c), 'Terminó bien\nHola') });
  useSettings.getState().setTools('off');
  replies.length = 0;
  replies.push('```python\nprint("Hola")\n```');
  const pid = await send('crea saludo.py que imprima hola', null);
  await send('Ejecutalo', pid);
  check(ran.length === 0 && conv(pid).messages.at(-1)!.content.includes('apagadas'), 'apagadas: no finge, ofrece encenderlas');
  await send('Sí, sin preguntar', pid);
  const last = conv(pid).messages.at(-1)!;
  check(ran.length === 1 && ran[0]!.includes('cat > saludo.py') && last.toolCalls?.[0]?.status === 'done' && !!last.toolCalls[0].result?.includes('Hola'), 'al encender, ejecuta y muestra la salida real');
  replies.push('```python\nprint("Chao")\n```');
  await send('crea chao.py que diga chao', null);
  check(files.join() === 'chao.py', '«crea X.py» guarda el archivo aunque el modelo solo muestre el código');
  useSettings.getState().setTools('edits');
  replies.push('```python\nprint("Uno")\n```');
  const kid = await send('crea uno.py que diga uno', null);
  await send('ejecútalo', kid);
  check(ran.at(-1) === 'python3 uno.py', 'si ya se guardó, se ejecuta el archivo sin pisar tus cambios');
  useSettings.getState().setTools('off');
  setToolHost(null);
  setProvider(MockProvider);

  // v1 etapa 3: con «Documentos» encendido, lo parecido llega al modelo con su archivo.
  useChat.getState().saveDoc({ id: 'd1', name: 'manual.pdf', active: true, chunks: 1, createdAt: 1 }, []);
  useSettings.getState().setUseDocs(true);
  setEmbedder(async () => [[1, 0]]);
  const noDocs = await send('hola', null);
  check(!conv(noDocs).messages[0]!.assist && !conv(noDocs).messages[1]!.web, 'sin nada parecido, la pregunta va tal cual');
  useSettings.getState().setUseDocs(false);
  setEmbedder(null);

  // v1 etapa 5: una tarea programada solo usa sus herramientas y deja la conversación sin ellas.
  const taskReplies = ['```herramienta\nejecutar: ls\n```'];
  const executed: string[] = [];
  setToolHost({ list: async () => '', read: async () => '', write: async () => ({ done: '', undo: '' }), undo: async () => {}, linux: () => true, run: async (c) => (executed.push(c), 'ok') });
  setProvider({ ...MockProvider, stream: async function* () { yield { type: 'token' as const, text: taskReplies.shift() ?? 'fin' }; yield { type: 'done' as const }; } } as never);
  useChat.getState().saveAutomation({ id: 'a1', name: 'Revisar', prompt: 'mira los archivos', hour: 8, minute: 0, weekdays: false, web: false, tools: ['notas'], enabled: true, createdAt: 1 });
  const ranTask = await runAutomation('a1');
  check(executed.length === 0 && !!ranTask && conv(ranTask).title === 'Revisar' && !conv(ranTask).agent.tools, 'la tarea no usa lo que no se le dio y no deja permisos puestos');
  setToolHost(null);
  setProvider(MockProvider);

  done();
})();
