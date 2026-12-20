import { LocalChatRepo, memoryStore } from '@/db/local-repo';
import type { ChatRepo, ConversationMeta } from '@/db/repo';
import { SCHEMA_VERSION, backupBeforeMigrate, migrate, staleCopies } from '@/db/schema';
import type { SqlDb } from '@/db/sql';
import { SqlChatRepo, ftsQuery } from '@/db/sql-repo';
import { check, done, nodeDb } from './helpers';

const meta = (id: string, over: Partial<ConversationMeta> = {}): ConversationMeta => ({
  id,
  title: 'Receta de pan',
  projectId: null,
  createdAt: 1,
  updatedAt: 1,
  agent: { mode: 'general', deep: false, modelId: 'lfm3-1.7b' },
  ...over,
});

/** Mismo contrato para el repositorio de Android (SQLite) y el del visor web. */
async function contract(name: string, r: ChatRepo) {
  await r.saveConversation(meta('c1'));
  await r.insertMessage('c1', { id: 'm1', role: 'user', content: '¿Cómo compongo una canción?', createdAt: 2 });
  await r.insertMessage('c1', { id: 'm2', role: 'assistant', content: '', createdAt: 3, status: 'streaming', modelId: 'lfm3-1.7b' });
  await r.updateMessage({
    id: 'm2',
    role: 'assistant',
    content: 'Empieza por la melodía.',
    createdAt: 3,
    status: 'streaming',
    thinking: 'pienso',
    modelId: 'lfm3-1.7b',
    usage: { promptTokens: 5, completionTokens: 4, ttftMs: 100, tokPerSec: 12.5 },
    toolCalls: [{ id: 't1', name: 'leer', args: '{"ruta":"a.txt"}' }],
  });

  let d = await r.loadAll();
  const c = d.conversations[0]!;
  check(d.conversations.length === 1 && c.messages.length === 2, `${name}: guarda conversación y mensajes`);
  check(c.updatedAt === 3, `${name}: insertar un mensaje actualiza la fecha de la conversación`);
  check(c.messages[0]!.content.startsWith('¿Cómo') && c.messages[1]!.id === 'm2', `${name}: orden de los mensajes`);
  const m2 = c.messages[1]!;
  check(m2.status === 'interrupted', `${name}: un streaming interrumpido se carga como interrumpido`);
  check(
    m2.thinking === 'pienso' && m2.usage?.tokPerSec === 12.5 && m2.modelId === 'lfm3-1.7b' && m2.toolCalls?.[0]?.name === 'leer',
    `${name}: razonamiento, métricas, modelo y herramientas`,
  );

  check((await r.search('cancion')).includes('c1'), `${name}: búsqueda sin tildes`);
  check((await r.search('MELODÍA')).includes('c1'), `${name}: búsqueda sin mayúsculas ni tildes`);
  check((await r.search('receta')).includes('c1'), `${name}: búsqueda en el título`);
  check((await r.search('xyz')).length === 0, `${name}: búsqueda sin resultados`);
  check((await r.search('"; DROP TABLE messages; --')).length === 0, `${name}: comillas y símbolos no rompen la búsqueda`);

  await r.saveProject({ id: 'p1', name: 'Cocina', createdAt: 5 });
  await r.saveConversation(meta('c1', { projectId: 'p1', updatedAt: 6 }));
  d = await r.loadAll();
  check(d.projects.length === 1 && d.conversations[0]!.projectId === 'p1', `${name}: proyectos`);
  await r.deleteProject('p1');
  d = await r.loadAll();
  check(d.projects.length === 0 && d.conversations[0]!.projectId === null, `${name}: borrar un proyecto libera sus conversaciones`);

  await r.deleteConversation('c1');
  check((await r.loadAll()).conversations.length === 0, `${name}: borrar conversación`);
  check((await r.search('melodia')).length === 0, `${name}: lo borrado deja de aparecer en la búsqueda`);

  await r.saveConversation(meta('c2'));
  await r.insertMessage('c2', { id: 'm3', role: 'user', content: 'hola', createdAt: 7 });
  await r.deleteAll();
  check((await r.loadAll()).conversations.length === 0, `${name}: borrar todo`);
}

async function sqlRepo(): Promise<{ db: SqlDb; repo: SqlChatRepo }> {
  const db = nodeDb();
  const { fts } = await migrate(db);
  return { db, repo: new SqlChatRepo(db, fts) };
}

