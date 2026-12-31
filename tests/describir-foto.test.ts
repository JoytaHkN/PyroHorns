// P071 (parte 2): describir una foto (parte pura: pedido al agente, guion de Debian y limpieza).
import { CARPETA_DESCRIBIR, limpiarDescripcion, scriptDescribir, textoPedidoDescribir } from '@/lib/describir-foto';
import { execFileSync } from 'node:child_process';
import { check, done } from './helpers';

const bashOk = (s: string) => {
  try {
    execFileSync('bash', ['-n'], { input: s });
    return true;
  } catch {
    return false;
  }
};

// El pedido: mirar la imagen con Read, dos secciones, en español y sin inventar, dejando descripcion.md.
const p = textoPedidoDescribir('foto.jpg');
check(p.includes('foto.jpg') && p.includes('Read'), 'pide leer la imagen con Read');
check(p.includes('## Qué se ve') && p.includes('## Detalles'), 'pide las dos secciones');
check(p.includes('descripcion.md') && p.includes('No inventes'), 'deja descripcion.md y no inventa');

// El guion es bash válido, entra a la carpeta, corre la orden y avisa si dejó el archivo.
const s = scriptDescribir({ carpeta: `${CARPETA_DESCRIBIR}/abc`, orden: 'opencode run -m x "pedido"' });
check(bashOk(s), 'el guion es bash válido');
check(s.includes('@@DESC_OK') && s.includes('@@DESC_SIN'), 'avisa si dejó o no la descripción');
check(s.includes('rm -f descripcion.md'), 'limpia una descripción vieja antes de empezar');
check(s.includes('timeout 600'), 'pone un tope de tiempo');

// La limpieza quita una valla de código envolvente.
check(limpiarDescripcion('```markdown\n## Qué se ve\nhola\n```') === '## Qué se ve\nhola', 'quita la valla envolvente');
check(limpiarDescripcion(null) === '', 'null es vacío');

done();
