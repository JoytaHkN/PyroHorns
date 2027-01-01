# OpenCode en el PC (Windows y Linux) — plan por fases (P101, pedido el 2027-01-01)

**Decisión del usuario:** opción B, instalar OpenCode en el PC como en el Debian del teléfono, con el Taller y el presupuesto de Go.

## Punto de partida (medido)
- En el teléfono, OpenCode corre dentro de un Debian: servidor en `127.0.0.1` con contraseña aleatoria (`PyroHornsOpenCode.kt`), la app habla por HTTP/SSE
  (`src/lib/opencode-local.ts`) y usa `linuxRun` para cosas sueltas (crear carpeta, leer `auth.json`). En el PC esas funciones son un vacío
  (`modules/pyrohorns-llama/src/terminal.tsx`: «Solo en Android»).
- 62 usos de `linuxRun`/`linuxInstall` y 77 referencias a `/workspace` en `src`. Para OpenCode y su presupuesto solo importan ~15 (opencode-local, opencode-uso,
  agent.ts, cuentas-dobles, inicio-sesion, linux-job); el resto (Claude Code, Codex, Antigravity, vídeos, Fotos pro…) queda fuera de este plan.
- OpenCode es MIT (`anomalyco/opencode`, v2.7.0) y publica binarios únicos: `opencode-linux-x64.tar.gz` (131 MB, sha256 `da3079ad…1c60`) y
  `opencode-windows-x64.zip` (132 MB, sha256 `f4c6984b…d7fa`). Hace falta fijar versión y huella en el CI o en la app, como con llama.cpp.

## Fases (cada una con pruebas y CI verde; «sin probar en un PC» hasta que el usuario lo use)
1. **Servidor y cuentas.** Módulo Rust `opencode.rs`: instalar el binario fijado (descarga con huella a la carpeta de datos), arrancar
   `opencode serve` en `127.0.0.1` con contraseña aleatoria y una carpeta de datos por cuenta (Cuenta 1 y 2, como en P026), estado, parada al cerrar la app y config del proxy.
   Puente web: `openCodeStart/Status/Stop/Config` y `cliInstalled('opencode')`. **Resultado:** el chat general del PC puede usar los modelos gratis y los de Go.
2. **Llave y presupuesto.** Guardar la llave de opencode.ai en la cuenta elegida (escribir `auth.json` con archivos, no con `linuxRun`), leer el uso de Go
   (`leerUsoGo` pasa a leer la llave por archivos) y que `refrescarUsoGo`, el Reparto y los modos de ahorro funcionen igual que en la APK. «Inicio de sesión» en el PC para OpenCode.
3. **Taller con OpenCode.** Proyectos como carpetas del PC (p. ej. `~/PyroHorns/proyectos`) en lugar de `/workspace`; `mkdir`, clonar y git desde Rust; el servidor de OpenCode
   con la carpeta del proyecto como directorio de trabajo; aprobaciones de herramientas como en el teléfono; relevo y salto de agente solo entre los agentes que existan en el PC.
4. **Instalador.** Mi PC/instaladores: OpenCode se baja la primera vez (no va dentro del .deb/.exe para no sumar 130 MB), con progreso y reintento.

## Lo que el usuario debe decidir antes de la fase 3 (seguridad: solo lo elegido)
En el teléfono las herramientas de OpenCode (bash, editar archivos) corren dentro de Debian, aislado del resto del teléfono. En el PC correrían **directamente en tu sistema**:
- **Opción 1 — Libre:** OpenCode trabaja con tus permisos, en cualquier carpeta. Igual que en «Acceso total» del teléfono.
- **Opción 2 — Carpeta del proyecto (recomendada):** el directorio de trabajo es el proyecto y las aprobaciones del Taller (`AgentQuestionModal`) piden permiso para salirse de él.
- **Opción 3 — Aislado:** dentro de WSL (Windows) o un contenedor (Linux). Aísla del todo, pero exige instalar WSL o Podman/Docker.

## Fuera de alcance por ahora
Claude Code, Codex, Antigravity y el resto de `linuxRun` en el PC; la terminal Debian; `/workspace` fuera del Taller.

## Fase 3 — Taller en el PC (hecha, sin probar en un PC)
- Núcleo (`opencode.rs`): `proyectos_listar` (carpetas con `.git` a un nivel), `proyecto_nuevo` (`git init`) y `proyecto_clonar` (solo `https://`, `git clone -- url nombre` por proceso, sin shell); el nombre se valida (una componente, sin `..` ni puntos iniciales).
- App: `src/lib/taller-pc.ts`; `taller.tsx` usa el núcleo en el PC, OpenCode por defecto, sin «Conectar GitHub», «Ver mis repositorios», importar ni Debian. Las aprobaciones de OpenCode (incluida salirse del proyecto, Opción 2) ya pasaban por `AgentQuestionModal`.
- Falta: clonar repos privados (sin `gh` en el PC: depende del git del usuario), otros agentes en el PC.
