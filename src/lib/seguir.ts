/** «Seguir donde te quedaste» (P097, piloto Inicio): la última conversación con respuesta, sin archivar. */
export type ConvMin = {
  id: string;
  title: string;
  updatedAt: number;
  messages: { role: string; content: string }[];
};

export type Retomar = { id: string; titulo: string; extracto: string; hace: string };

/** «hace 5 min», «hace 2 h», «ayer», «hace 3 días». */
export function haceCuanto(desde: number, ahora: number): string {
  const min = Math.max(0, Math.floor((ahora - desde) / 60000));
  if (min < 1) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'ayer' : `hace ${d} días`;
}

const limpio = (t: string): string => t.replace(/```[\s\S]*?```/g, ' ').replace(/[#*_`>]/g, '').replace(/\s+/g, ' ').trim();

export function retomar(convs: readonly ConvMin[], archivadas: readonly string[], ahora: number): Retomar | null {
  let mejor: ConvMin | null = null;
  for (const c of convs) {
    if (archivadas.includes(c.id)) continue;
    if (!c.messages.some((m) => m.role === 'assistant' && limpio(m.content))) continue;
    if (!mejor || c.updatedAt > mejor.updatedAt) mejor = c;
  }
  if (!mejor) return null;
  const ultima = [...mejor.messages].reverse().find((m) => m.role === 'assistant' && limpio(m.content));
  const primera = mejor.messages.find((m) => m.role === 'user');
  const titulo = mejor.title && mejor.title !== 'Nueva conversación' ? mejor.title : limpio(primera?.content ?? '').slice(0, 60) || 'Conversación';
  const texto = limpio(ultima?.content ?? '');
  return { id: mejor.id, titulo, extracto: texto.length > 110 ? `${texto.slice(0, 107).trimEnd()}…` : texto, hace: haceCuanto(mejor.updatedAt, ahora) };
}
