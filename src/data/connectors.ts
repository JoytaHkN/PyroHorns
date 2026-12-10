/** Conectores MCP remotos para Claude Code en el Taller (direcciones comprobadas el 2026-12-10). El acceso se autoriza con /mcp. */
export const MCP_SERVERS = [
  { id: 'notion', label: 'Notion', emoji: '🗒️', url: 'https://mcp.notion.com/mcp' },
  { id: 'canva', label: 'Canva', emoji: '🖼️', url: 'https://mcp.canva.com/mcp' },
  { id: 'figma', label: 'Figma', emoji: '📐', url: 'https://mcp.figma.com/mcp' },
  { id: 'linear', label: 'Linear', emoji: '📋', url: 'https://mcp.linear.app/mcp' },
  { id: 'atlassian', label: 'Jira y Confluence', emoji: '🧩', url: 'https://mcp.atlassian.com/v1/mcp' },
  { id: 'vercel', label: 'Vercel', emoji: '▲', url: 'https://mcp.vercel.com' },
  { id: 'huggingface', label: 'Hugging Face', emoji: '🤗', url: 'https://huggingface.co/mcp' },
];

export const mcpAddCommand = (id: string, url: string) => `claude mcp add --transport http --scope user ${id} ${url}`;
