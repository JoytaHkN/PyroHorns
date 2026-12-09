/** Vista previa de lo que corre en el teléfono (servidores de desarrollo de Debian). Puro salvo `probePorts`. */
export const COMMON_PORTS = [3000, 3001, 4173, 4200, 5000, 5173, 5500, 8000, 8080, 8888, 9000];

/** «5173», «localhost:3000» o una dirección http de este teléfono → dirección completa; null si no es de este teléfono. */
export function previewUrl(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  if (/^\d{2,5}$/.test(text)) return Number(text) < 65536 ? `http://127.0.0.1:${text}/` : null;
  const m = text.match(/^(?:https?:\/\/)?(127\.0\.0\.1|localhost)(:\d{2,5})?(\/.*)?$/i);
  return m ? `http://${m[1]!.toLowerCase()}${m[2] ?? ''}${m[3] ?? '/'}` : null;
}

/** Qué puertos responden ahora mismo (cualquier respuesta cuenta, también un 404). */
export async function probePorts(ports: number[] = COMMON_PORTS, ms = 700): Promise<number[]> {
  const alive = await Promise.all(
    ports.map(async (port) => {
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), ms);
      try {
        await fetch(`http://127.0.0.1:${port}/`, { method: 'HEAD', signal: abort.signal });
        return port;
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    }),
  );
  return alive.filter((p): p is number => p !== null);
}
