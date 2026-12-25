/**
 * Lector mínimo de correos (MIME) para «Pagos del mes»: cabeceras, el texto del correo y la lista de adjuntos, sin dependencias.
 * Puro. El correo llega como texto (los bytes de 8 bits ya pasados a UTF-8 por el lado nativo); las partes en base64 se decodifican aquí.
 */

export interface MimePart {
  /** Tipo en minúsculas, sin parámetros («text/html», «application/pdf»). */
  type: string;
  charset: string;
  encoding: string;
  /** Nombre del adjunto (vacío si no es un archivo). */
  filename: string;
  /** «attachment», «inline» o vacío. */
  disposition: string;
  /** Content-ID sin «< >», para las imágenes que el HTML pide con «cid:». */
  cid: string;
  /** El cuerpo tal como venía (aún codificado). */
  body: string;
}

export interface ParsedMessage {
  from: string;
  subject: string;
  /** Milisegundos; 0 si no trae fecha legible. */
  date: number;
  messageId: string;
  /** Texto legible: el text/plain, o el HTML pasado a texto. */
  text: string;
  /** El HTML del correo (decodificado), si lo trae. */
  html: string;
  parts: MimePart[];
  /** Los archivos adjuntos (incluye imágenes con nombre). */
  attachments: MimePart[];
  /** El correo llegó cortado (el último adjunto puede estar incompleto). */
  partial: boolean;
}

/** Separa cabeceras y cuerpo; las cabeceras plegadas en varias líneas se juntan. */
function split(raw: string): { headers: Map<string, string>; body: string } {
  const text = raw.replace(/\r\n/g, '\n');
  const cut = text.search(/\n\n/);
  const head = cut < 0 ? text : text.slice(0, cut);
  const body = cut < 0 ? '' : text.slice(cut + 2);
  const headers = new Map<string, string>();
  let last = '';
  for (const line of head.split('\n')) {
    if (/^[ \t]/.test(line) && last) {
      headers.set(last, `${headers.get(last) ?? ''} ${line.trim()}`);
      continue;
    }
    const at = line.indexOf(':');
    if (at <= 0) continue;
    last = line.slice(0, at).trim().toLowerCase();
    // Si se repite (Received…), se queda la primera: las que importan aquí no se repiten.
    if (!headers.has(last)) headers.set(last, line.slice(at + 1).trim());
  }
  return { headers, body };
}

/** Un parámetro de una cabecera («charset», «boundary», «filename»…), también en la forma partida de RFC 2231 (`name*0*=`). */
function param(value: string, name: string): string {
  const direct = value.match(new RegExp(`(?:^|;)\\s*${name}\\s*=\\s*(?:"([^"]*)"|([^;\\s]+))`, 'i'));
  if (direct) return decodeWords(direct[1] ?? direct[2] ?? '');
  // RFC 2231: name*=utf-8''texto%20codificado, o en trozos name*0*=…; name*1*=…
  const pieces = [...value.matchAll(new RegExp(`(?:^|;)\\s*${name}\\*(\\d*)\\*?\\s*=\\s*(?:"([^"]*)"|([^;\\s]+))`, 'gi'))];
  if (!pieces.length) return '';
  const joined = pieces.sort((a, b) => Number(a[1] || 0) - Number(b[1] || 0)).map((p) => p[2] ?? p[3] ?? '').join('');
  const m = joined.match(/^([\w-]*)'[\w-]*'(.*)$/);
  return m ? bytesToText(percentToBinary(m[2]!), m[1] || 'utf-8') : joined;
}

const percentToBinary = (s: string) => s.replace(/%([0-9A-F]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)));

/** Bytes (una cadena con un carácter por byte) a texto, según el juego de caracteres. */
export function bytesToText(binary: string, charset = 'utf-8'): string {
  if (!/utf-?8/i.test(charset)) return binary; // latin-1 y windows-1252: cada byte es su letra (casi siempre)
  try {
    return decodeURIComponent([...binary].map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''));
  } catch {
    return binary;
  }
}

const b64 = (s: string): string => {
  try {
    return atob(s.replace(/[^A-Za-z0-9+/=]/g, ''));
  } catch {
    return '';
  }
};

const qp = (s: string): string => s.replace(/=\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)));

/** Palabras codificadas de las cabeceras (`=?UTF-8?B?…?=`, `=?ISO-8859-1?Q?…?=`). */
export function decodeWords(value: string): string {
  return value
    .replace(/(=\?[^?]+\?[BQ]\?[^?]*\?=)\s+(?==\?)/gi, '$1')
    .replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi, (_, charset: string, kind: string, data: string) =>
      bytesToText(kind.toUpperCase() === 'B' ? b64(data) : qp(data.replace(/_/g, ' ')), charset),
    );
}

/** El cuerpo de una parte, decodificado a bytes (una cadena con un carácter por byte). */
export function partBinary(p: MimePart): string {
  if (p.encoding === 'base64') return b64(p.body);
  if (p.encoding === 'quoted-printable') return qp(p.body);
  return p.body;
}

/** El cuerpo de una parte de texto, ya legible. */
export const partText = (p: MimePart): string => (p.encoding === 'base64' || p.encoding === 'quoted-printable' ? bytesToText(partBinary(p), p.charset) : p.body);

/** El cuerpo de una parte en base64 (para guardarla como archivo). */
export const partBase64 = (p: MimePart): string => (p.encoding === 'base64' ? p.body.replace(/[^A-Za-z0-9+/=]/g, '') : btoa(partBinary(p)));

