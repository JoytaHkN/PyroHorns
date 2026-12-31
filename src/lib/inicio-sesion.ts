/**
 * «Inicio de sesión» (pedido del 2026-12-14): GitHub, Claude Code y Codex (ChatGPT) se inician desde Ajustes, sin terminal. Se corren dentro del
 * Debian de la app, que es donde viven esas sesiones, así que valen para el Taller, Finanzas, «Subir a GitHub» y todo lo demás. Puro: las órdenes,
 * leer su estado y sacar de su salida la dirección y el código que hay que usar en el navegador.
 */
import { CLAUDE_CODE_COMMAND } from '@/data/claude-code';
import { codexPreparar } from '@/data/agent-clis';
import { installTerminalShellScript, withSlot, type DualService, type Slot } from '@/lib/cuentas-dobles';

export type Service = 'github' | 'claude' | 'codex';

export const SERVICES: { id: Service; label: string; emoji: string; blurb: string }[] = [
  { id: 'github', label: 'GitHub', emoji: '🐙', blurb: 'Subir proyectos, clonar tus repositorios y usar «Subir a GitHub» del Taller.' },
  { id: 'claude', label: 'Claude (Claude Code)', emoji: '🟠', blurb: 'El Taller con Claude y «Obtener con Claude» de Finanzas. Tu suscripción o consola de Anthropic.' },
  { id: 'codex', label: 'ChatGPT (Codex)', emoji: '🟢', blurb: 'El Taller con Codex, el botón «Codex» de la terminal y «Obtener con Codex» de Finanzas. Tu cuenta de ChatGPT: se asocia una sola vez, aquí.' },
];

const head = 'exec 2>&1; export DEBIAN_FRONTEND=noninteractive';

/**
 * Enrutamiento de modelos de Claude Code (pedido del usuario): por defecto Sonnet programa; lo liviano (investigar, buscar,
 * resumir) se delega al subagente «investigador» (Haiku, más rápido y barato); lo pesado (arquitectura, refactors grandes,
 * depuración difícil) se delega a «arquitecto» (Opus). Queda en $HOME/.claude, así que vale para cualquier proyecto que se
 * abra en el Taller, no solo para uno. Idempotente: puede correr en cada inicio de sesión sin duplicar nada.
 */
const claudeRoutingScript = `mkdir -p "$HOME/.claude/agents"
cat > "$HOME/.claude/agents/investigador.md" <<'EOF'
---
name: investigador
description: Para investigar, buscar información o resumir documentos. Nunca escribe ni edita código.
model: haiku
---
Investiga y resume lo pedido, citando de dónde sale cada dato cuando se pueda. No escribas ni edites código: si la tarea en el fondo es programar, dilo y que se reasigne al modelo principal o al agente "arquitecto".
EOF
cat > "$HOME/.claude/agents/arquitecto.md" <<'EOF'
---
name: arquitecto
description: Para tareas pesadas -- arquitectura compleja, refactors grandes de varios archivos, depuracion dificil o decisiones de diseno de alto impacto.
model: opus
---
Resuelve la tarea pesada con el maximo cuidado: piensa el diseno completo antes de tocar codigo, considera casos borde y el impacto en el resto del proyecto.
EOF
grep -q PYROHORNS-ROUTING "$HOME/.claude/CLAUDE.md" 2>/dev/null || cat >> "$HOME/.claude/CLAUDE.md" <<'EOF'

<!-- PYROHORNS-ROUTING -->
# Enrutamiento de modelos (PyroHorns)
Por defecto programas tu mismo. Si una tarea es sobre todo investigar, buscar o leer (sin escribir codigo), delegala al subagente "investigador" (Haiku). Si es pesada -- arquitectura compleja, refactor grande de varios archivos, depuracion muy dificil -- delegala al subagente "arquitecto" (Opus). Nunca dejes que Haiku escriba o edite codigo: su unico rol es investigar.
EOF`;

/** Escribe una línea por servicio: «GITHUB ok usuario», «CLAUDE no», «CODEX falta» (falta = no está instalado). */
export const statusScript = (): string =>
  `exec 2>&1 </dev/null; ` +
  `if command -v gh >/dev/null; then gh auth status >/dev/null 2>&1 && echo "GITHUB ok $(gh api user --jq .login 2>/dev/null)" || echo "GITHUB no"; else echo "GITHUB falta"; fi; ` +
  `if command -v claude >/dev/null; then claude auth status --json 2>/dev/null | grep -Eq '"loggedIn": *true' && echo "CLAUDE ok" || echo "CLAUDE no"; else echo "CLAUDE falta"; fi; ` +
  `if command -v codex >/dev/null; then codex login status 2>&1 | grep -qiE '^logged in' && echo "CODEX ok" || echo "CODEX no"; else echo "CODEX falta"; fi`;

export type State = 'ok' | 'no' | 'falta';

export interface Status {
  state: State;
  /** Por ejemplo, el usuario de GitHub. */
  who?: string;
}

/**
 * ¿`codex login status` dice que hay cuenta? Con cuenta escribe «Logged in using ChatGPT» (o «… an API key»); sin ella, «Not logged
 * in» (CLI 0.175, comprobado el 2026-12-28). Vale con el código de salida delante, como lo devuelve `linuxRun`.
 */
