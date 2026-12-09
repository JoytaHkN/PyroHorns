/**
 * Modelos 3D (opción A, aprobada el 2026-12-09): el modelo de chat escribe código OpenSCAD y el Debian de la app lo convierte
 * en un archivo STL. Sin modelo nuevo. Puro (la orden para Debian se arma aquí; se ejecuta con `runJob`).
 */
const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** Con acceso a los archivos del teléfono se guarda donde se ve; si no, dentro del Debian de la app. */
export const scadDir = (share: boolean) => (share ? '/sdcard/PyroHorns/3d' : '/workspace/3d');

/** Lo que se le pide al modelo: solo código, con medidas en milímetros y parámetros arriba. */
export function scadPrompt(request: string): string {
  return (
    'Escribe un modelo 3D en OpenSCAD para lo siguiente. Responde SOLO con el código dentro de un bloque ```openscad, sin explicaciones.\n' +
    'Reglas: medidas en milímetros; define los parámetros al principio con variables; usa solo cube, sphere, cylinder, translate, rotate, scale, ' +
    'union, difference, intersection, hull, linear_extrude, rotate_extrude, polygon, circle, square y mirror; usa $fn = 64 en las formas redondas; ' +
    'una sola pieza que se pueda imprimir, apoyada en z = 0; no uses include, use, import ni surface.\n\n' +
    `Pedido: ${request.trim()}`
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

/** Instala OpenSCAD si falta, guarda el código y genera el STL (y una vista previa si se puede, sin que falle el resto). */
export function scadScript(code: string, name: string, folder: string): string {
  const dir = quote(folder);
  const base = `${folder}/${name}`;
  return (
    `exec 2>&1 </dev/null; export DEBIAN_FRONTEND=noninteractive; ` +
    `command -v openscad >/dev/null || { apt-get update && apt-get install -y openscad xvfb; } && ` +
    `mkdir -p ${dir} && printf '%s' ${quote(code)} > ${quote(`${base}.scad`)} && ` +
    `timeout 300 openscad -o ${quote(`${base}.stl`)} ${quote(`${base}.scad`)} && ` +
    `{ command -v xvfb-run >/dev/null && timeout 120 xvfb-run -a openscad --autocenter --viewall --imgsize 640,480 -o ${quote(`${base}.png`)} ${quote(`${base}.scad`)} >/dev/null 2>&1; true; } && ` +
    `ls -l ${quote(`${base}.stl`)}`
  );
}
