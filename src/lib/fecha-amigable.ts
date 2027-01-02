/** Fecha y hora como la lee una persona: «sáb 3 ene, 10:00» (P116; antes salía «2027-01-03 10:00»). */
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const dos = (n: number) => String(n).padStart(2, '0');

export function cuando(ms: number, ahora: Date = new Date()): string {
  const d = new Date(ms);
  const hora = `${dos(d.getHours())}:${dos(d.getMinutes())}`;
  const dia0 = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((dia0(d) - dia0(ahora)) / 86_400_000);
  if (diff === 0) return `hoy, ${hora}`;
  if (diff === 1) return `mañana, ${hora}`;
  const anio = d.getFullYear() !== ahora.getFullYear() ? ` ${d.getFullYear()}` : '';
  return `${DIAS[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()]}${anio}, ${hora}`;
}
