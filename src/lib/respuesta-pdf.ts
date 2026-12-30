/**
 * Una respuesta del chat o del Taller como página para PDF (P119, etapa 3): el Markdown con sus tablas y listas, y los bloques de
 * presentación dibujados igual que en el chat (tarjetas, comparación, lista, gráfico y diagrama en SVG, línea de tiempo). Puro: el
 * HTML lo convierte en PDF `expo-print` (ver `cuaderno-pdf.ts`).
 */
import { parseBlocks, parseInline, type Block } from '@/components/markdown-parse';
import { leerComparar, leerDetalles, leerLista, leerTarjetas } from './bloques-ricos';
import { geometriaDiagrama, geometriaGrafico, leerDiagrama, leerGrafico, leerLineaTiempo } from './bloques-visuales';

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const COLORES = ['#E8590C', '#3B82F6', '#22A06B', '#B45CD6'];

function enLinea(texto: string): string {
  return parseInline(texto)
    .map((p) => {
      switch (p.kind) {
        case 'bold':
          return `<strong>${esc(p.text)}</strong>`;
        case 'italic':
          return `<em>${esc(p.text)}</em>`;
        case 'code':
          return `<code>${esc(p.text)}</code>`;
        case 'link':
          return `<a href="${esc(p.url)}">${esc(p.text)}</a>`;
        case 'image':
          return esc(p.alt);
        default:
          return esc(p.text);
      }
    })
    .join('');
}

