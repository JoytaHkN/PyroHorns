# Plan: «Instalar todo» por lotes + herramientas de las capturas (2026-12-21)

Estado: **propuesta, sin código.** Esperan decisión las preguntas del final. Licencias y estado de los repos comprobados con `gh api` el 2026-12-21;
lo que no se pudo comprobar aquí (Alpine, sin teléfono ni GPU) se marca «sin probar».

## 1. Pedido
- Botón **«Instalar todo»** y lotes **Básico / Intermedio / Completo**, con datos móviles o wifi indistintamente (ya no hay decisión por red, 2026-12-20).
- **Básico = todo lo que la app necesita para todas sus funciones** (no solo Fotos pro).
- Mismo comportamiento en el APK (Debian de la app) y en Linux de escritorio (con o sin GPU).
- Revisar las herramientas de las 27 capturas y, si hay algo mejor, proponerlo como reemplazo y decir por qué gana.

## 2. Lotes (tamaños sacados de `src/data/*`; los de CLIs y apt son estimaciones, sin medir)
| Lote | Contenido | Tamaño aprox. |
|---|---|---|
| **Básico** | Debian 13 (30 MB) · Node 24 (58 MB) · apt base (`git python3 python3-venv curl openssh-client tmux`) · Graphify + habilidades del catálogo · CLIs de agentes (Claude Code, Codex 0.175, OpenCode 2.4.6, Antigravity) · modelo de chat según RAM (LFM3 1,7B = 1,1 GB) · embeddings de Cuadernos (Granite 219 MB) · dictado Canary (154 MB) · voz `davefx` (67 MB) | ≈ 2 GB |
| **Intermedio** | Básico + visión (MiniCPM-V 1B, 666 MB) · segunda voz (80–116 MB) · imágenes (SDXS 683 MB + TAESD 10 MB) · herramientas de seguridad «Básicas» y «Defensa» · **Fotos pro: Quitar marcas** (venv + torch CPU + modelos Florence-2/LaMa, varios GB) | ≈ 6–8 GB |
| **Completo** | Intermedio + IOPaint (todo en uno) + Image Extender + Ampliar (§4) + modelos grandes por RAM (Qwen3-VL 4B 2,5 GB, Nemotron Nano 4B 2,8 GB) + generadores de imagen (DreamShaper 1,6 GB…) + resto de grupos de seguridad | ≈ 15–25 GB |

Reglas: cada paso tiene `id`, lote, tamaño y una **comprobación «ya está instalado»** (así «Instalar todo» es repetible y retoma donde quedó);
cola secuencial con una sola barra (`import-bar`), `keepWorking` + aviso «terminó»; huellas SHA-256 donde ya existen; sin bloqueos por red, solo se **muestra** el tamaño antes de empezar.
Un paso que falla no detiene el resto: queda marcado y se puede reintentar.

Dónde vive: `src/lib/instalar-todo.ts` (catálogo y planificador, puro y con pruebas), pantalla `/instalar` (Ajustes → «Instalar»), `kubuntu/instalar-todo.sh <lote>` para Linux con el mismo catálogo
(prueba que ambos usan las mismas versiones, como en `tests/fotos-pro.test.ts`).

## 3. Verificación de lo que se ve en las capturas
Entorno del teléfono: Debian en PRoot **sin Docker, sin systemd, sin root real, sin GPU**. Eso descarta todo lo que sea contenedores o servicios con base de datos pesada.

