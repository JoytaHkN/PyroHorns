/**
 * Claude Code (la CLI oficial) en Debian o Ubuntu: repositorio apt firmado por Anthropic. La huella de la clave es la publicada
 * en code.claude.com/docs/en/setup (consultada el 2026-12-08); si no coincide, no se instala (S12-C).
 */
export const CLAUDE_KEY_FINGERPRINT = '31DDDE24DDFAB679F42D7BD2BAA929FF1A7ECACE';

export const CLAUDE_CODE_COMMAND =
  '{ command -v claude >/dev/null || { apt update && apt install -y curl gnupg ca-certificates && ' +
  'install -d -m 0755 /etc/apt/keyrings && curl -fsSL https://downloads.claude.ai/keys/claude-code.asc -o /etc/apt/keyrings/claude-code.asc && ' +
  `gpg --show-keys --with-colons /etc/apt/keyrings/claude-code.asc | grep -q ':${CLAUDE_KEY_FINGERPRINT}:' && ` +
  'echo "deb [signed-by=/etc/apt/keyrings/claude-code.asc] https://downloads.claude.ai/claude-code/apt/stable stable main" > /etc/apt/sources.list.d/claude-code.list && ' +
  'apt update && apt install -y claude-code; }; } && claude';
