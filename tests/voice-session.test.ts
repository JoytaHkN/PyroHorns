import { matchChoice } from '@/lib/assistant/contacts';
// P34: el modo de voz sin micrófono ni voz, y lo que se lee de cada respuesta.
import { replyFrom, speakableText, splitSentences, webRequest, type VoiceReply } from '@/lib/voice/sentences';
import { createVoiceSession, type VoiceDeps, type VoicePhase } from '@/lib/voice/session';
import type { Message, ToolCall } from '@/types/chat';
import { check, done } from './helpers';

const tick = () => new Promise((r) => setTimeout(r, 0));

(async () => {
  check(splitSentences('Hola. ¿Qué tal? Bien', false).join('|') === 'Hola.|¿Qué tal?', 'mientras llega, solo frases completas');
  check(splitSentences('Pesa 3.', false).length === 0 && splitSentences('Pesa 3.5 kg. ', false).join() === 'Pesa 3.5 kg.', 'un número a medias no corta');
  check(splitSentences('Sin punto final', true).join() === 'Sin punto final', 'al terminar se lee el resto');
  check(speakableText('Claro.\n```python\nprint(1)') === 'Claro.', 'un bloque de código a medias no se lee');
  check(speakableText('Hecho.\n```accion\ntipo: nota\ntexto: x\n```') === 'Hecho.', 'ni los bloques de acción');
  const web = webRequest('Busca en internet, el clima en Santiago');
  check(web.web && web.text === 'el clima en Santiago', '«busca en internet …» activa la búsqueda');
  check(!webRequest('busca mis notas').web && !webRequest('busca en internet').web, 'otras frases no');

  const msg = (role: Message['role'], content: string, toolCalls?: ToolCall[]): Message => ({ id: content || role, role, content, createdAt: 1, ...(toolCalls ? { toolCalls } : {}) });
  const call: ToolCall = { id: 'c', name: 'call', args: JSON.stringify({ type: 'call', name: 'Ana', channel: 'phone' }), status: 'pending' };
  check(replyFrom([msg('user', 'a'), msg('assistant', 'Hola.')], 0)?.text === 'Hola.', 'la respuesta nueva');
  check(replyFrom([msg('user', 'llama'), msg('assistant', '', [call])], 0)?.extra.includes('Di sí o no') === true, 'una acción pendiente se pregunta');
  const choosing: ToolCall = { ...call, status: 'choose', result: 'Elige.', choices: ['Ana Soto', 'Ana Ruiz'] };
  check(replyFrom([msg('user', 'llama'), msg('assistant', '', [choosing])], 0)?.extra === 'Hay 2 personas con ese nombre. Escoge una tocándola o di su número.', 'con voz no se dicen los nombres: se pide escoger');
  const decided = [msg('user', 'x'), msg('assistant', '', [{ ...call, status: 'done', result: 'Marcador abierto.' }]), msg('user', 'sí')];
  const after = replyFrom(decided, 2);
  check(after?.text === '' && after.extra === 'Marcador abierto.', '«sí» cuenta cómo quedó la acción anterior');

  const listens: ((v: { text: string }) => void)[] = [];
  const said: string[] = [];
  const speech: (() => void)[] = [];
  const sends: [string, boolean][] = [];
  const phases: VoicePhase[] = [];
  let reply: VoiceReply | null = null;
  let changed = () => {};
  let finishSend = () => {};
  let cancelled = 0;
  let hushed = 0;
  let stopped = 0;
  let discarded = 0;
  const deps: VoiceDeps = {
    listen: () => new Promise((resolve) => listens.push(resolve)),
    stopMic: () => void stopped++,
    discardMic: () => void discarded++,
    send: (text, useWeb) => {
      sends.push([text, useWeb]);
      reply = null;
      return new Promise<void>((resolve) => (finishSend = resolve));
    },
    reply: () => reply,
    watch: (cb) => {
      changed = cb;
      return () => (changed = () => {});
    },
    say: (sentence, end) => {
      said.push(sentence);
      speech.push(end);
    },
    hush: () => void hushed++,
    cancel: () => {
      cancelled++;
      finishSend();
    },
    foreground: () => Promise.resolve(),
  };
  const session = createVoiceSession(deps, (p) => p.phase && phases.push(p.phase));
  const hear = async (text: string) => {
    listens.shift()!({ text });
    await tick();
  };
  session.start();
  await tick();
  check(listens.length === 1 && phases.at(-1) === 'listening', 'al abrir, escucha');
  await hear('');
  check(listens.length === 1 && sends.length === 0, 'silencio: no envía y vuelve a escuchar');
  session.recorded();
  check(phases.at(-1) === 'transcribing', 'al cortar la grabación: transcribiendo');
  await hear('Busca en internet el clima');
  check(sends[0]?.join() === 'el clima,true' && phases.at(-1) === 'thinking', 'envía con internet y piensa');
  reply = { text: 'Hace sol. Y cal', extra: '' };
  changed();
  check(said.join('|') === 'Hace sol.' && phases.at(-1) === 'speaking', 'lee la primera frase mientras genera');
  reply = { text: 'Hace sol. Y calor.', extra: '¿Algo más?' };
  finishSend();
  await tick();
  check(said.join('|') === 'Hace sol.|Y calor.|¿Algo más?' && listens.length === 0, 'al terminar lee el resto y no escucha mientras habla');
  speech.splice(0).forEach((end) => end());
  await tick();
  check(listens.length === 1, 'cuando acaba de hablar, vuelve a escuchar');

  said.length = 0;
  await hear('cuenta algo');
  reply = { text: 'Uno. Dos. ', extra: '' };
  changed();
  session.tap();
  await tick();
  check(hushed === 1 && cancelled === 1 && listens.length === 1 && said.length === 2, 'tocar el círculo mientras habla: calla, detiene y vuelve a escuchar');
  session.tap();
  check(stopped === 1 && hushed === 1 && listens.length === 1, 'tocar el círculo mientras escucha: termina de grabar, sin cerrar');

  const before = sends.length;
  session.background();
  await hear('grabado a medias');
  check(discarded === 1 && sends.length === before && listens.length === 1, 'al pasar a segundo plano, lo grabado se descarta sin transcribir');
  session.close();
  check(discarded === 2, 'al cerrar, lo grabado no se transcribe');
  await hear('después de cerrar');
  check(sends.length === before && listens.length === 0, 'cerrado: no envía ni vuelve a escuchar');

  check(matchChoice('2', ['Ana Soto', 'Ana Ruiz']) === 'Ana Ruiz' && matchChoice('número 1', ['Ana Soto', 'Ana Ruiz']) === 'Ana Soto', 'elegir por número');
done();
})();
