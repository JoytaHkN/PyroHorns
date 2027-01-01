/** Formatos del formulario de perfil: fechas, teléfono, listas con comas, correo y sitio web. Puro, sin el teléfono. */
import { COUNTRIES } from '@/data/countries';

export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export interface DateParts {
  day?: number;
  month?: number;
  year?: number;
}

/** Lee «dd/mm/aaaa» (también con guiones o puntos). Lo que no se entienda queda sin elegir. */
export function parseBirth(text: string): DateParts {
  const m = text.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!m) return {};
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return month >= 1 && month <= 12 && day >= 1 && day <= daysIn(month, year) ? { day, month, year } : {};
}

/** Días del mes; sin año elegido, febrero admite 29. */
export const daysIn = (month = 1, year = 2000) => new Date(year, month, 0).getDate();

/** «05/03/1990» cuando están las tres partes. Un 31 que no existe en ese mes pasa al último día. */
export function formatBirth({ day, month, year }: DateParts): string | null {
  if (!day || !month || !year) return null;
  const d = Math.min(day, daysIn(month, year));
  return `${String(d).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
}

/** De cuatro en cuatro desde el final: «912345678» → «9 1234 5678». */
const group = (digits: string) => digits.replace(/\B(?=(\d{4})+(?!\d))/g, ' ');

/** Pone los espacios solo. Con «+», separa el prefijo del país. */
export function formatPhone(text: string): string {
  const digits = text.replace(/\D/g, '');
  if (!digits) return '';
  if (!text.trim().startsWith('+')) return group(digits);
  const dial = COUNTRIES.map((c) => c.dial)
    .filter((d) => digits.startsWith(d))
    .sort((a, b) => b.length - a.length)[0];
  if (!dial) return `+${group(digits)}`;
  const rest = digits.slice(dial.length);
  return rest ? `+${dial} ${group(rest)}` : `+${dial}`;
}

/** Los datos que van separados por comas (idiomas, intereses). */
export const parseList = (text: string) =>
  text
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);

const same = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' }) === 0;

export function toggleInList(text: string, item: string): string {
  const list = parseList(text);
  const rest = list.filter((x) => !same(x, item));
  return (rest.length < list.length ? rest : [...list, item.trim()]).join(', ');
}

export const inList = (text: string, item: string) => parseList(text).some((x) => same(x, item));

const DOMAINS = ['gmail.com', 'outlook.com', 'hotmail.com', 'yahoo.com', 'icloud.com'];

/** Correos completos que se ofrecen mientras falta el final de la dirección. */
export function emailSuggestions(text: string): string[] {
  const [user, domain = '', extra] = text.trim().split('@');
  if (!user || extra !== undefined || /\s/.test(text.trim())) return [];
  return DOMAINS.filter((d) => d.startsWith(domain.toLowerCase()) && d !== domain.toLowerCase()).map((d) => `${user}@${d}`);
}

export function normalizeWeb(text: string): string {
  const clean = text.trim();
  return !clean || clean.includes('://') ? clean : `https://${clean}`;
}

/** Una dirección de correo con forma válida (usuario@dominio.ext, sin espacios). */
export const isEmail = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text.trim());
