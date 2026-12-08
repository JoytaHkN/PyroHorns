/**
 * Fórmulas LaTeX sencillas a texto legible («$E=mc^2$» → «E=mc²»). No es un motor de fórmulas: cubre lo que escriben los modelos
 * pequeños y deja igual los montos («$5.000») y lo que no reconoce.
 */
const SYMBOLS: Record<string, string> = {
  times: '×', cdot: '·', div: '÷', pm: '±', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', approx: '≈', infty: '∞', sum: '∑',
  int: '∫', pi: 'π', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', theta: 'θ', lambda: 'λ', mu: 'μ', sigma: 'σ',
  omega: 'ω', Omega: 'Ω', rightarrow: '→', to: '→', Rightarrow: '⇒', degree: '°', circ: '°', ldots: '…', dots: '…',
};
const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻', n: 'ⁿ', '°': '°' };
const SUB: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉', '+': '₊', '-': '₋' };

const script = (body: string, map: Record<string, string>, mark: string) =>
  [...body].every((c) => map[c]) ? [...body].map((c) => map[c]).join('') : `${mark}(${body})`;
const group = (s: string) => (/^[\p{L}\p{N}.]+$/u.test(s) ? s : `(${s})`);

function formula(tex: string): string {
  let s = tex.trim();
  for (let i = 0; i < 3; i++) {
    s = s
      .replace(/\\(?:d|t)?frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, a: string, b: string) => `${group(a)}/${group(b)}`)
      .replace(/\\sqrt\{([^{}]*)\}/g, (_, a: string) => `√${group(a)}`)
      .replace(/\\(?:text|mathrm|mathbf|operatorname)\{([^{}]*)\}/g, '$1');
  }
  return s
    .replace(/\\(?:left|right)/g, '')
    .replace(/\\([a-zA-Z]+)/g, (all: string, name: string) => SYMBOLS[name] ?? all)
    .replace(/\^\{([^{}]*)\}|\^([\p{L}\p{N}°+-])/gu, (_, a?: string, b?: string) => script(a ?? b!, SUP, '^'))
    .replace(/_\{([^{}]*)\}|_([\p{L}\p{N}])/gu, (_, a?: string, b?: string) => script(a ?? b!, SUB, '_'))
    .replace(/\\[,;! ]/g, ' ')
    .replace(/\\([%$&#{}])/g, '$1');
}

/** Cambia las fórmulas de un párrafo; lo que va entre comillas invertidas (código) no se toca. */
export function mathToText(text: string): string {
  if (!text.includes('$') && !text.includes('\\')) return text;
  return text
    .split(/(`[^`]*`)/)
    .map((part) =>
      part.startsWith('`')
        ? part
        : part
            .replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g, (_, a?: string, b?: string, c?: string) => formula(a ?? b ?? c!))
            // «$x$» solo si parece fórmula (órdenes, potencias, índices o una letra): «entre $5 y $10» es dinero.
            .replace(/\$(?!\s)([^$\n]*?[^\s$])\$(?!\d)/g, (all: string, body: string) => (/[\\^_{}]|^\p{L}$/u.test(body) ? formula(body) : all)),
    )
    .join('');
}
