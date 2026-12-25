/** Copia de seguridad y exportación de Finanzas (como las de Tally): un JSON con todo y un CSV para una planilla. Puro. */
import { accounts, loans } from './cuentas';
import type { MoneyRecord } from './finanzas';
import { ledger } from './historial';

export const BACKUP_APP = 'pyrohorns-finanzas';
export const BACKUP_VERSION = 1;
export const BACKUP_FILE = 'PyroHorns finanzas respaldo.json';

const TYPES = new Set(['mov', 'presupuesto', 'cuenta', 'transfer', 'ajuste', 'prestamo', 'activo', 'pago-fijo', 'pago-mes']);

export interface Backup {
  app: string;
  version: number;
  at: number;
  records: MoneyRecord[];
  categories?: { gasto: string[]; ingreso: string[] };
}

export function toBackup(records: MoneyRecord[], categories: Backup['categories'], at = Date.now()): string {
  return JSON.stringify({ app: BACKUP_APP, version: BACKUP_VERSION, at, records, ...(categories ? { categories } : {}) } satisfies Backup, null, 1);
}

/** Lee un respaldo: null si no es de Finanzas o está dañado. Descarta registros sin forma de registro. */
export function parseBackup(text: string): Backup | null {
  try {
    const data = JSON.parse(text) as Partial<Backup>;
    if (data.app !== BACKUP_APP || typeof data.version !== 'number' || data.version > BACKUP_VERSION || !Array.isArray(data.records)) return null;
    const records = data.records.filter((r): r is MoneyRecord => !!r && typeof r === 'object' && typeof (r as MoneyRecord).id === 'string' && TYPES.has((r as MoneyRecord).type));
    return { app: data.app, version: data.version, at: Number(data.at) || 0, records, ...(data.categories ? { categories: data.categories } : {}) };
  } catch {
    return null;
  }
}

const cell = (v: string | number) => {
  const s = String(v);
  // Una celda que empieza con = + - @ se tomaría por una fórmula en la planilla: se le antepone un apóstrofo.
  const safe = /^[=+\-@]/.test(s) && Number.isNaN(Number(s)) ? `'${s}` : s;
  return /[",;\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const date = (at: number) => {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Cada entrada en una línea; el cargo de un gasto o de una transferencia, en su propia línea justo después (como en Tally). */
export function toCsv(records: MoneyRecord[]): string {
  const names = new Map(accounts(records, true).map((a) => [a.id, a.name]));
  const rows = [['Fecha', 'Tipo', 'Monto', 'Categoría', 'Persona', 'Cuenta', 'Archivado', 'Comuna', 'Detalle']];
  for (const e of ledger(records).slice().reverse()) {
    const account = e.accountIds.map((id) => names.get(id) ?? '').join(' → ');
    rows.push([date(e.at), e.kind, String(e.sign < 0 ? -e.amount : e.amount), e.category, e.person, account, e.archived ? 'sí' : '', e.place, e.detail]);
    if (e.extra) rows.push([date(e.at), 'cargo', String(-e.extra), e.kind === 'transfer' ? 'Cargos' : e.category, e.person, names.get(e.accountIds[0] ?? '') ?? '', e.archived ? 'sí' : '', e.place, '']);
  }
  return `﻿${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}

/** Cuántos registros trae, para avisar antes de reemplazar. */
export const summary = (b: Backup) => ({ accounts: b.records.filter((r) => r.type === 'cuenta').length, entries: b.records.filter((r) => r.type === 'mov' || r.type === 'transfer' || r.type === 'ajuste').length, loans: loans(b.records).length });
