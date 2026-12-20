/** Resúmenes de una línea de cada apartado de «Mi perfil». Puro: reciben los datos y devuelven texto. */
import { scopeOf, type ProfileScope } from '@/data/profile';
import { LANGUAGE_NAMES, type ProfilePrefs } from '@/lib/profile-prefs';
import type { ProfileEntry } from '@/types/chat';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const value = (profile: ProfileEntry[], key: string) => profile.find((p) => p.field === key)?.text.trim() ?? '';

/** Datos (sin la foto) y notas que hay en un apartado. */
export function countsOf(profile: ProfileEntry[], scope: ProfileScope) {
  return {
    data: profile.filter((p) => p.field && p.field !== 'foto' && scopeOf(p.field) === scope).length,
    notes: scope === 'contexto' ? profile.filter((p) => !p.field).length : 0,
    photo: scope === 'identidad' && profile.some((p) => p.field === 'foto'),
  };
}

export function summaryOf(profile: ProfileEntry[], prefs: ProfilePrefs, use: Record<ProfileScope, boolean>) {
  const id = countsOf(profile, 'identidad');
  const ctx = countsOf(profile, 'contexto');
  const nick = value(profile, 'apodo');
  const name = value(profile, 'nombre');
  const chosen = [
    prefs.language === 'auto' ? '' : LANGUAGE_NAMES[prefs.language],
    prefs.style === 'auto' ? '' : prefs.style,
    prefs.detail === 'auto' ? '' : prefs.detail,
  ].filter(Boolean);
  const off = (['identidad', 'contexto'] as const).filter((s) => !use[s]);
  return {
    who: nick || name || 'Tu perfil',
    identity: `${plural(id.data, 'dato', 'datos')}${id.photo ? ' · con foto' : ''}`,
    knowledge: `${plural(ctx.data, 'dato', 'datos')} · ${plural(ctx.notes, 'nota', 'notas')}`,
    prefs: chosen.length ? chosen.join(' · ') : 'sin cambiar nada',
    privacy: off.length ? `no usa: ${off.join(' y ')}` : 'cifrado en este teléfono',
  };
}
