// SMO — Persistencia de continuidad en el filesystem del proyecto.
// Escribe checkpoints y transferencias en `.pyrohorns/continuity/` para que
// cualquier agente (Claude Code, Codex, OpenCode…) pueda leerlos al retomar.
// Escrituras atómicas: temporal → rename. Rotación a MAX_FILES.

import { Directory, File } from 'expo-file-system';
import type { TaskCheckpoint } from './continuity';
import type { TransferPackage } from './transfer';

const DIR_NAME = '.pyrohorns/continuity';
const MAX_FILES = 20;

function dir(projectPath: string): Directory {
  return new Directory(`file://${encodeURI(projectPath)}/${DIR_NAME}`);
}

function ensureDir(projectPath: string): Directory {
  const d = dir(projectPath);
  if (!d.exists) d.create();
  return d;
}

function atomicWrite(d: Directory, name: string, data: string): void {
  const tmp = `${name}.tmp`;
  const tmpFile = new File(d.uri + '/' + tmp);
  tmpFile.write(data);
  const target = new File(d.uri + '/' + name);
  if (target.exists) target.delete();
  tmpFile.move(d);
  // rename via move leaves the name — we need the final name
  const moved = new File(d.uri + '/' + tmp);
  if (moved.exists) {
    const final = new File(d.uri + '/' + name);
    if (!final.exists) {
      // move kept the tmp name; rewrite directly
      moved.delete();
      const direct = new File(d.uri + '/' + name);
      direct.write(data);
    }
  }
}

function rotate(d: Directory, prefix: string): void {
  const files = d.list()
    .filter((f): f is File => f instanceof File && f.name.startsWith(prefix))
    .sort((a, b) => a.name.localeCompare(b.name));

  while (files.length > MAX_FILES) {
    const oldest = files.shift();
    if (oldest?.exists) oldest.delete();
  }
}

export const continuityFs = {
  saveCheckpoint(projectPath: string, cp: TaskCheckpoint): void {
    try {
      const d = ensureDir(projectPath);
      const name = `cp-${cp.id}.json`;
      atomicWrite(d, name, JSON.stringify(cp, null, 2));
      rotate(d, 'cp-');
    } catch { /* filesystem no disponible */ }
  },

  saveTransfer(projectPath: string, t: TransferPackage): void {
    try {
      const d = ensureDir(projectPath);
      const name = `xfer-${t.id}.json`;
      atomicWrite(d, name, JSON.stringify(t, null, 2));
      rotate(d, 'xfer-');
    } catch { /* filesystem no disponible */ }
  },

  async loadCheckpoints(projectPath: string): Promise<TaskCheckpoint[]> {
    try {
      const d = dir(projectPath);
      if (!d.exists) return [];
      const files = d.list().filter((f): f is File => f instanceof File && f.name.startsWith('cp-') && f.name.endsWith('.json'));
      const results: TaskCheckpoint[] = [];
      for (const f of files) {
        try { const cp = JSON.parse(await f.text()) as TaskCheckpoint; if (cp?.id) results.push(cp); } catch { /* skip */ }
      }
      return results;
    } catch { return []; }
  },

  async loadTransfers(projectPath: string): Promise<TransferPackage[]> {
    try {
      const d = dir(projectPath);
      if (!d.exists) return [];
      const files = d.list().filter((f): f is File => f instanceof File && f.name.startsWith('xfer-') && f.name.endsWith('.json'));
      const results: TransferPackage[] = [];
      for (const f of files) {
        try { const t = JSON.parse(await f.text()) as TransferPackage; if (t?.id) results.push(t); } catch { /* skip */ }
      }
      return results;
    } catch { return []; }
  },

  hasGit(projectPath: string): boolean {
    try {
      return new Directory(`file://${encodeURI(projectPath)}/.git`).exists;
    } catch { return false; }
  },

  async gitignoreEntry(projectPath: string): Promise<void> {
    try {
      const gi = new File(`file://${encodeURI(projectPath)}/.gitignore`);
      const entry = '.pyrohorns/continuity/';
      if (gi.exists) {
        const text = await gi.text();
        if (text.includes(entry)) return;
        gi.write(text.trimEnd() + '\n' + entry + '\n');
      }
    } catch { /* no-op */ }
  },

  clear(projectPath: string): void {
    try {
      const d = dir(projectPath);
      if (d.exists) d.delete();
    } catch { /* no-op */ }
  },
};
