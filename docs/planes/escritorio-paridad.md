# Escritorio: paridad con el APK en Linux y Windows como servidor de modelos (P107)

> **Aprobado (P108, 2027-01-02):** procesos y PTY para Linux primero, luego los agentes; lo exclusivo del teléfono se oculta en el PC (con «enviar archivos al teléfono» en lugar de «compartir cerca»); el servidor de Windows usa llave propia + IP de Tailscale.
> **Fase 2 (en curso, sin probar en un PC):** Claude Code 2.1.358 y Codex 0.175.0 en `~/.pyrohorns/agentes/bin` (huellas fijadas, `src/data/agentes-pc.ts`; instalar y entrar en «Agentes en este computador»), con el `PATH` del núcleo y los mismos guiones del teléfono; faltan Antigravity y DeepSeek Harness y la cuenta 2 en el PC.
> **Fase 1 (hecha):** `desktop-tauri/src/procesos.rs` (`proc_run`, `agent_*`, `pty_*`; Linux y macOS) y el puente `linuxRun`/`agent*`/`pty*` de `terminal.tsx`; falta ver el CI y la pantalla de terminal (xterm.js, fase 3).
> Pedido (2027-01-02): los otros agentes también en el PC; **Linux con todas las funciones del APK**; **Windows restringido**, como base de un
> GGUF personal remoto con Tailscale y lo fácil de aplicar allí. **Estado: propuesto, sin construir. Necesita visto bueno.**

## Por qué hoy los otros agentes no están en el PC
No es una barrera técnica: es lo que se hizo primero. En el teléfono, Claude Code, Codex, Antigravity y DeepSeek Harness corren **dentro del Debian
de la app** (`linuxRun`, `agentStart`, terminal, 29 archivos dependen de eso). En el PC esa capa no existe (`terminal.tsx` web devuelve vacío). OpenCode
se hizo antes porque habla por HTTP (no necesita terminal) y su licencia (MIT) está verificada. Los demás son programas de línea de órdenes que en un PC
se instalan directo; falta **la pieza común**: lanzar procesos y terminales desde el núcleo Rust.

## Estado medido (`src/lib/herramientas.ts`, 66 herramientas)
- 43 «todas», 1 solo escritorio, **22 solo móvil** (14 piden Debian). Las 22: servidores locales, apps por defecto, elegir agente, terminal, agentes CLI,
  metodología, MCP, proveedores OpenCode, escáner, sellos, rutinas, ubicar foto, descargar videos, transmitir, torrents, auditoría, privacidad, VPN,
  compartir cerca, pantalla del PC, instalar, sensores.
- Las 3 «todas con Debian» (Taller, Bandit, Fotos pro) hoy solo funcionan en el PC por OpenCode (Taller) o no funcionan.

## Qué se puede llevar y qué no (22 solo móvil)
| Grupo | Herramientas | En Linux | En Windows |
|---|---|---|---|
| Necesitan procesos/terminal | terminal, agentes CLI, metodología, MCP, servidores locales, elegir agente, proveedores OpenCode, instalar | Sí, con la capa de procesos (PTY) | Sí (ConPTY), pero se dejan fuera |
| Hechas con programas que existen en PC | descargar videos (yt-dlp), torrents, fotos pro, ubicar foto, auditoría, rutinas | Sí | Algunas fáciles (yt-dlp, torrents) |
| Exclusivas del teléfono | VPN, sensores, compartir cerca, transmitir, apps por defecto, sellos, escáner con cámara, privacidad (permisos Android) | **No tienen sentido** o cambian de forma (p. ej. escáner con la cámara web, transmitir → enviar al teléfono) | No |
| Ya resueltas | pantalla del PC (es el PC) | — | — |

## Las dos vías
**Linux (completo).** Fases, cada una con CI en Linux y pruebas de Rust:
1. **Capa de procesos** (`procesos.rs`): `proc_run` (orden con límite de tiempo, sin shell), `proc_spawn` (proceso vivo con salida por eventos) y
   **PTY** (`portable-pty`, MIT) para la terminal de la pestaña. Con esto, `linuxRun`/`agentStart`/`terminal*` del puente web dejan de ser vacíos.
2. **Agentes**: instalar cada CLI con huella y versión fijadas (Claude Code instalador nativo, Codex binario, Antigravity, dsh); cuentas dobles por
   carpeta de datos (como `cuentas-terminal` en el teléfono); el Taller de un PC elige agente como el del teléfono. Cada licencia se verifica antes.
3. **Terminal y herramientas de desarrollo** (terminal, agentes CLI, metodología, MCP, servidores locales).
4. **Las herramientas con programa de PC** (yt-dlp, torrents, fotos pro, auditoría, rutinas).
5. **Equivalentes del PC** de lo exclusivo del teléfono, solo si las quieres (escáner con cámara web, etc.).

**Windows (restringido, «servidor de modelos»).** La app en Windows es la base de tu **GGUF personal remoto**: 
- Motor llama.cpp (Vulkan) ya incluido; pantalla «Mi servidor»: elegir/descargar modelos, encender, ver consumo.
- **Tailscale** del instalador ya está; el servidor se ata a la IP de Tailscale (no a toda la red) y pide una **llave de acceso** propia (`--api-key`);
  el teléfono lo usa como «Mi PC» (ya existe) y ahora también desde fuera de casa, sin abrir puertos.
- Fácil de aplicar en Windows: OpenCode (ya), yt-dlp, torrents, voz y dictado (ya), Mis documentos (ya). Se **ocultan** lo que no aplica
  (terminal, agentes CLI, Taller con agentes salvo OpenCode, VPN, sensores…).

## Riesgos
- Cada agente CLI cambia su instalación a menudo: versión y huella fijadas, como con OpenCode (y subidas a propósito).
- PTY en Windows (ConPTY) se deja para después a propósito.
- Todo se compila solo en Actions (no hay `cargo` en el teléfono) y nada se puede probar en un PC real desde aquí: cada fase queda «sin probar en un PC».
- Antigravity y Claude Code: verificar licencias/términos de redistribución antes de empaquetar; se instalan desde su origen, no se copian al repo.

## Decisiones que necesita
1. Orden: procesos primero (recomendado) o el servidor de Windows primero.
2. Qué de lo exclusivo del teléfono quieres con equivalente en el PC.
3. Si la llave de acceso del servidor remoto basta o quieres además lista de dispositivos (S1–S19: no añado restricciones por mi cuenta).