export const codexConCuenta = (output: string): boolean => /^logged in\b/im.test(plain(output));

/** Lo que dice y ofrece cada tarjeta. Codex se instala una sola vez (aquí o con el botón de la terminal); aquí solo se asocia la cuenta. */
export function serviceCopy(service: Service, st: Status | undefined): { line: string; action: string } {
  if (st === undefined) return { line: 'Mirando…', action: 'Iniciar sesión' };
  if (service === 'codex') {
    if (st.state === 'ok') return { line: '✓ Cuenta asociada: la usan el Taller y el chat general', action: 'Asociar otra cuenta' };
    if (st.state === 'no') return { line: 'Instalado: falta asociar tu cuenta de ChatGPT', action: 'Asociar cuenta' };
    return { line: 'No instalado: se instala una sola vez (aquí o con el botón «Codex» de la terminal)', action: 'Instalar y asociar cuenta' };
  }
  if (st.state === 'ok') return { line: `✓ Conectado${st.who ? ` como ${st.who}` : ''}`, action: 'Entrar con otra cuenta' };
  if (st.state === 'falta') return { line: 'No instalado: se instala al iniciar sesión', action: 'Iniciar sesión' };
  return { line: 'Sin iniciar sesión', action: 'Iniciar sesión' };
}

export function parseStatus(output: string): Record<Service, Status> {
  const out: Record<Service, Status> = { github: { state: 'no' }, claude: { state: 'no' }, codex: { state: 'no' } };
  for (const line of output.split('\n')) {
    const m = /^(GITHUB|CLAUDE|CODEX) (ok|no|falta)(?: (\S+))?$/.exec(line.trim());
    if (!m) continue;
    out[m[1]!.toLowerCase() as Service] = { state: m[2] as State, ...(m[3] ? { who: m[3] } : {}) };
  }
  return out;
}

/** Instala la herramienta si falta (con su huella fijada) y empieza el inicio de sesión. */
export function loginScript(service: Service, slot: Slot = 'app', terminalChoice: Partial<Record<DualService, Slot>> = {}): string {
  // Spec 002: la Cuenta 2 se guarda aparte (su carpeta) y la terminal queda lista para usar la cuenta elegida para ella; la 1, donde siempre.
  const terminal = slot === 'terminal' ? `${installTerminalShellScript(terminalChoice)} && ` : '';
  switch (service) {
    case 'github':
      return `${head} && { command -v gh >/dev/null || { apt-get update && apt-get install -y git gh ca-certificates; }; } && gh auth login --hostname github.com --git-protocol https --web && gh auth setup-git`;
    case 'claude':
      return `${head} && ${CLAUDE_CODE_COMMAND.replace(/ && claude$/, '')} && {\n${claudeRoutingScript}\n} && ${terminal}${withSlot('claude', slot, 'claude auth login --claudeai')}`;
    case 'codex':
      // La misma preparación que el botón de la terminal: si ya se instaló allí, no se repite nada y solo se asocia la cuenta.
      return `${head} && ${codexPreparar()} && ${terminal}${withSlot('codex', slot, 'codex login --device-auth')}`;
  }
}

export const logoutScript = (service: Service): string =>
  `${head}; ${service === 'github' ? 'gh auth logout --hostname github.com' : service === 'claude' ? 'claude auth logout' : 'codex logout'}`;

/** Quita los colores de la terminal. */
// eslint-disable-next-line no-control-regex
export const plain = (text: string): string => text.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, '');

/** Solo se abren estas páginas: lo que sale del programa podría venir manipulado. */
const HOSTS = ['github.com', 'auth.openai.com', 'chatgpt.com', 'claude.ai', 'claude.com', 'platform.claude.com', 'console.anthropic.com'];
export function safeUrl(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`)) ? u.toString() : null;
  } catch {
    return null;
  }
}

export interface Pending {
  url?: string;
  /** El código de un solo uso que se escribe en la página (GitHub y ChatGPT). */
  code?: string;
  /** Claude muestra un código en la página y lo pide de vuelta. Su aviso «Paste code here» no acaba en salto de línea y la app lee por líneas: no llega nunca, así que basta con su dirección. */
  needsCode: boolean;
}

/** Lo que hay que hacer en el navegador, según lo que va imprimiendo el programa. */
export function pending(output: string): Pending {
  const text = plain(output);
  const url = /https:\/\/[^\s)"']+/g;
  const found = (text.match(url) ?? []).map((u) => safeUrl(u.replace(/[.,]$/, ''))).filter((u): u is string => !!u);
  // Preferimos el último que mostró (el de Claude cambia en cada intento).
  const link = found[found.length - 1];
  const code = /(?:one-time code[^A-Z0-9\n]*|código[^A-Z0-9\n]*)\n?\s*([A-Z0-9]{4,5}-[A-Z0-9]{4,5})/i.exec(text)?.[1] ?? /\b([A-Z0-9]{4}-[A-Z0-9]{4,5})\b/.exec(text.split(/one-time code/i)[1] ?? '')?.[1];
  return { ...(link ? { url: link } : {}), ...(code ? { code } : {}), needsCode: /paste code here/i.test(text) || /^https:\/\/claude\.ai\/oauth\/authorize/.test(link ?? '') };
}
