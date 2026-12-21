/**
 * «Borrar mis datos»: ayuda a pedir que empresas y sitios que publican tus datos personales los eliminen. Reemplaza al truco de dejar
 * que un agente maneje un navegador y envíe formularios por ti: aquí la app solo redacta la solicitud y **tú** la envías (confirmas cada
 * envío). Las plantillas son orientativas, no asesoría legal. Lógica pura.
 */
export type Region = 'ue' | 'california' | 'chile' | 'general';

export const REGIONS: { key: Region; label: string; law: string }[] = [
  { key: 'ue', label: 'Unión Europea / España', law: 'artículos 17 (supresión), 21 (oposición) y 12.3 (plazo de un mes) del Reglamento (UE) 2016/679 (RGPD)' },
  { key: 'california', label: 'California (EE. UU.)', law: 'la sección 1798.105 del Código Civil de California (CCPA/CPRA), que me da derecho a pedir la eliminación de mis datos personales' },
  { key: 'chile', label: 'Chile', law: 'la Ley N.º 19.628 sobre protección de la vida privada (derechos de cancelación y bloqueo) y, cuando corresponda, la Ley N.º 21.719' },
  { key: 'general', label: 'Otro país', law: 'mi derecho a que no se traten mis datos personales sin mi consentimiento' },
];

export interface RequestInput {
  region: Region;
  name: string;
  email: string;
  company: string;
  /** Qué datos aparecen y dónde (enlace o descripción). */
  details?: string;
}

export interface Draft {
  subject: string;
  body: string;
}

const lawOf = (region: Region): string => (REGIONS.find((r) => r.key === region) ?? REGIONS[3]!).law;

export function buildRequest(i: RequestInput): Draft {
  const company = i.company.trim() || 'su empresa';
  const lines = [
    `A quien corresponda en ${company}:`,
    '',
    `Yo, ${i.name.trim()}, solicito la eliminación de todos mis datos personales que ustedes tratan, publican o venden, y que dejen de tratarlos en el futuro. Me baso en ${lawOf(i.region)}.`,
  ];
  if (i.details?.trim()) lines.push('', `Dónde aparecen mis datos: ${i.details.trim()}`);
  lines.push(
    '',
    `Para identificarme uso este correo: ${i.email.trim()}. Si necesitan verificar mi identidad, díganme qué dato mínimo les basta; no enviaré documentos que no sean estrictamente necesarios.`,
    '',
    'Les pido que me confirmen por escrito la eliminación, que también la comuniquen a los terceros a los que hayan cedido mis datos, y que me indiquen el plazo en que lo harán.',
    '',
    'Gracias.',
    i.name.trim(),
  );
  return { subject: `Solicitud de eliminación de datos personales — ${i.name.trim()}`, body: lines.join('\n') };
}

/** `mailto:` para abrir el correo con el texto ya puesto; la persona decide si lo envía. */
export const mailtoUrl = (to: string, d: Draft): string => `mailto:${encodeURIComponent(to.trim())}?subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.body)}`;

export const validEmail = (text: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim());

/** Lo que se le pide al chat para saber dónde aparecen tus datos (usa «investiga», que cita sus fuentes). */
export const searchPrompt = (name: string, place = ''): string =>
  `investiga qué empresas y sitios que venden o publican datos personales muestran información de ${name.trim()}${place.trim() ? ` en ${place.trim()}` : ''}. Dame la lista con el enlace o correo exacto para pedir la eliminación en cada uno.`;