| Captura | Repo (licencia verificada) | Teléfono (Debian de la app) | PC Linux | Propuesta |
|---|---|---|---|---|
| Jitsi Meet | jitsi/jitsi-meet (Apache-2.0) | No: servidor = Prosody + Jicofo + JVB, UDP y TLS | Solo con dominio y Docker | **Reemplazo:** abrir una sala en `meet.jit.si` (o la instancia que elijas) desde la app. Gana: cero instalación y funciona igual en ambos |
| Plane | makeplane/plane (AGPL-3.0) | No: Postgres + Redis + RabbitMQ + MinIO | Sí, con Docker | **Reemplazo:** «Proyectos» propio (tablero sobre la base cifrada que ya existe; Agenda y Tareas ya están). Gana: sin servidor, sin AGPL, offline |
| Heyform | heyform/heyform (AGPL-3.0) | No: Node + MongoDB + Redis | Sí, con Docker | **Reemplazo:** que el Taller genere el formulario como HTML estático y lo publique (GitHub Pages). Gana: sin base de datos |
| Nextcloud | nextcloud/server (AGPL-3.0, 7,9 GB de repo) | No: PHP + BD + servidor web | Sí, pesado | **Reemplazo:** **Syncthing** (MPL-2.0, binario único, existe para Android y Linux, sincroniza sin servidor) + **copyparty** (MIT, un archivo Python) para compartir por web. Ya existen Nubes (rclone) y Compartir cerca. Gana: ≈ decenas de MB frente a GB |
| Vaultwarden | dani-garcia/vaultwarden (AGPL-3.0) | Compila a aarch64, pero los clientes Bitwarden exigen HTTPS (dominio o túnel) | Igual | **Reemplazo:** archivo `.kdbx` con **KeePassDX** (GPL-3.0, Android) y **KeePassXC** (Linux), sincronizado con Syncthing. Gana: sin servidor ni puertos abiertos |
| Upscayl | upscayl/upscayl (AGPL-3.0, Electron) | No (es una app de escritorio) | Sí; su motor es Real-ESRGAN | **Reemplazo:** pestaña **«Ampliar»** en Fotos pro con Real-ESRGAN (MIT) sobre el mismo entorno de torch ya instalado. Gana: sin Electron ni AGPL, un solo entorno. Variante GPU Vulkan (`realesrgan-ncnn-vulkan`, MIT) solo para x86-64: no hay build arm64 en sus releases. Sin probar |
| RustDesk | rustdesk/rustdesk (AGPL-3.0) | App aparte, no se integra | App aparte | **Reemplazo:** «Mi PC» ya tiene túnel SSH; añadir VNC por ese mismo túnel con visor en WebView. Gana: sin cuenta ni servidores de relevo de terceros. RustDesk queda como enlace opcional |
| OpenHaystack | seemoo-lab/openhaystack (AGPL-3.0) | No: según su README necesita macOS (o un proxy en un Mac) para leer la red Find My | No | **Descartar** |
| Frigate | blakeblackshear/frigate (MIT) | No (Docker, NVR) | Sí, con Docker (+ GPU/Coral opcional) | Solo PC, lote Completo, visto desde el teléfono por Mi PC. Reconoce caras y matrículas: solo con cámaras propias (decisión tuya) |
| geo-sleuth | Oldcircle/geo-sleuth (MIT) | **Sí**: es una *skill* de agente (carpeta `SKILL.md` + scripts) | Sí | **Añadir al catálogo de Habilidades** (ya instala en `~/.claude/skills` y `~/.agents/skills`). Usa OSM/elevación/satélite; para fotos propias o investigación |
| GHunt | mxrch/GHunt (AGPL-3.0) | Python, necesita tus cookies de Google | Igual | **No automatizar.** Útil solo para auditar tu propia cuenta (Privacidad). Decisión tuya |
| God's Eye View | bilawalsidhu/gods-eye-view (README dice MIT; GitHub no la reconoce) | Posible: Node 24 + navegador, sin cuentas ni llaves; globo 3D pesado, sin probar | Sí | Opcional, lote Completo, tras confirmar el archivo LICENSE |
| homedroid | sudiptacmd/homedroid (GPL-3.0) | Es para Termux, no para PyroHorns | — | No integrar; sirve de guía para un teléfono viejo |
| kiri | libracoder/kiri (Apache-2.0) | No (necesita contenedores) | Opcional | **Reemplazo en PC:** **Podman** (en los repos de Debian/Ubuntu, sin servicio root, lee `docker-compose`). Gana: más maduro y sin instalar nada ajeno al sistema (juicio mío, no medido) |
| Hermes Agent | NousResearch/hermes-agent (MIT) | Python, probable en Debian, sin probar | Sí | Añadir como un agente más en «Elegir agente» (F5). Para qué un VPS de pago: la app ya es el servidor (keepWorking) |
| Super-Agent (Miss Dani) | no identifiqué el repo en las capturas | — | — | Dime el nombre del repo. El patrón (disparador → agente → PR) ya existe en Rutinas + Taller |
| Chrome DevTools MCP | ChromeDevTools/chrome-devtools-mcp (BSD-3-Clause) | No: pide Chrome | Sí | Solo PC (Habilidades / Metodología) |
| Estructura de Claude Code | — | — | — | **Ampliar Metodología:** plantilla opcional con `.claude/rules`, `commands`, `skills`, `agents`, `.mcp.json` (hoy crea `AGENTS.md`, `CLAUDE.md` y hooks) |
| espacio.ai (borrar datos) | — | — | — | **Reemplazo «Borrar mis datos»:** «investiga X» (ya existe) lista los corredores de datos, el modelo local redacta la solicitud y la app abre el correo para que **tú confirmes cada envío**. Gana: ningún agente maneja un navegador rellenando formularios en sitios que no controlas (riesgo de inyección) y tus datos no salen a una nube |
| Despegar / LATAM | — | — | — | No es de herramientas; la ignoré |

## 4. Fotos pro, ya hecho, encaja en los lotes
Quitar marcas → Intermedio · Todo en uno (IOPaint) y Cambiar orientación (Image Extender) → Completo · Ampliar (nuevo) → Completo.

## 5. Preguntas (con recomendada)
1. **Contenido del lote Básico:** A (recomendada) lo de la tabla, ≈ 2 GB; B solo Debian + Node + CLIs; C además un modelo de visión.
2. **Licencias AGPL (Plane, Heyform, Nextcloud, Vaultwarden, Upscayl, RustDesk, GHunt):** A (recomendada) no integrar ninguna: reemplazos propios o con licencia permisiva/GPL; B instalarlas como programas externos que el usuario descarga (no se copian ni enlazan) ; C ambas.
3. **Qué construir primero:** A (recomendada) «Instalar todo» + lotes + Ampliar + geo-sleuth en Habilidades; B además Proyectos y Borrar mis datos; C solo los lotes.
4. **GHunt y Frigate (reconocimiento de personas):** A (recomendada) fuera de los lotes, solo bajo petición expresa; B incluirlos en Completo.

## 6. Decisiones del 2026-12-21 (respuestas del titular) y estado
1. **Básico: A, B y C** → tres niveles elegibles: mínimo (B), estándar (A), con visión (C). **Hecho.**
2. **AGPL: C** → reemplazos propios *y* programas externos que el usuario descarga. GHunt queda como externo; Plane, Heyform, Nextcloud, Vaultwarden, Upscayl y RustDesk se resuelven con los reemplazos (no se instalan).
3. **Construir: B** → lotes + «Instalar todo» + Ampliar + geo-sleuth + «Proyectos» + «Borrar mis datos». **Hecho** (sin probar en el móvil).
4. **GHunt y Frigate: B** → dentro de Completo. GHunt en teléfono y PC; Frigate solo en el PC (prepara el `compose.yml`, no enciende nada: faltan las cámaras).
Pendiente: probar en el móvil y en un PC; medir tamaños reales; VNC por el túnel de «Mi PC», Hermes en «Elegir agente», plantilla ampliada de Metodología y Chrome DevTools MCP quedan como propuestas sin construir.