function grafico(texto: string): string | null {
  const g = leerGrafico(texto);
  if (!g) return null;
  const geo = geometriaGrafico(g, 640, 260);
  const partes = [
    ...geo.marcas.map((m) => `<line x1="${geo.x0}" x2="${geo.x1}" y1="${m.y}" y2="${m.y}" stroke="#ddd"/><text x="${geo.x0 - 6}" y="${m.y + 4}" font-size="11" fill="#777" text-anchor="end">${esc(m.texto)}</text>`),
    ...geo.barras.map((b) => `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="3" fill="${COLORES[b.serie % 4]}"/>`),
    ...geo.lineas.map((l) => `<polyline points="${l.puntos.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${COLORES[l.serie % 4]}" stroke-width="2.5"/>${l.puntos.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3.2" fill="${COLORES[l.serie % 4]}"/>`).join('')}`),
    ...geo.etiquetas.map((e) => `<text x="${e.x}" y="${geo.alto - 6}" font-size="11" fill="#777" text-anchor="middle">${esc(e.texto)}</text>`),
  ];
  const leyenda = g.series.length > 1 ? `<div class="leyenda">${g.series.map((s, i) => `<span><i style="background:${COLORES[i % 4]}"></i>${esc(s.nombre)}</span>`).join('')}</div>` : '';
  return `<figure class="bloque">${g.titulo ? `<h4>${esc(g.titulo)}</h4>` : ''}${g.unidad ? `<div class="sub">${esc(g.unidad)}</div>` : ''}<svg viewBox="0 0 ${geo.ancho} ${geo.alto}" width="100%">${partes.join('')}</svg>${leyenda}</figure>`;
}

function diagrama(texto: string): string | null {
  const d = leerDiagrama(texto);
  if (!d) return null;
  const geo = geometriaDiagrama(d, 640);
  const flechas = geo.flechas
    .map((f) => {
      const a = Math.atan2(f.y2 - f.y1, f.x2 - f.x1);
      const p = (k: number) => `${f.x2 - 8 * Math.cos(a + k)},${f.y2 - 8 * Math.sin(a + k)}`;
      const etiqueta = f.etiqueta ? `<text x="${(f.x1 + f.x2) / 2}" y="${(f.y1 + f.y2) / 2 + 4}" font-size="10" fill="#666" text-anchor="middle">${esc(f.etiqueta)}</text>` : '';
      return `<line x1="${f.x1}" y1="${f.y1}" x2="${f.x2}" y2="${f.y2}" stroke="#888" stroke-width="1.5"/><polygon points="${f.x2},${f.y2} ${p(0.45)} ${p(-0.45)}" fill="#888"/>${etiqueta}`;
    })
    .join('');
  const cajas = geo.cajas
    .map((b) => `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="9" fill="#fff" stroke="${COLORES[0]}" stroke-width="1.5"/><text x="${b.x + b.w / 2}" y="${b.y + b.h / 2 + 4}" font-size="11" font-weight="600" text-anchor="middle">${esc(b.texto.length > 22 ? `${b.texto.slice(0, 21)}…` : b.texto)}</text>`)
    .join('');
  return `<figure class="bloque"><svg viewBox="0 0 ${geo.ancho} ${geo.alto}" width="100%">${flechas}${cajas}</svg></figure>`;
}

function rico(lang: string, texto: string): string | null {
  const tipo = lang.toLowerCase();
  if (tipo === 'tarjetas') {
    const t = leerTarjetas(texto);
    return t
      ? t
          .map(
            (c) =>
              `<div class="tarjeta"><h4>${esc(c.titulo)}${c.estado ? ` <span class="etiqueta">${esc(c.estado)}</span>` : ''}</h4>` +
              (c.direccion ? `<p>📍 ${esc(c.direccion)}</p>` : '') +
              (c.telefono ? `<p>📞 ${esc(c.telefono)}</p>` : '') +
              c.campos.map((k) => `<p><strong>${esc(k.clave)}:</strong> ${esc(k.valor)}</p>`).join('') +
              c.notas.map((n) => `<p class="sub">• ${esc(n)}</p>`).join('') +
              (c.web ? `<p><a href="${esc(c.web)}">${esc(c.web)}</a></p>` : '') +
              '</div>',
          )
          .join('')
      : null;
  }
  if (tipo === 'comparar') {
    const c = leerComparar(texto);
    if (!c) return null;
    const filas = c.filas.map((f, r) => `<tr>${f.map((x, i) => (r === 0 ? `<th${i === c.recomendada ? ' class="rec"' : ''}>${i === c.recomendada ? '⭐ ' : ''}${esc(x)}</th>` : `<td${i === c.recomendada ? ' class="rec"' : ''}>${esc(x)}</td>`)).join('')}</tr>`);
    return `<table>${filas.join('')}</table>${c.conclusion ? `<p><strong>Conclusión:</strong> ${esc(c.conclusion)}</p>` : ''}`;
  }
  if (tipo === 'lista') {
    const l = leerLista(texto);
    return l ? `<ul class="casillas">${l.map((x) => `<li>${x.hecha ? '☑' : '☐'} ${esc(x.texto)}</li>`).join('')}</ul>` : null;
  }
  if (tipo === 'detalles') {
    const d = leerDetalles(texto);
    return d ? `<h3>${esc(d.titulo)}</h3>${cuerpoHtml(d.cuerpo)}` : null;
  }
  if (tipo === 'grafico' || tipo === 'gráfico') return grafico(texto);
  if (tipo === 'diagrama') return diagrama(texto);
  if (/^(l[ií]nea-tiempo|cronolog[ií]a)$/.test(tipo)) {
    const h = leerLineaTiempo(texto);
    return h ? `<ol class="tiempo">${h.map((x) => `<li><strong>${esc(x.cuando)}</strong> ${esc(x.que)}</li>`).join('')}</ol>` : null;
  }
  return null;
}

const NOTAS: readonly [RegExp, string][] = [
  [/^(💡|📌|idea clave\b)/iu, 'idea'],
  [/^(⚠️|⚠|ojo\b|cuidado\b)/iu, 'ojo'],
  [/^(✅|👉|qu[eé] hacer\b)/iu, 'accion'],
  [/^(❓|repaso\b)/iu, 'repaso'],
];

/** La clase del recuadro según cómo empieza la cita (sin negritas delante); null si es una cita normal. */
export function claseDeNota(texto: string): string | null {
  const t = texto.replace(/^[\s*_]+/, '');
  return NOTAS.find(([re]) => re.test(t))?.[1] ?? null;
}

function bloque(b: Block): string {
  switch (b.kind) {
    case 'heading':
      return `<h${Math.min(4, b.level + 1)}>${enLinea(b.text)}</h${Math.min(4, b.level + 1)}>`;
    case 'para':
      return `<p>${enLinea(b.text)}</p>`;
    case 'list': {
      const ordenada = b.items[0]?.ordered;
      return `<${ordenada ? 'ol' : 'ul'}>${b.items.map((i) => `<li style="margin-left:${i.depth * 16}px">${enLinea(i.text)}</li>`).join('')}</${ordenada ? 'ol' : 'ul'}>`;
    }
    case 'table':
      return `<table>${b.rows.map((r, i) => `<tr>${r.map((c) => (i === 0 ? `<th>${enLinea(c)}</th>` : `<td>${enLinea(c)}</td>`)).join('')}</tr>`).join('')}</table>`;
    case 'quote': {
      // P041: una cita que empieza con 💡, ⚠️, ✅ o ❓ es un recuadro didáctico (idea clave, ojo, qué hacer, repaso).
      const primero = b.blocks[0];
      const clase = primero?.kind === 'para' ? claseDeNota(primero.text) : null;
      return `<blockquote${clase ? ` class="nota nota-${clase}"` : ''}>${b.blocks.map(bloque).join('')}</blockquote>`;
    }
    case 'code':
      return rico(b.lang, b.text) ?? `<pre><code>${esc(b.text)}</code></pre>`;
    case 'rule':
      return '<hr/>';
  }
}

export const cuerpoHtml = (markdown: string): string => parseBlocks(markdown).map(bloque).join('\n');

/** Estilos de una respuesta en PDF (también los usa el PDF de varios chats, `apunte-pdf.ts`). */
export const CSS_RESPUESTA = `
    @page { size: A4; margin: 22mm 18mm; }
    body { font-family: 'Helvetica Neue', Arial, sans-serif; font-size: 12.5px; line-height: 1.55; color: #1d1c1a; }
    h1 { font-size: 20px; margin: 0 0 4px; } .fecha { color: #888; font-size: 11px; margin-bottom: 18px; }
    h2, h3, h4 { margin: 14px 0 6px; } table { border-collapse: collapse; width: 100%; margin: 8px 0; }
    th, td { border: 1px solid #ddd; padding: 5px 7px; text-align: left; vertical-align: top; } th { background: #f4f1ee; }
    .rec { background: #fff1e8; } pre { background: #f6f6f6; padding: 8px; border-radius: 6px; white-space: pre-wrap; font-size: 11px; }
    code { font-family: monospace; } blockquote { border-left: 3px solid #ddd; margin: 8px 0; padding-left: 10px; color: #555; }
    .tarjeta { border: 1px solid #e2ddd8; border-radius: 10px; padding: 8px 12px; margin: 8px 0; page-break-inside: avoid; }
    .tarjeta p { margin: 3px 0; } .etiqueta { font-size: 10px; border: 1px solid #ccc; border-radius: 9px; padding: 1px 7px; font-weight: 600; }
    .sub { color: #777; } .casillas { list-style: none; padding-left: 4px; } .bloque { margin: 10px 0; page-break-inside: avoid; }
    .leyenda span { margin-right: 12px; font-size: 11px; } .leyenda i { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 4px; }
    .tiempo li { margin: 4px 0; } .pie { margin-top: 24px; color: #aaa; font-size: 10px; }
    .nota { border-left: 4px solid #999; border-radius: 6px; padding: 6px 12px; margin: 10px 0; color: #1d1c1a; page-break-inside: avoid; }
    .nota p { margin: 4px 0; } .nota-idea { background: #fff6e0; border-color: #E8A10C; } .nota-ojo { background: #fdecea; border-color: #D64545; }
    .nota-accion { background: #e8f6ee; border-color: #22A06B; } .nota-repaso { background: #eef2fd; border-color: #3B82F6; }
`;

/** La página completa, lista para `expo-print`. */
export function respuestaHtml(markdown: string, titulo: string, fecha: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${CSS_RESPUESTA}</style></head><body>
    <h1>${esc(titulo)}</h1><div class="fecha">${esc(fecha)}</div>
    ${cuerpoHtml(markdown)}
    <div class="pie">PyroHorns</div>
  </body></html>`;
}

/** Título para el archivo: la primera línea con texto de la respuesta, corta. */
export function tituloDeRespuesta(markdown: string): string {
  const primera = markdown.split('\n').map((l) => l.replace(/^[#>*\-\s`]+/, '').replace(/[*_`]/g, '').trim()).find((l) => l.length > 2) ?? 'Respuesta';
  return primera.length > 60 ? `${primera.slice(0, 57).replace(/\s+\S*$/, '')}…` : primera;
}
