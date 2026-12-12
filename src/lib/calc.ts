/** La calculadora de los montos (como la de Tally): «12000+4500», «3×2750», «(10000-2500)/3». Puro y sin eval. Pesos enteros. */

/** El resultado redondeado a pesos, o null si no es una cuenta válida. Admite + − × x * ÷ / y paréntesis; el punto es separador de miles. */
export function calculate(text: string): number | null {
  const src = text.replace(/\s+/g, '').replace(/[×x*]/g, '*').replace(/[÷/]/g, '/').replace(/[−–]/g, '-').replace(/\$/g, '').replace(/\./g, '').replace(/,/g, '.');
  if (!src || !/^[0-9+\-*/().]+$/.test(src)) return null;
  let i = 0;
  const peek = () => src[i];
  function number(): number {
    const start = i;
    while (i < src.length && /[0-9.]/.test(src[i]!)) i++;
    if (start === i) throw new Error('falta un número');
    const n = Number(src.slice(start, i));
    if (Number.isNaN(n)) throw new Error('número inválido');
    return n;
  }
  function factor(): number {
    if (peek() === '-') return i++, -factor();
    if (peek() === '+') return i++, factor();
    if (peek() === '(') {
      i++;
      const v = expr();
      if (peek() !== ')') throw new Error('falta )');
      i++;
      return v;
    }
    return number();
  }
  function term(): number {
    let v = factor();
    while (peek() === '*' || peek() === '/') {
      const op = src[i++];
      const r = factor();
      if (op === '/' && r === 0) throw new Error('división por cero');
      v = op === '*' ? v * r : v / r;
    }
    return v;
  }
  function expr(): number {
    let v = term();
    while (peek() === '+' || peek() === '-') v = src[i++] === '+' ? v + term() : v - term();
    return v;
  }
  try {
    const v = expr();
    return i === src.length && Number.isFinite(v) ? Math.round(v) : null;
  } catch {
    return null;
  }
}

/** Lo escrito como monto: un número con puntos de miles, o una cuenta. Siempre positivo; null si no se entiende o es cero. */
export function amountOf(text: string): number | null {
  const v = calculate(text);
  return v !== null && v > 0 ? v : null;
}

/** Agrupa los miles mientras se escribe: «1234567» → «1.234.567». Si lleva operadores, no se toca. */
export function groupDigits(text: string): string {
  if (/[^0-9.]/.test(text)) return text;
  const digits = text.replace(/\D/g, '');
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
