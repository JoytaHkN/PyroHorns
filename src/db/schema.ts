import type { SqlDb } from './sql';

/**
 * Esquema de la base de conversaciones. Se versiona con `PRAGMA user_version`.
 * `messages.rid` es INTEGER PRIMARY KEY para que el índice FTS5 (contenido externo) no se
 * desincronice tras un VACUUM.
 */
const MIGRATIONS: string[] = [
  // v1
  `
  CREATE TABLE conversations (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    project_id TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    mode TEXT NOT NULL,
    deep INTEGER NOT NULL DEFAULT 0,
    model_id TEXT NOT NULL
  );
  CREATE TABLE messages (
    rid INTEGER PRIMARY KEY,
    id TEXT NOT NULL UNIQUE,
    conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    thinking TEXT,
    status TEXT,
    think_ms INTEGER,
    model_id TEXT,
    usage TEXT,
    tool_calls TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX messages_by_conversation ON messages(conversation_id, rid);
  CREATE TABLE projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  `,
  // v2: valoración de las respuestas (👍/👎)
  `
  ALTER TABLE messages ADD COLUMN feedback TEXT;
  `,
  // v3: búsqueda en internet (resultados y fuentes)
  `
  ALTER TABLE messages ADD COLUMN web TEXT;
  `,
  // v4: asistente (notas y tareas)
  `
  ALTER TABLE messages ADD COLUMN assist TEXT;
  CREATE TABLE items (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    text TEXT NOT NULL,
    due INTEGER,
    done INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  `,
  // v5: dictado («Oí: …» cuando la corrección cambió la frase)
  `
  ALTER TABLE messages ADD COLUMN heard TEXT;
  `,
  // v6: perfil que escribe el usuario para el asistente (P55-A)
  `
  CREATE TABLE perfil (
    id TEXT PRIMARY KEY,
    texto TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  `,
  // v7: campo del formulario de perfil (nombre, ciudad…); sin campo, es una nota libre
  `
  ALTER TABLE perfil ADD COLUMN campo TEXT;
  `,
  // v8: notas propias (F28-1): título y fecha de la última edición
  `
  ALTER TABLE items ADD COLUMN title TEXT;
  ALTER TABLE items ADD COLUMN updated_at INTEGER;
  `,
  // v9: agenda propia (F28-2)
  `
  CREATE TABLE events (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    start_at INTEGER NOT NULL,
    end_at INTEGER NOT NULL,
    all_day INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX events_by_start ON events(start_at);
  `,
  // v10: formas de decir aprendidas (P96, A2)
  `
  CREATE TABLE learned (
    id TEXT PRIMARY KEY,
    heard TEXT NOT NULL,
    meant TEXT NOT NULL,
    confirmed INTEGER NOT NULL DEFAULT 0,
    uses INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  `,
  // v11: resúmenes de conversaciones largas
  `
  ALTER TABLE conversations ADD COLUMN summaries TEXT;
  `,
  // v12: herramientas del agente
  `
  ALTER TABLE conversations ADD COLUMN tools TEXT;
  `,
  // v13: documentos y sus fragmentos con vector
  `
  CREATE TABLE docs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    chunks INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE doc_chunks (
    doc_id TEXT NOT NULL REFERENCES docs(id) ON DELETE CASCADE,
    pos INTEGER NOT NULL,
    text TEXT NOT NULL,
    vec TEXT NOT NULL,
    PRIMARY KEY (doc_id, pos)
  );
  `,
  // v14: tareas programadas
  `
  CREATE TABLE automations (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  );
  `,
  // v15: bibliotecas de documentos
  `
  ALTER TABLE docs ADD COLUMN library TEXT;
  ALTER TABLE docs ADD COLUMN source TEXT;
  ALTER TABLE docs ADD COLUMN stamp TEXT;
  `,
  // v16: finanzas (movimientos y presupuestos)
  `
  CREATE TABLE finance (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  );
  `,
  // v17: notas al estilo Open Keep (color, fijada, archivada, papelera, etiquetas, lista con casillas, recordatorio, orden), en JSON
  `
  ALTER TABLE items ADD COLUMN keep TEXT;
  `,
  // v18: Cuadernos y Bibliotecas RAG separados (compartían almacenamiento por `library`); lo de antes era de una biblioteca.
  `
  ALTER TABLE docs ADD COLUMN scope TEXT NOT NULL DEFAULT 'library';
  `,
  // v19: «Mi perfil»: el usuario decide si el asistente usa cada nota libre. Solo se agrega una columna: lo guardado queda igual y se sigue usando (1).
  `
  ALTER TABLE perfil ADD COLUMN compartir INTEGER NOT NULL DEFAULT 1;
  `,
  // v20: bitácora de proceso de cada respuesta (pasos reales del motor, en JSON)
  `
  ALTER TABLE messages ADD COLUMN steps TEXT;
  `,
  // v21: página de cada fragmento de un PDF (P061): la cita del cuaderno dice y abre la página
  `
  ALTER TABLE doc_chunks ADD COLUMN page INTEGER;
  `,
];

/** Búsqueda de texto completo. Se crea aparte para poder seguir sin ella si el motor no trae FTS5. */
const FTS = `
  CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(
    content, content='messages', content_rowid='rid', tokenize='unicode61 remove_diacritics 2'
  );
  CREATE TRIGGER IF NOT EXISTS messages_fts_ai AFTER INSERT ON messages BEGIN
    INSERT INTO messages_fts(rowid, content) VALUES (new.rid, new.content);
  END;
  CREATE TRIGGER IF NOT EXISTS messages_fts_ad AFTER DELETE ON messages BEGIN
    INSERT INTO messages_fts(messages_fts, rowid, content) VALUES ('delete', old.rid, old.content);
  END;
  CREATE TRIGGER IF NOT EXISTS messages_fts_au AFTER UPDATE OF content ON messages BEGIN
    INSERT INTO messages_fts(messages_fts, rowid, content) VALUES ('delete', old.rid, old.content);
    INSERT INTO messages_fts(rowid, content) VALUES (new.rid, new.content);
  END;
`;

export const SCHEMA_VERSION = MIGRATIONS.length;

/**
 * M7: si la base tiene datos y le faltan migraciones, se copia antes de tocarla. `copy` recibe la versión de la que parte.
 * El punto de control deja todo en el archivo principal, así la copia está completa.
 */
export async function backupBeforeMigrate(db: SqlDb, copy: (fromVersion: number) => Promise<void>): Promise<number | null> {
  const row = await db.get<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  if (current === 0 || current >= SCHEMA_VERSION) return null;
  await db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  await copy(current);
  return current;
}

/** De las copias de antes de actualizar solo se guarda la última: las viejas conservaban lo ya borrado. */
export function staleCopies(names: string[], main: string): string[] {
  const prefix = `${main}.copia-v`;
  const version = (name: string) => Number(name.slice(prefix.length));
  return names.filter((n) => n.startsWith(prefix)).sort((a, b) => version(b) - version(a)).slice(1);
}

/** Aplica las migraciones pendientes (hasta `target`, para las pruebas). Devuelve si la búsqueda FTS5 está disponible. */
export async function migrate(db: SqlDb, target = MIGRATIONS.length): Promise<{ fts: boolean }> {
  await db.exec('PRAGMA foreign_keys = ON;');
  const row = await db.get<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  for (let v = current; v < target; v++) {
    await db.transaction(async () => {
      await db.exec(MIGRATIONS[v]!);
      await db.exec(`PRAGMA user_version = ${v + 1};`);
    });
  }
  try {
    await db.exec(FTS);
    return { fts: true };
  } catch {
    return { fts: false };
  }
}
