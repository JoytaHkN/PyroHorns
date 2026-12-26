// Busca llamadas asíncronas de expo-file-system (write, copy, move, text, base64, bytes) cuyo resultado nadie espera.
// En SDK 58 son promesas: sin `await`, lo siguiente (leer, subir, enviar a la galería, borrar) puede ocurrir antes de que
// el archivo esté completo, y sus errores se pierden. Uso (en la caché, que tiene node_modules):
//   sh scripts/sync-build.sh node scripts/revisar-escrituras.mjs
// Imprime `archivo:línea  código` por cada una y sale con 1 si hay alguna.
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';

const root = resolve(process.argv[2] ?? process.cwd());
const ts = createRequire(join(root, 'package.json'))('typescript');
const ASYNC = new Set(['write', 'copy', 'move', 'text', 'base64', 'bytes']);
const config = ts.parseJsonConfigFileContent(ts.readConfigFile(join(root, 'tsconfig.json'), ts.sys.readFile).config, ts.sys, root);
const program = ts.createProgram(config.fileNames, config.options);
const checker = program.getTypeChecker();

/** Esperada, devuelta, encadenada o pasada a otra función (Promise.all, una flecha que la devuelve…). */
function handled(node) {
  let p = node.parent;
  while (p && (ts.isParenthesizedExpression(p) || ts.isAsExpression(p))) p = p.parent;
  return (
    ts.isAwaitExpression(p) ||
    ts.isReturnStatement(p) ||
    (ts.isArrowFunction(p) && p.body === node) ||
    (ts.isPropertyAccessExpression(p) && ['then', 'catch', 'finally'].includes(p.name.text)) ||
    ts.isArrayLiteralExpression(p) ||
    ts.isVariableDeclaration(p) ||
    ts.isCallExpression(p)
  );
}

const found = [];
for (const sf of program.getSourceFiles()) {
  if (sf.fileName.includes('/node_modules/') || !sf.fileName.startsWith(root)) continue;
  const visit = (n) => {
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && ASYNC.has(n.expression.name.text)) {
      const decl = checker.getSymbolAtLocation(n.expression.name)?.declarations?.[0];
      if (decl?.getSourceFile().fileName.includes('/expo-file-system/') && !handled(n)) {
        const { line } = sf.getLineAndCharacterOfPosition(n.getStart());
        found.push(`${relative(root, sf.fileName)}:${line + 1}  ${n.getText().replace(/\s+/g, ' ').slice(0, 110)}`);
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
}
for (const f of found) console.log(f);
process.exit(found.length ? 1 : 0);
