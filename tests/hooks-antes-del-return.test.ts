// P125: un hook después de un `return` temprano cierra la app («Rendered fewer hooks than expected»): pasó en Ciberseguridad
// («Estudiar ahora») y en Descargar videos (entrar con el navegador). Ningún componente debe llamar a un hook tras un `if (…) return`.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { check, done } from './helpers';

const archivos = (d: string): string[] =>
  readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? archivos(p) : p.endsWith('.tsx') ? [p] : [];
  });

/** Hooks a 2 espacios de sangría (cuerpo del componente) que van después de un `if (…) return` o `if (…) { … return` también a 2 espacios. */
export function hooksTrasReturn(src: string): string[] {
  const L = src.split('\n');
  const malos: string[] = [];
  for (let i = 0; i < L.length; i++) {
    if (!/^(export default |export )?function [A-Z]\w*\(/.test(L[i]!)) continue;
    let temprano = -1;
    let j = i + 1;
    for (; j < L.length && !/^}/.test(L[j]!); j++) {
      const l = L[j]!;
      if (temprano < 0 && /^  if \(.*\) return\b/.test(l)) temprano = j;
      else if (temprano < 0 && /^  if \(.*\) \{$/.test(l)) {
        for (let k = j + 1; k < L.length && !/^  \}/.test(L[k]!); k++) if (/^    return\b/.test(L[k]!)) temprano = j;
      } else if (temprano >= 0 && /^  (const [^=]+= )?use[A-Z]\w*\(/.test(l)) malos.push(`línea ${j + 1} (return temprano en la ${temprano + 1})`);
    }
    i = j;
  }
  return malos;
}

const todos = [...archivos('src/app'), ...archivos('src/components')];
const hallazgos = todos.flatMap((f) => hooksTrasReturn(readFileSync(f, 'utf8')).map((m) => `${f}: ${m}`));
check(hallazgos.length === 0, `ningún hook después de un return temprano${hallazgos.length ? ': ' + hallazgos.join(' · ') : ''}`);
// La regla detecta el error de verdad.
check(hooksTrasReturn('function Mala() {\n  const a = useX();\n  if (a) return null;\n  const b = usePalette();\n  return b;\n}\n').length === 1, 'detecta un hook tras un return');
check(hooksTrasReturn('function Buena() {\n  const a = useX();\n  const b = usePalette();\n  if (a) return null;\n  return b;\n}\n').length === 0, 'no acusa el orden correcto');
done();
