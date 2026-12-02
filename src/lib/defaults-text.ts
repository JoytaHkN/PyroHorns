/** Textos de «Apps predeterminadas» (P28-F5). Puros, para probarlos sin el móvil. */
export type RoleState = 'held' | 'available' | 'unavailable';

/** Qué se reemplaza al elegir PyroHorns: se avisa antes (decisión P28-4). */
export function replaceWarning(role: RoleState): string {
  const base =
    'Elegir PyroHorns para las notas hace que PyroHorns reciba lo que compartas desde otras apps («Compartir → PyroHorns») y la acción «crear nota» del sistema. ' +
    'No toca las notas que ya tengas en otra app ni las borra. ';
  if (role === 'held') return `${base}PyroHorns ya es la app de notas predeterminada de este teléfono.`;
  if (role === 'available') return `${base}Android te pedirá confirmarlo en un cuadro propio.`;
  return `${base}Este Android (anterior al 14) no deja fijar una app de notas predeterminada: usa «Compartir → PyroHorns», que ya funciona. Si quieres, abro la pantalla de aplicaciones predeterminadas del teléfono.`;
}

export function roleStatus(role: RoleState): string {
  if (role === 'held') return 'PyroHorns es la app de notas predeterminada.';
  if (role === 'available') return 'Se puede fijar PyroHorns como app de notas predeterminada.';
  return 'Este Android no tiene «app de notas predeterminada» (llega con Android 14); sí puedes compartir texto a PyroHorns.';
}
