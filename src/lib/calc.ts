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
  return v !== null && v > 0 && v <= MAX_AMOUNT ? v : null;
}

/** El tope de un monto (un billón de pesos): más que eso es un error de tipeo, no una compra. */
export const MAX_AMOUNT = 999_999_999_999;

/** Qué decir cuando un monto no sirve: vacío → «Falta el monto»; letras o cuenta rota → «Monto no válido»; enorme → «Monto demasiado grande». */
export function amountNotice(text: string, missing: string): [string, string] {
  if (!text.trim()) return ['Falta el monto', missing];
  const v = calculate(text);
  if (v === null) return ['Monto no válido', 'Escribe solo números, o una cuenta como 12000+4500.'];
  if (v > MAX_AMOUNT) return ['Monto demasiado grande', 'Revisa los ceros: el máximo es $999.999.999.999.'];
  return ['El monto debe ser mayor que cero', missing];
}

/** Agrupa los miles mientras se escribe: «1234567» → «1.234.567». Si lleva operadores, no se toca. */
export function groupDigits(text: string): string {
  if (/[^0-9.]/.test(text)) return text;
  const digits = text.replace(/\D/g, '');
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