(async () => {
  // M7: actualizar desde cada versión anterior conserva los datos, y antes se pide una copia.
  for (let from = 1; from < SCHEMA_VERSION; from++) {
    const old = nodeDb();
    await migrate(old, from);
    await old.run("INSERT INTO conversations (id, title, project_id, created_at, updated_at, mode, deep, model_id) VALUES ('c', 'Charla', NULL, 1, 2, 'general', 0, 'lfm3-1.7b')");
    await old.run("INSERT INTO messages (id, conversation_id, role, content, created_at) VALUES ('m', 'c', 'user', 'la cita del viernes', 3)");
    if (from >= 4) await old.run("INSERT INTO items (id, kind, text, done, created_at) VALUES ('i', 'note', 'comprar pan', 0, 4)");
    // «Mi perfil»: lo guardado antes de la columna `compartir` se conserva igual y se sigue usando.
    if (from >= 7) {
      await old.run("INSERT INTO perfil (id, texto, created_at, campo) VALUES ('p1', 'Ana', 1, 'nombre')");
      await old.run("INSERT INTO perfil (id, texto, created_at, campo) VALUES ('p2', 'Me gusta el ajedrez', 2, NULL)");
    }
    const copies: number[] = [];
    await backupBeforeMigrate(old, async (v) => void copies.push(v));
    await migrate(old);
    const repo = new SqlChatRepo(old, true);
    const data = await repo.loadAll();
    check(
      copies.join() === String(from) && data.conversations[0]?.messages[0]?.content === 'la cita del viernes' && (await repo.search('cita')).includes('c'),
      `desde la versión ${from}: copia previa, datos y búsqueda conservados`,
    );
    await repo.saveEvent({ id: 'e', title: 'Dentista', start: 1000, end: 2000, createdAt: 5 });
    await repo.saveEvent({ id: 'e', title: 'Dentista (cambiado)', start: 1000, end: 3000, allDay: true, notes: 'llevar radiografías', createdAt: 5 });
    const withEvent = await repo.loadAll();
    check(withEvent.events?.length === 1 && withEvent.events[0]!.title === 'Dentista (cambiado)' && withEvent.events[0]!.end === 3000 && withEvent.events[0]!.allDay === true && withEvent.events[0]!.notes === 'llevar radiografías', `desde la versión ${from}: la agenda propia guarda, cambia y carga`);
    await repo.deleteEvent('e');
    check(((await repo.loadAll()).events ?? []).length === 0, `desde la versión ${from}: la agenda propia borra`);
    if (from >= 4) check(data.items?.[0]?.text === 'comprar pan', `desde la versión ${from}: las notas se conservan`);
    if (from >= 7) {
      const prof = data.profile ?? [];
      check(prof.length === 2 && prof[0]!.text === 'Ana' && prof[0]!.field === 'nombre' && prof[1]!.text === 'Me gusta el ajedrez' && !prof[1]!.field, `desde la versión ${from}: el perfil se conserva`);
      check(prof.every((x) => x.share === undefined), `desde la versión ${from}: lo guardado antes se sigue compartiendo`);
      await repo.saveProfile({ ...prof[1]!, share: false });
      const off = ((await repo.loadAll()).profile ?? []).find((x) => x.id === 'p2');
      check(off?.share === false && off.text === 'Me gusta el ajedrez', `desde la versión ${from}: dejar de compartir una nota se guarda`);
      await repo.saveProfile({ id: 'p2', text: prof[1]!.text, createdAt: prof[1]!.createdAt });
      check((((await repo.loadAll()).profile ?? []).find((x) => x.id === 'p2'))?.share === undefined, `desde la versión ${from}: volver a compartir la nota se guarda`);
    }
    if (from >= 4) check(data.items?.[0]?.title === undefined && data.items?.[0]?.updatedAt === undefined, `desde la versión ${from}: sin título ni fecha de cambio todavía`);
  }
  const fresh = nodeDb();
  const none: number[] = [];
  await backupBeforeMigrate(fresh, async (v) => void none.push(v));
  await migrate(fresh);
  await backupBeforeMigrate(fresh, async (v) => void none.push(v));
  check(none.length === 0, 'una base nueva o al día no se copia');

  // Esquema y migraciones.
  const { db, repo } = await sqlRepo();
  const v = await db.get<{ user_version: number }>('PRAGMA user_version');
  check(v?.user_version === SCHEMA_VERSION, `esquema en la versión ${SCHEMA_VERSION}`);
  const again = await migrate(db);
  check(again.fts, 'migrar dos veces no falla');
  const fk = await db.get<{ foreign_keys: number }>('PRAGMA foreign_keys');
  check(fk?.foreign_keys === 1, 'claves foráneas activas (borrado en cascada)');

  await contract('SQLite', repo);
  const orphan = await db.get<{ n: number }>('SELECT count(*) AS n FROM messages');
  check(orphan?.n === 0, 'SQLite: no quedan mensajes huérfanos');

  // Búsqueda sin FTS5 (respaldo con LIKE).
  const { repo: likeRepo } = await sqlRepo();
  const noFts = new SqlChatRepo((likeRepo as unknown as { db: SqlDb }).db, false);
  await noFts.saveConversation(meta('x'));
  await noFts.insertMessage('x', { id: 'y', role: 'user', content: 'texto con 100% de _guiones_', createdAt: 2 });
  check((await noFts.search('100%')).includes('x'), 'sin FTS5: LIKE con % escapado');
  check((await noFts.search('_guiones_')).includes('x') && (await noFts.search('a_b')).length === 0, 'sin FTS5: _ escapado');

  check(ftsQuery('hola "mundo"') === '"hola"* """mundo"""*', 'consulta FTS5 con comillas escapadas');
  check(ftsQuery('  ;; -- ') === '', 'consulta FTS5 sin palabras queda vacía');

  // Visor web: mismo contrato y persistencia en el almacén del navegador.
  const store = memoryStore();
  const local = new LocalChatRepo(store, 0);
  await contract('Web', local);
  await local.saveConversation(meta('w1', { title: 'Persistente' }));
  local.flush();
  const reopened = await new LocalChatRepo(store).loadAll();
  check(reopened.conversations[0]?.title === 'Persistente', 'Web: los datos sobreviven a recargar');

  {
  // Documentos: se guardan, solo salen los fragmentos de los activos y al quitar el documento se borran.
  const { repo: docs } = await sqlRepo();
  const doc = { id: 'd1', name: 'a.pdf', active: true, chunks: 2, createdAt: 5 };
  await docs.saveDoc(doc, [{ docId: 'd1', pos: 0, text: 'uno', vec: 'AA==' }, { docId: 'd1', pos: 1, text: 'dos', vec: 'AQ==' }]);
  check((await docs.loadAll()).docs?.[0]?.name === 'a.pdf' && (await docs.activeChunks()).length === 2, 'documento y fragmentos guardados');
  await docs.saveDoc({ ...doc, active: false });
  check((await docs.activeChunks()).length === 0, 'apagado: no se buscan');
  await docs.saveDoc(doc);
  check((await docs.activeChunks()).length === 2, 'cambiar el interruptor no borra los fragmentos');
  await docs.saveDoc({ ...doc, library: 'Redes', source: 'content://a', stamp: '1:2' });
  const kept = (await docs.loadAll()).docs?.[0];
  check(kept?.library === 'Redes' && kept.stamp === '1:2' && (await docs.chunksOf('d1')).length === 2, 'biblioteca guardada con sus fragmentos');
  await docs.deleteDoc('d1');
  check((await docs.loadAll()).docs?.length === 0 && (await docs.activeChunks()).length === 0, 'quitar borra todo');
}
{
  const { repo: r } = await sqlRepo();
  await r.saveAutomation({ id: 't1', name: 'Noticias', prompt: 'x', hour: 8, minute: 0, weekdays: true, web: true, tools: ['notas'], enabled: true, createdAt: 1 });
  check((await r.loadAll()).automations?.[0]?.tools.join() === 'notas', 'tarea programada guardada');
  await r.deleteAutomation('t1');
  check((await r.loadAll()).automations?.length === 0, 'tarea borrada');
}
const stale = staleCopies(['p.db', 'p.db.copia-v9', 'p.db.copia-v15', 'p.db.copia-v2', 'p.db.ilegible-x'], 'p.db');
check(stale.join() === 'p.db.copia-v9,p.db.copia-v2' && staleCopies(['p.db.copia-v3'], 'p.db').length === 0, 'de las copias de la base queda la última');
done();
})();
