/**
 * Exportación de los artefactos de Cuadernos a PDF con diseño editorial (expo-print genera el PDF desde HTML/CSS).
 * Los diagramas y mapas se capturan como imagen con react-native-view-shot (captureRef) y se incrustan como <img>:
 * son tecnologías distintas (una pinta componentes ya renderidos, la otra convierte HTML a PDF), así que el punto
 * de unión es siempre una imagen base64.
 */
import { Directory } from 'expo-file-system';
import * as Print from 'expo-print';
import { captureRef } from 'react-native-view-shot';

const FONT_SERIF = "'Georgia', 'Times New Roman', serif";
const FONT_SANS = "'Helvetica Neue', Arial, sans-serif";

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const today = () => new Date().toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });

/** Captura un componente ya renderido (diagrama, mapa, lo que sea) como imagen lista para un <img src>. */
export async function captureAsDataUri(ref: Parameters<typeof captureRef>[0]): Promise<string> {
  return captureRef(ref, { format: 'png', quality: 1, result: 'data-uri' });
}

const pageCss = (color: string) => `
  @page { margin: 0; }
  * { box-sizing: border-box; }
  body { font-family: ${FONT_SANS}; color: #1a1a1a; margin: 0; }
  .cover { padding: 64px 56px 40px; }
  .cover .tag { color: ${color}; font-weight: 700; letter-spacing: 2px; font-size: 11px; text-transform: uppercase; }
  .cover h1 { font-family: ${FONT_SERIF}; font-size: 34px; margin: 14px 0 6px; line-height: 1.15; }
  .cover .meta { color: #6b6b6b; font-size: 12px; }
  .bar { height: 5px; background: ${color}; margin: 18px 0 0; }
  .body { padding: 10px 56px 0; font-size: 14px; line-height: 1.6; }
  .body h2 { font-family: ${FONT_SERIF}; font-size: 20px; color: ${color}; margin-top: 26px; border-bottom: 1px solid #eee; padding-bottom: 6px; }
  .body h3 { font-size: 15px; margin-top: 18px; }
  .body strong { color: #111; }
  .callout { background: ${color}14; border-left: 4px solid ${color}; padding: 10px 14px; border-radius: 6px; margin: 14px 0; }
  .sources { padding: 24px 56px 48px; font-size: 11px; color: #6b6b6b; }
  .sources h4 { font-size: 12px; color: #333; margin-bottom: 6px; }
  .sources ol { margin: 0; padding-left: 18px; }
  .footer { position: fixed; bottom: 18px; left: 56px; right: 56px; font-size: 10px; color: #999; display: flex; justify-content: space-between; }
`;

/** Markdown simplificado del propio artefacto (negritas, títulos ##, listas) → HTML, sin dependencias nuevas. */
function mdToHtml(text: string): string {
  const lines = text.split('\n');
  const out: string[] = [];
  let inList = false;
  const closeList = () => {
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
  };
  for (const raw of lines) {
    const line = raw.trim();
    const h2 = line.match(/^##\s+(.+)$/);
    const h3 = line.match(/^###\s+(.+)$/);
    const li = line.match(/^[-*]\s+(.+)$/);
    const inline = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    if (h2) {
      closeList();
      out.push(`<h2>${inline(h2[1]!)}</h2>`);
    } else if (h3) {
      closeList();
      out.push(`<h3>${inline(h3[1]!)}</h3>`);
    } else if (li) {
      if (!inList) {
        out.push('<ul>');
        inList = true;
      }
      out.push(`<li>${inline(li[1]!)}</li>`);
    } else if (line) {
      closeList();
      out.push(`<p>${inline(line)}</p>`);
    }
  }
  closeList();
  return out.join('\n');
}

/** Portada + cuerpo editorial (resumen, guía de estudio, informe…) con fuentes numeradas al final. */
export function editorialHtml(title: string, body: string, sources: string[], theme: { color: string }): string {
  const html = /<[a-z]/i.test(body) ? body : mdToHtml(body);
  return `<!doctype html><html><head><meta charset="utf-8"><style>${pageCss(theme.color)}</style></head><body>
    <div class="cover">
      <div class="tag">PyroHorns · Cuadernos</div>
      <h1>${esc(title)}</h1>
      <div class="meta">${today()}</div>
      <div class="bar"></div>
    </div>
    <div class="body">${html}</div>
    ${sources.length ? `<div class="sources"><h4>Fuentes</h4><ol>${sources.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></div>` : ''}
    <div class="footer"><span>PyroHorns · ${esc(title)}</span><span>${today()}</span></div>
  </body></html>`;
}

/** Una imagen ya capturada (diagrama, mapa, línea de tiempo) en una página apaisada con marco y pie. */
export function visualHtml(title: string, dataUri: string, theme: { color: string }, landscape = true): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 0; }
    body { font-family: ${FONT_SANS}; margin: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; background: #fff; }
    .tag { color: ${theme.color}; font-weight: 700; letter-spacing: 2px; font-size: 11px; text-transform: uppercase; margin-bottom: 8px; }
    h1 { font-family: ${FONT_SERIF}; font-size: 24px; margin: 0 0 18px; }
    img { max-width: 88%; max-height: 68vh; object-fit: contain; border: 1px solid #eee; border-radius: 12px; padding: 16px; }
    .footer { position: fixed; bottom: 16px; font-size: 10px; color: #999; }
  </style></head><body>
    <div class="tag">PyroHorns · Cuadernos</div>
    <h1>${esc(title)}</h1>
    <img src="${dataUri}" />
    <div class="footer">PyroHorns · ${esc(title)} · ${today()}</div>
  </body></html>`;
}

/** Mazo imprimible: 6 tarjetas por página A4 (grilla 2x3), pregunta y respuesta en gris claro debajo, línea de corte. */
export function flashcardsHtml(cards: { q: string; a: string }[], title: string): string {
  const pages: string[] = [];
  for (let i = 0; i < cards.length; i += 6) {
    const chunk = cards.slice(i, i + 6);
    pages.push(`<div class="grid">${chunk
      .map(
        (c) => `<div class="card"><div class="q">${esc(c.q)}</div><div class="a">${esc(c.a)}</div></div>`,
      )
      .join('')}</div>`);
  }
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { size: A4; margin: 24px; }
    body { font-family: ${FONT_SANS}; margin: 0; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: repeat(3, 1fr); gap: 0; height: calc(100vh - 48px); page-break-after: always; }
    .card { border: 1px dashed #bbb; padding: 14px; display: flex; flex-direction: column; justify-content: center; gap: 8px; }
    .q { font-size: 13px; font-weight: 700; }
    .a { font-size: 12px; color: #888; }
    h1 { font-family: ${FONT_SERIF}; padding: 24px 24px 0; font-size: 20px; }
  </style></head><body>
    <h1>${esc(title)}</h1>
    ${pages.join('')}
  </body></html>`;
}

/** Genera el PDF desde HTML y lo copia a una carpeta que elige el usuario. Devuelve el nombre final guardado. */
export async function exportArtifactPdf(html: string, filename: string): Promise<string> {
  const { uri, base64 } = await Print.printToFileAsync({ html, base64: true });
  if (!base64) throw new Error('No se pudo generar el PDF.');
  const folder = await Directory.pickDirectoryAsync();
  const name = filename.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  const file = name.toLowerCase().endsWith('.pdf') ? name : `${name}.pdf`;
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  await folder.createFile(file, 'application/pdf').write(bytes);
  void uri;
  return file;
}