function collect(raw: string, out: MimePart[], depth: number): boolean {
  const { headers, body } = split(raw);
  const ctype = headers.get('content-type') ?? 'text/plain';
  const type = ctype.split(';')[0]!.trim().toLowerCase();
  if (type.startsWith('multipart/') && depth < 8) {
    const boundary = param(ctype, 'boundary');
    if (!boundary) return false;
    const marker = `--${boundary}`;
    const chunks = body.split(marker);
    // Sin la línea de cierre «--boundary--», el correo llegó cortado.
    let partial = !body.includes(`${marker}--`);
    for (const chunk of chunks.slice(1)) {
      if (chunk.startsWith('--')) break;
      partial = collect(chunk.replace(/^[ \t]*\n/, ''), out, depth + 1) || partial;
    }
    return partial;
  }
  if (type === 'message/rfc822' && depth < 8) return collect(body, out, depth + 1);
  const disposition = headers.get('content-disposition') ?? '';
  out.push({
    type,
    charset: param(ctype, 'charset') || 'utf-8',
    encoding: (headers.get('content-transfer-encoding') ?? '7bit').trim().toLowerCase(),
    filename: param(disposition, 'filename') || param(ctype, 'name'),
    disposition: disposition.split(';')[0]!.trim().toLowerCase(),
    cid: (headers.get('content-id') ?? '').replace(/[<>]/g, '').trim(),
    body: body.replace(/\n$/, ''),
  });
  return false;
}

/** HTML a texto: sin estilos ni scripts, con saltos de línea donde había bloques. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|\/p|\/tr|\/div|\/h\d|\/li)[^>]*>/gi, '\n')
    .replace(/<[a-z/!][^>]*>/gi, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&aacute;/g, 'á').replace(/&eacute;/g, 'é').replace(/&iacute;/g, 'í').replace(/&oacute;/g, 'ó').replace(/&uacute;/g, 'ú').replace(/&ntilde;/g, 'ñ')
    .replace(/&Aacute;/g, 'Á').replace(/&Eacute;/g, 'É').replace(/&Iacute;/g, 'Í').replace(/&Oacute;/g, 'Ó').replace(/&Uacute;/g, 'Ú').replace(/&Ntilde;/g, 'Ñ')
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Lee un correo completo. Nunca lanza: lo que no entiende queda fuera. */
export function parseMessage(raw: string): ParsedMessage {
  const { headers } = split(raw);
  const parts: MimePart[] = [];
  let partial = false;
  try {
    partial = collect(raw, parts, 0);
  } catch {
    partial = true;
  }
  const isFile = (p: MimePart) => !!p.filename || p.disposition === 'attachment' || !/^(text\/(plain|html)|multipart\/)/.test(p.type);
  const plainPart = parts.find((p) => p.type === 'text/plain' && !isFile(p));
  const htmlPart = parts.find((p) => p.type === 'text/html' && !isFile(p));
  const html = htmlPart ? partText(htmlPart) : '';
  const date = Date.parse((headers.get('date') ?? '').replace(/\s*\([^)]*\)\s*$/, ''));
  return {
    from: decodeWords(headers.get('from') ?? ''),
    subject: decodeWords(headers.get('subject') ?? ''),
    date: Number.isFinite(date) ? date : 0,
    messageId: (headers.get('message-id') ?? '').replace(/[<>]/g, '').trim(),
    text: plainPart ? partText(plainPart).trim() : html ? htmlToText(html) : '',
    html,
    parts,
    // Las imágenes sin nombre que el HTML muestra (cid:) no son adjuntos para el usuario.
    attachments: parts.filter((p) => isFile(p) && !(p.cid && !p.filename && p.type.startsWith('image/'))),
    partial,
  };
}

/** Tamaño aproximado de un adjunto, en bytes. */
export const partSize = (p: MimePart): number => (p.encoding === 'base64' ? Math.floor((p.body.replace(/[^A-Za-z0-9+/]/g, '').length * 3) / 4) : p.body.length);

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** ¿El HTML pide imágenes o estilos de internet? (para ofrecer «Cargar imágenes»). */
export const hasRemoteImages = (html: string): boolean => /<img[^>]+src\s*=\s*["']?\s*(?:https?:)?\/\//i.test(html) || /url\(\s*["']?\s*(?:https?:)?\/\//i.test(html);

/**
 * El correo como página para verlo con su formato (decisión del 2026-12-25: imágenes de internet solo al tocarlas). Sin scripts, sin
 * formularios ni marcos; las imágenes del propio correo (cid:) van dentro. La política de contenido bloquea todo lo demás.
 */
export function mailHtml(mail: Pick<ParsedMessage, 'html' | 'text' | 'parts'>, remoteImages: boolean): string {
  let body = mail.html || `<pre style="white-space:pre-wrap">${escapeHtml(mail.text)}</pre>`;
  body = body
    .replace(/<(script|iframe|object|embed|form|frameset|frame|noscript)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<(script|iframe|object|embed|meta|base|link|frame)\b[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"');
  const inline = new Map(mail.parts.filter((p) => p.cid && p.type.startsWith('image/')).map((p) => [p.cid.toLowerCase(), p]));
  body = body.replace(/cid:([^"'\s)>]+)/gi, (all, id: string) => {
    const p = inline.get(decodeURIComponent(id).toLowerCase());
    return p ? `data:${p.type};base64,${partBase64(p)}` : all;
  });
  const img = remoteImages ? 'data: https: http:' : 'data:';
  return (
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${img}; style-src 'unsafe-inline'; font-src data:">` +
    '<style>body{font-family:sans-serif;margin:8px;word-wrap:break-word;background:#fff;color:#111}img{max-width:100%;height:auto}table{max-width:100%}</style>' +
    `</head><body>${body}</body></html>`
  );
}
