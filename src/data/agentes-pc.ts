/**
 * Agentes del computador (P107/P108, fase 2): Claude Code y Codex como programas del propio equipo, en `~/.pyrohorns/agentes/bin`.
 * Versión y huella fijadas: si la descarga no coincide, no se instala. Linux y macOS (x64 y arm64); en Windows no (plan de paridad).
 * - Claude Code 2.1.358: paquetes oficiales de npm por plataforma (`@anthropic-ai/claude-code-<plataforma>`), huella SHA-512 del registro.
 *   Licencia de Anthropic (no libre): no se copia al repo ni se empaqueta; se baja en el equipo del usuario, como ya hace el teléfono.
 * - Codex 0.175.0 (Apache-2.0, `openai/codex`): el mismo pin que el teléfono; trae también su ejecutor de comandos (`codex-code-mode-host`).
 */
export type AgentePc = 'claude' | 'codex';
export type Plataforma = 'linux-x64' | 'linux-arm64' | 'darwin-x64' | 'darwin-arm64';

export interface Descarga {
  url: string;
  /** Algoritmo de la huella. */
  hash: 'sha256' | 'sha512';
  huella: string;
  /** Archivo que se instala, dentro del paquete. */
  dentro: string;
  /** Nombre con que queda en la carpeta de agentes. */
  como: string;
}

export const VERSIONES_PC = { claude: '2.1.358', codex: '0.175.0' } as const;

const npm = (p: string) => `https://registry.npmjs.org/@anthropic-ai/claude-code-${p}/-/claude-code-${p}-${VERSIONES_PC.claude}.tgz`;
const CLAUDE: Record<Plataforma, string> = {
  'linux-x64': '849ceaecafa85b02d901ee95969080be4d961376502b26f34af7811376bef550f920240792873e279c2ed5a89a6c9b9369f308987112f62f4241823a2df17528',
  'linux-arm64': '620a7a730050aee0e000124c1ae36a53dbf30647b4e936365e74ba4d6afeecb8107e2292070aabad3166282202755411648c35f99f0e4e8c4032abd4abe71a12',
  'darwin-x64': 'e3e285877f51c69e6b5137ed194652e1a6cc6f4aed7f286f45577fe8d5a892d201b04fa599f30c54c9868a9ab534a4bea14211472be9a9f901339e0f600f6abb',
  'darwin-arm64': 'ca00069f604f4a5aebde40028ae3c6e4fde47886f830425a50555621daae1f663eddc4eb23058a0a8c29d47a817d08b75144beab460230ad2fdcbaae70cd10d8',
};

const CODEX_TRIPLE: Record<Plataforma, string> = {
  'linux-x64': 'x86_64-unknown-linux-musl',
  'linux-arm64': 'aarch64-unknown-linux-musl',
  'darwin-x64': 'x86_64-apple-darwin',
  'darwin-arm64': 'aarch64-apple-darwin',
};
const CODEX: Record<Plataforma, { principal: string; ejecutor: string }> = {
  'linux-x64': { principal: '9ed2110b4f0a2792faa7ee5a6bec2c56c14204470affbdef0f03c4c184299c42', ejecutor: 'be7a350db0abde72fe8a945f8939852b5ef4390dc3e12be0aaa7043f23bf2bca' },
  'linux-arm64': { principal: 'c0a23098ae235cb4336e04fe86a19dc0ffc81bcbcc07f7c1cc5e39dc88e11bad', ejecutor: '04f160c7fe00678cbd307dee2287d30bfd04327a25fb6be945966c4bfa091611' },
  'darwin-x64': { principal: '35674209c472b04fb458ca4d02f46652b29de25d537cd7eea3cf21b8031e3356', ejecutor: '01edd20fb594117b548273a90fe1bd24e1b9e04ae4223890eba110ab3fd40f74' },
  'darwin-arm64': { principal: '256570f8e2078e860bf28b03edd0f4494f30423a7ac87dfd6c4ea1263b263c3d', ejecutor: '1d2b513a71cfa7715684fd3902c973eb098d7088c42068149c54f017daae5453' },
};
const codexUrl = (nombre: string, t: string) => `https://github.com/openai/codex/releases/download/rust-v${VERSIONES_PC.codex}/${nombre}-${t}.tar.gz`;

/** Lo que se baja para un agente en una plataforma (Codex son dos paquetes). */
export function descargas(id: AgentePc, p: Plataforma): Descarga[] {
  if (id === 'claude') return [{ url: npm(p), hash: 'sha512', huella: CLAUDE[p], dentro: 'package/claude', como: 'claude' }];
  const t = CODEX_TRIPLE[p];
  return [
    { url: codexUrl('codex', t), hash: 'sha256', huella: CODEX[p].principal, dentro: `codex-${t}`, como: 'codex' },
    { url: codexUrl('codex-code-mode-host', t), hash: 'sha256', huella: CODEX[p].ejecutor, dentro: `codex-code-mode-host-${t}`, como: 'codex-code-mode-host' },
  ];
}

export const PLATAFORMAS: Plataforma[] = ['linux-x64', 'linux-arm64', 'darwin-x64', 'darwin-arm64'];

/** `linux`/`macos` y `x86_64`/`aarch64` (lo que informa el núcleo) a la plataforma de las descargas; null si no hay. */
export function plataformaDe(os: string, arch: string): Plataforma | null {
  const so = os === 'linux' ? 'linux' : os === 'macos' ? 'darwin' : null;
  const a = arch === 'x86_64' ? 'x64' : arch === 'aarch64' ? 'arm64' : null;
  return so && a ? (`${so}-${a}` as Plataforma) : null;
}
