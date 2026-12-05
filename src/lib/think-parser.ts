/**
 * Separa el razonamiento `<think>…</think>` del texto de la respuesta cuando llega en trozos (streaming).
 * Una etiqueta puede llegar partida entre dos trozos («<thi» + «nk>»): se retiene el posible comienzo hasta saberlo.
 */
export interface ThinkPart {
  kind: 'thinking' | 'text';
  text: string;
}

const THINK_OPEN = '<think>';
const THINK_CLOSE = '</think>';
/** P93: Gemma 4 (Nemotron 3.5 Bolt) razona entre «<|channel>thought» y «<channel|>»; se trata igual que <think>. */
const GEMMA_OPEN = '<|channel>thought';
const GEMMA_CLOSE = '<channel|>';
const OPEN = THINK_OPEN;
const CLOSE = THINK_CLOSE;

/** Longitud del sufijo de `s` que es un comienzo propio de `tag` (el resto de la etiqueta aún no ha llegado). */
function partialTagLength(s: string, tag: string): number {
  for (let n = Math.min(tag.length - 1, s.length); n > 0; n--) {
    if (tag.startsWith(s.slice(s.length - n))) return n;
  }
  return 0;
}

export class ThinkSplitter {
  private inThink = false;
  private buf = '';
  /** Tras una etiqueta se descartan los saltos de línea iniciales (`<think>\n…`, `</think>\n\n…`). */
  private trimNext = false;

  push(chunk: string): ThinkPart[] {
    this.buf = (this.buf + chunk).split(GEMMA_OPEN).join(OPEN).split(GEMMA_CLOSE).join(CLOSE);
    const out: ThinkPart[] = [];
    for (;;) {
      // P89: LFM3 a veces cierra un razonamiento que nunca abrió («¿Listo?</think>- Alarma…»): la etiqueta suelta no se muestra.
      const stray = this.inThink ? -1 : this.buf.indexOf(CLOSE);
      if (stray >= 0 && (this.buf.indexOf(OPEN) < 0 || stray < this.buf.indexOf(OPEN))) {
        this.emit(out, `${this.buf.slice(0, stray).replace(/\s+$/, '')}\n\n`);
        this.buf = this.buf.slice(stray + CLOSE.length);
        this.trimNext = true;
        continue;
      }
      const tag = this.inThink ? CLOSE : OPEN;
      const at = this.buf.indexOf(tag);
      if (at >= 0) {
        this.emit(out, this.buf.slice(0, at));
        this.buf = this.buf.slice(at + tag.length);
        this.inThink = !this.inThink;
        this.trimNext = true;
        continue;
      }
      const keep = Math.max(
        partialTagLength(this.buf, tag),
        this.inThink ? 0 : partialTagLength(this.buf, CLOSE),
        partialTagLength(this.buf, this.inThink ? GEMMA_CLOSE : GEMMA_OPEN),
      );
      this.emit(out, this.buf.slice(0, this.buf.length - keep));
      this.buf = this.buf.slice(this.buf.length - keep);
      return out;
    }
  }

  /** Al terminar la generación: lo retenido ya no es una etiqueta. */
  flush(): ThinkPart[] {
    const out: ThinkPart[] = [];
    this.emit(out, this.buf);
    this.buf = '';
    return out;
  }

  private emit(out: ThinkPart[], raw: string) {
    let text = raw;
    if (this.trimNext) {
      text = text.replace(/^\s+/, '');
      if (text.length > 0) this.trimNext = false;
    }
    if (text.length > 0) out.push({ kind: this.inThink ? 'thinking' : 'text', text });
  }
}
