/**
 * `.mcp.json` de un proyecto: servidores MCP para Claude Code (formato estándar, clave `mcpServers`). Puro: solo
 * lee y escribe el texto; leer/escribir el archivo real vive en mcp-servers.ts. Codex (TOML) y OpenCode tienen su
 * propio formato de servidores MCP y quedan fuera de esta pantalla por ahora.
 */
export interface McpServer {
  name: string;
  command: string;
  args: string[];
  env: Record<string, string>;
}

interface RawServer {
  command?: unknown;
  args?: unknown;
  env?: unknown;
}

/** Tolerante: archivo vacío, inexistente o mal formado se lee como «sin servidores». */
export function parseMcpConfig(json: string): McpServer[] {
  if (!json.trim()) return [];
  try {
    const data = JSON.parse(json) as { mcpServers?: Record<string, RawServer> };
    const servers = data.mcpServers ?? {};
    return Object.entries(servers)
      .filter(([name]) => !!name)
      .map(([name, s]) => ({
        name,
        command: typeof s.command === 'string' ? s.command : '',
        args: Array.isArray(s.args) ? s.args.filter((a): a is string => typeof a === 'string') : [],
        env: s.env && typeof s.env === 'object' ? Object.fromEntries(Object.entries(s.env as Record<string, unknown>).filter(([, v]) => typeof v === 'string')) as Record<string, string> : {},
      }));
  } catch {
    return [];
  }
}

export function serializeMcpConfig(servers: McpServer[]): string {
  const mcpServers = Object.fromEntries(
    servers.map((s) => [s.name, { command: s.command, args: s.args, env: s.env }]),
  );
  return `${JSON.stringify({ mcpServers }, null, 2)}\n`;
}
