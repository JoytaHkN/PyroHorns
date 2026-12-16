/** Lee y escribe el `.mcp.json` de un proyecto, dentro del Debian de la app (mismo patrón que proyecto-archivos.tsx). */
import { File } from 'expo-file-system';

const mcpFile = (hostRoot: string) => new File(`file://${hostRoot}/.mcp.json`);

/** El texto del archivo, o vacío si el proyecto todavía no tiene uno. */
export async function readMcpFile(hostRoot: string): Promise<string> {
  const file = mcpFile(hostRoot);
  if (!file.exists) return '';
  return file.text();
}

export async function writeMcpFile(hostRoot: string, content: string): Promise<void> {
  await mcpFile(hostRoot).write(content);
}
