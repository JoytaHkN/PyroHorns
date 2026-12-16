/**
 * Modelos 3D (opción A, aprobada el 2026-12-09): el modelo de chat escribe código OpenSCAD y el Debian de la app lo convierte
 * en un archivo STL. Sin modelo nuevo. Puro (la orden para Debian se arma aquí; se ejecuta con `runJob`).
 */
const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** Con acceso a los archivos del teléfono se guarda donde se ve; si no, dentro del Debian de la app. */
export const scadDir = (share: boolean) => (share ? '/sdcard/PyroHorns/3d' : '/workspace/3d');

/**
 * Lo que se le pide al modelo: solo código, con medidas en milímetros y parámetros arriba.
 * `imageDescription` es la descripción del objeto en la imagen de referencia (opcional).
 */
export function scadPrompt(request: string, imageDescription?: string): string {
  const extra = imageDescription ? `\n\nEl objeto en la imagen de referencia (úsalo como guía de forma): ${imageDescription.trim()}` : '';
  return (
    'Escribe un modelo 3D en OpenSCAD para lo siguiente. Responde SOLO con el código dentro de un bloque ```openscad, sin explicaciones.\n' +
    'Reglas estrictas:\n' +
    '1. Medidas en milímetros; pon todos los parámetros al principio con variables globales.\n' +
    '2. Usa solo estas primitivas: cube, sphere, cylinder, translate, rotate, scale, union, difference, intersection, hull, linear_extrude, rotate_extrude, polygon, circle, square, mirror.\n' +
    '3. Usa $fn = 64 en formas redondas.\n' +
    '4. Una sola pieza, apoyada en z = 0, que se pueda imprimir.\n' +
    '5. NO uses: include, use, import, surface, render_file, str(), echo(), for(), if() ni funciones definidas con argumentos.\n' +
    '6. Los módulos NO tienen argumentos; usan solo variables globales.\n' +
    '7. Mantén el código corto (menos de 60 líneas): una pieza simple siempre funciona mejor.\n' +
    `\nPedido: ${request.trim()}${extra}`
  );
}

/** El código del bloque (o todo el texto si no hay bloque). */
export function extractScad(text: string): string {
  const m = /```(?:openscad|scad)?\s*\n([\s\S]*?)```/i.exec(text);
  return (m?.[1] ?? text).trim();
}

/** Rechaza lo que lee o escribe archivos o llama a programas: el código lo escribe un modelo y se ejecuta en Debian. */
export function scadProblem(code: string): string | null {
  if (code.length < 10) return 'El modelo no escribió código.';
  if (code.length > 20000) return 'El código es demasiado largo.';
  if (/\b(include|use|import|surface|render_file)\b\s*[<(]?/.test(code.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, ''))) return 'El código lee archivos (include, use, import o surface): no se ejecuta.';
  if (!/\b(cube|sphere|cylinder|linear_extrude|rotate_extrude|polyhedron|hull)\b/.test(code)) return 'El código no dibuja ninguna forma.';
  return null;
}

/** Nombre de archivo seguro a partir del pedido. */
export function scadName(request: string, now: number): string {
  const slug = request.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'modelo';
  return `${slug}-${now}`;
}

/**
 * Instala OpenSCAD si falta, guarda el código y genera el STL (y una vista previa si se puede, sin que falle el resto). Sin los
 * paquetes «recomendados»: arrastraban systemd y un escritorio entero (656 MB), que dentro de la app pueden no configurarse.
 * Las marcas `@@` dicen en qué paso quedó.
 */
export function scadScript(code: string, name: string, folder: string): string {
  const dir = quote(folder);
  const base = `${folder}/${name}`;
  const get = 'apt-get install -y --no-install-recommends';
  const works = 'openscad --version >/dev/null 2>&1';
  return (
    `exec 2>&1 </dev/null; export DEBIAN_FRONTEND=noninteractive; echo '@@paso instalar'; ` +
    // Un intento anterior a medias se termina de configurar; lo que cuenta es que openscad funcione, no que apt acabe limpio.
    `${works} || { dpkg --configure -a; apt-get update; ${get} openscad; ${get} xvfb xauth libgl1-mesa-dri; }; ` +
    `${works} || { echo '@@fallo instalar'; exit 1; }; ` +
    `echo '@@paso generar'; mkdir -p ${dir} && printf '%s' ${quote(code)} > ${quote(`${base}.scad`)} && ` +
    `timeout 300 openscad -o ${quote(`${base}.stl`)} ${quote(`${base}.scad`)} && ` +
    `{ command -v xvfb-run >/dev/null && timeout 120 xvfb-run -a openscad --autocenter --viewall --imgsize 640,480 -o ${quote(`${base}.png`)} ${quote(`${base}.scad`)} >/dev/null 2>&1; true; } && ` +
    `ls -l ${quote(`${base}.stl`)}`
  );
}

/** Qué falló y las últimas líneas: el error está al final del registro, no al principio. */
export function scadFailure(output: string): { step: 'instalar' | 'generar'; detail: string } {
  const lines = output.split('\n').filter((l) => l.trim() && !l.startsWith('@@'));
  const at = output.lastIndexOf('@@paso generar');
  if (at < 0) return { step: 'instalar', detail: lines.slice(-12).join('\n') };
  const after = output.slice(at).split('\n').filter((l) => l.trim() && !l.startsWith('@@'));
  const errors = after.filter((l) => /error|warning|syntax/i.test(l));
  return { step: 'generar', detail: (errors.length ? errors : after).slice(-8).join('\n') };
}

/** Segundo intento: el modelo ve su código y el error de OpenSCAD. */
export function scadFixPrompt(request: string, code: string, error: string, imageDescription?: string): string {
  return `${scadPrompt(request, imageDescription)}\n\nTu código anterior falló.\n\`\`\`openscad\n${code}\n\`\`\`\nError de OpenSCAD:\n${error}\nEscribe el código corregido (menos de 60 líneas, sin módulos con argumentos).`;
}
