# Auditoría Funcional y de Navegación — PyroHorns
> Generado: 2026-12-17 · Basado en lectura del código fuente (sin modificaciones al código)
> Realizado después del commit `066f09b` (Plasma DS 3.0)

---

## 1. Resumen ejecutivo

PyroHorns es una aplicación Android de asistente IA local y nube, diseñada para funcionar sin conexión con modelos GGUF descargados en el teléfono. Se orienta a un usuario hispanohablante de Chile que trabaja desde móvil.

**Tecnologías principales:**
- Expo SDK 58 / React Native 0.88
- Expo Router (navegación basada en archivos, rutas bajo `src/app/`)
- Zustand (estado global)
- expo-sqlite + SQLCipher (base de datos cifrada)
- @pyrohorns/llama (módulo nativo propio: motor de inferencia GGUF, terminal, biometría, etc.)
- Debian PRoot dentro de la app (Alpine fue eliminado): agentes CLI, Terminal, herramientas de red
- GitHub Actions: compilación del APK (el móvil no puede compilar nativamente)

**Número de pantallas/rutas identificadas:** 56 archivos `.tsx` en `src/app/`

**Estado general:** La app está en prelanzamiento activo (p544 en el momento de esta auditoría). La mayor parte de las funcionalidades están implementadas y compilan sin errores; muchas se encuentran sin probar en el móvil (ver §9).

---

## 2. Mapa de navegación

La navegación usa Expo Router con un Stack raíz (`src/app/_layout.tsx`). Las pantallas sin `BackHeader` son raíz o punto de entrada; las demás usan `BackHeader` y se apilan sobre la anterior.

```
/ (index.tsx)                  → Pantalla de intro / splash → redirige a /chat al terminar

/chat                          → Conversación principal (Chat IA)
  ↳ /search                   → Configuración de buscador + probador de fuentes

/projects                      → Lista de proyectos (carpetas de trabajo)
  ↳ /taller                   → Taller (gestor de proyectos de código + agente)
    ↳ /taller-chat             → Chat del Taller (Claude Code / Codex / OpenCode / Antigravity)
    ↳ /proyecto-archivos       → Explorador de archivos del proyecto
    ↳ /mcp-servidores          → Configuración de servidores MCP del proyecto
  ↳ /biblioteca-nueva         → Crear/gestionar biblioteca de documentos

/models                        → Catálogo de modelos GGUF (descarga y gestión)
  ↳ /modelos-hf               → Explorador de Hugging Face (buscar y descargar modelos)

/settings                      → Ajustes generales (7 secciones)
  ↳ /cloud                    → Claves de API cloud (NVIDIA, OpenRouter, Gemini, HF, etc.)
  ↳ /nubes                    → Almacenamiento en nube (rclone: Drive, OneDrive, Dropbox)
  ↳ /vpn                      → WireGuard VPN
  ↳ /privacidad               → Auditoría de privacidad + análisis de APK
  ↳ /auditoria                → Auditoría de seguridad (6 herramientas en Debian)
  ↳ /diagnostico              → Diagnóstico del motor + trazas de error
  ↳ /benchmark                → Benchmark de rendimiento (tok/s, RAM)
  ↳ /uso                      → Estadísticas de uso (Claude Code + modelos locales)
  ↳ /modos                    → Editor de prompts de modo + habilidades
  ↳ /agentes-cli              → Versiones y actualización de CLIs (Codex, OpenCode, Antigravity)
  ↳ /opencode-proveedores     → Proveedores de OpenCode (OAuth + clave API)
  ↳ /mis-repos                → Gestión de repositorios GitHub (clonar en Debian)
  ↳ /mi-pc                    → Conexión al motor del PC (llama-server vía SSH)
  ↳ /conectores               → Mapa de conectores (calendario, Drive, banco, GitHub, MCP)
  ↳ /mcp-servidores           → Servidores MCP (también accesible desde Taller)
  ↳ /defaults                 → Apps predeterminadas (notas, archivos)
  ↳ (Mi perfil, pestaña «Perfil»): /mi-perfil → /perfil-identidad, /perfil-asistente (lo que el asistente sabe de mí), /perfil-preferencias, /perfil-privacidad, /settings
  ↳ /inicio-sesion            → Gestión de sesiones (Claude, Codex, Antigravity, banca)

/agenda                        → Notas (estilo Google Keep, cifradas)
  ↳ /note                     → Editor de nota individual (Markdown, checklist, backlinks)
  ↳ /notas-ajustes            → Ajustes de notas (PIN/huella, sincronía, importar/exportar)

/calendario                    → Agenda (calendarios del teléfono + ICS + recordatorios)
  ↳ /events                   → Gestión de feeds ICS y eventos importados

/finanzas                      → Finanzas personales (5 pestañas)

/salud                         → Salud (pasos, sueño, pulso via Gadgetbridge)

/escaner                       → Escáner de documentos (OCR, sellos, PDF)
  ↳ /sellos                   → Firmas y huellas dactilares

/transcribir                   → Transcripción de audio (Whisper GGUF, offline)

/transmitir                    → Emisión a TV (4 pestañas: DirectPlay, Cast, DLNA, Web)

/torrents                      → Descarga de torrents/magnets (aria2 en Debian)

/artefactos                    → Galería y visor de artefactos HTML generados por el chat

/habilidades                   → Instalación y gestión de habilidades (skills)

/cuadernos                     → Cuadernos de estudio (NotebookLM-like)

/idiomas                       → Aprendizaje de idiomas (EN, ZH, RU, DE, FR)
  ↳ /idioma                   → Vista de idioma individual (lecciones, SRS, flashcards)

/ciberseguridad                → Ruta de ciberseguridad (currículo Iplacex)

/supervivencia                 → Guía de supervivencia (kits, emergencias, manual offline)

/material                      → Material educativo de repositorios abiertos
  ↳ /materia-drive            → Materia desde Drive (carpeta de nube como cuaderno)

/aprendizaje                   → Informe de aprendizaje semanal y sugerencias

/modelo3d                      → Generación de modelos 3D (OpenSCAD + visión)

/files                         → Explorador de archivos del teléfono (con visión IA)

/documentos                    → Biblioteca de documentos para RAG (con OCR)

/terminal/[kind]               → Terminal (Debian; parámetro kind: 'debian'|'alpine'|otros)
```

---

## 3. Inventario de pantallas

| Archivo | Título / Descripción | Acceso principal | Notas |
|---|---|---|---|
| `index.tsx` | Intro / splash | Apertura de la app | Redirige a /chat. Full en la primera vez o tras actualización |
| `chat.tsx` | Chat IA | TabBar (Chat) | Motor local GGUF, cloud API o Mi PC; 10 modos de agente |
| `projects.tsx` | Proyectos | TabBar (Proyectos) | Lista de carpetas de trabajo; abre el Taller |
| `taller.tsx` | Taller | /projects, Menú→Crear | Gestión de proyectos de código; agentes CLI |
| `taller-chat.tsx` | Chat del Taller | /taller | Claude Code, Codex, OpenCode, Antigravity; streaming SSE |
| `models.tsx` | Modelos | TabBar (Modelos) | Catálogo GGUF; descarga; chips spec; búsqueda |
| `settings.tsx` | Ajustes | TabBar (Ajustes) | 7 secciones: Motor, Aspecto, Respuestas, Privacidad, Nube, Taller, Acerca de |
| `agenda.tsx` | Notas | Menú→Mi día | Notas cifradas estilo Keep; color, checklist, kanban, recordatorios |
| `note.tsx` | Editor de nota | /agenda | Markdown, checklist, backlinks, historial de deshacer |
| `notas-ajustes.tsx` | Ajustes de notas | /agenda | PIN/huella, sincronía con nube, importar Google Takeout |
| `calendario.tsx` | Agenda | Menú→Mi día | Calendarios del teléfono + ICS; recordatorios; repeticones |
| `events.tsx` | Feeds de agenda | /calendario | Importar/gestionar feeds ICS y eventos externos |
| `finanzas.tsx` | Finanzas | Menú→Mi día | 5 pestañas: Inicio, Historial, Resumen, Patrimonio, Más |
| `salud.tsx` | Salud | Menú→Mi día | Pasos, sueño, pulso via Gadgetbridge; nada sale del teléfono |
| `files.tsx` | Archivos | Menú→Mi día | Explorador de archivos; enviar imagen al chat; visión IA |
| `escaner.tsx` | Escáner | Menú→Medios | OCR de documentos, sellos, exportar PDF |
| `sellos.tsx` | Firmas y huellas | Menú→Medios | Firmas digitales y huellas dactilares; guardado en carpeta |
| `transcribir.tsx` | Transcribir | Menú→Medios | Whisper GGUF offline; audio a texto |
| `transmitir.tsx` | Transmitir | Menú→Medios | Cast a TV: DirectPlay, Cast, DLNA, Web (4 pestañas) |
| `torrents.tsx` | Torrents | Menú→Medios | Magnets y torrents via aria2 en Debian |
| `cuadernos.tsx` | Cuadernos | Menú→Aprender | NotebookLM-like; materiales importados; chat de estudio |
| `idiomas.tsx` | Idiomas | Menú→Aprender | EN, ZH, RU, DE, FR explicados desde español de Chile; SRS |
| `idioma.tsx` | Idioma individual | /idiomas | Lecciones, flashcards, cola SRS del día |
| `ciberseguridad.tsx` | Ciberseguridad | Menú→Aprender | Currículo Iplacex (CCNA-like); módulos y ejercicios |
| `supervivencia.tsx` | Supervivencia | Menú→Aprender | Kits, guías, teléfonos de emergencia; manual offline EN/ES |
| `material.tsx` | Material abierto | Menú→Aprender | Material educativo de repos abiertos; descarga como cuaderno |
| `materia-drive.tsx` | Materia Drive | Menú→Aprender | Carpeta de nube (Drive/OneDrive) como cuaderno; solo lectura |
| `aprendizaje.tsx` | Informe de aprendizaje | Settings | Sugerencias semanales; estadísticas de comprensión |
| `modelo3d.tsx` | Modelo 3D | Menú→Crear | Generación OpenSCAD via visión; previsualización |
| `artefactos.tsx` | Artefactos | Menú→Crear | Galería de artefactos HTML generados por el asistente |
| `habilidades.tsx` | Habilidades | Menú→Crear | Instalar/gestionar skills para Taller y chat |
| `cloud.tsx` | Claves de API | Settings | NVIDIA, OpenRouter, Gemini, Hugging Face, etc. |
| `nubes.tsx` | Almacenamiento en nube | Settings | rclone: Google Drive, OneDrive, Dropbox; sincronía |
| `vpn.tsx` | VPN | Settings | WireGuard; perfiles; activar/desactivar |
| `privacidad.tsx` | Privacidad | Settings | Auditoría de la app; análisis de APKs externos |
| `auditoria.tsx` | Auditoría de seguridad | Settings | TruffleHog, Trivy, Floorplan, OSV-Scanner, Lynis, Nmap+Vulscan |
| `diagnostico.tsx` | Diagnóstico | Settings | Estado del motor; trazas de crash; informe completo |
| `benchmark.tsx` | Benchmark | Settings | tok/s, RAM, tiempo de carga; comparativa de modelos |
| `uso.tsx` | Uso | Menú→Sistema | Estadísticas de Claude Code + modelos locales |
| `modos.tsx` | Modos y habilidades | Settings | Editor de prompts por modo; gestión de skills |
| `agentes-cli.tsx` | Agentes CLI | Settings→Taller | Versiones y actualización de Codex, OpenCode, Antigravity |
| `opencode-proveedores.tsx` | Proveedores OpenCode | Settings→Taller | OAuth y claves API de proveedores para OpenCode |
| `mis-repos.tsx` | Mis repos | Settings | Lista y clonado de repos GitHub en Debian |
| `mi-pc.tsx` | Mi PC | Menú→Sistema | Conexión vía SSH al motor llama-server del PC |
| `conectores.tsx` | Conectores | Settings | Mapa de integraciones: calendario, nube, banco, GitHub, MCP |
| `mcp-servidores.tsx` | Servidores MCP | /taller, Settings | Gestión de `.mcp.json` por proyecto |
| `defaults.tsx` | Apps predeterminadas | Settings | Notas y archivos: app del teléfono o PyroHorns |
| `mi-perfil.tsx`, `perfil-identidad.tsx`, `perfil-asistente.tsx`, `perfil-preferencias.tsx`, `perfil-privacidad.tsx` | Mi perfil | Pestaña «Perfil» | Centro de cinco apartados (2026-12-20); `perfil-asistente` = lo que el asistente sabe de mí |
| `inicio-sesion.tsx` | Inicio de sesión | Settings | Claude, Codex, Antigravity, banca; OAuth y tokens |
| `search.tsx` | Búsqueda web | /chat | Motor de búsqueda y probador de fuentes |
| `modelos-hf.tsx` | Explorador Hugging Face | /models | Buscar y descargar modelos GGUF desde HF |
| `proyecto-archivos.tsx` | Archivos del proyecto | /taller | Explorador de archivos dentro del proyecto activo |
| `biblioteca-nueva.tsx` | Nueva biblioteca | Settings | Crear biblioteca de documentos con embedding + OCR |
| `documentos.tsx` | Documentos / RAG | Settings | Biblioteca de documentos para búsqueda semántica |
| `files.tsx` | Archivos | Menú→Mi día | Explorador de archivos del teléfono; envío al chat |
| `terminal/[kind].tsx` | Terminal | Menú→Crear | Terminal de Debian (también Alpine/otros via parámetro) |

---

## 4. TabBar (navegación principal)

La barra de pestañas (`src/components/bottom-bar.tsx`) tiene 5 accesos:

| Pestaña | Icono | Ruta | Descripción |
|---|---|---|---|
| Chat | `chat` | `/chat` | Conversación principal con el asistente IA |
| Proyectos | `folder` | `/projects` | Lista de proyectos de código (abre Taller) |
| Modelos | `chip` | `/models` | Catálogo y descarga de modelos GGUF |
| Herramientas | `grid` | (menú) | Abre el menú lateral con todos los apartados |
| Ajustes | `settings` | `/settings` | Configuración general de la app |

En tablet apaisada se muestra `SidebarNav` (mismo strip fijo a la izquierda).

---

## 5. Menú lateral

El menú sube como un `Sheet` desde el botón Herramientas o desde el chat. Se organiza en **5 grupos**:

### Crear
| Ítem | Ruta |
|---|---|
| Taller | `/taller` |
| Proyectos | `/projects` |
| Terminal | `/terminal/debian` |
| Modelo 3D | `/modelo3d` |
| Artefactos | `/artefactos` |
| Habilidades | `/habilidades` |

### Aprender
| Ítem | Ruta |
|---|---|
| Cuadernos | `/cuadernos` |
| Idiomas | `/idiomas` |
| Ciberseguridad | `/ciberseguridad` |
| Supervivencia | `/supervivencia` |
| Materia Drive | `/materia-drive` |

### Mi día
| Ítem | Ruta |
|---|---|
| Notas | `/agenda` |
| Agenda | `/calendario` |
| Finanzas | `/finanzas` |
| Salud | `/salud` |
| Archivos | (abre gestor de archivos del sistema) |

### Medios
| Ítem | Ruta |
|---|---|
| Escáner | `/escaner` |
| Firmas y huellas | `/sellos` |
| Transcribir | `/transcribir` |
| Transmitir | `/transmitir` |
| Torrents | `/torrents` |

### Sistema
| Ítem | Ruta |
|---|---|
| Modelos | `/models` |
| Uso | `/uso` |
| Mi PC | `/mi-pc` |
| Nubes | `/nubes` |
| Conectores | `/conectores` |
| Ajustes | `/settings` |

> En el escritorio (desktop = true) solo se muestran las pantallas del conjunto `ON_DESKTOP`:
> Mi PC, Habilidades, Artefactos, Idiomas, Ciberseguridad, Notas, Finanzas, Supervivencia, Uso, Ajustes.

---

## 6. Funcionalidades por dominio

### Asistente IA
- Conversación libre con modelo GGUF local (chat.tsx), cloud API o motor del PC
- 10 modos de agente: General, Planificación, Construcción, Programación, Depuración, Investigación, Diversión, Automatización, Red Cyber, Blue Cyber
- Adjuntar imágenes y archivos (cámara, galería, gestor de archivos del sistema)
- Voz de entrada (dictado) y lectura en voz alta de respuestas
- Sugerencias iniciales compactas en la pantalla de inicio del chat
- Búsqueda web configurable (múltiples motores; probador de fuentes)
- Generación y visualización de artefactos HTML
- Lectura de páginas web desde la respuesta anterior
- Enrutamiento automático de modelos de Claude (`lib/claude-router.ts`)
- Nube API: agente cloud con proveedor/modelo seleccionables (NVIDIA, OpenRouter, Gemini, etc.)
- Nube API con acceso al repositorio: herramientas para listar, buscar, leer y ejecutar archivos del repo
- Contador de consumo de tokens (anillo Ring en la cabecera)
- Copiar/compartir respuestas; bifurcar conversaciones
- Lectura de páginas externas con «léeme la página»

### Proyectos y código (Taller)
- Crear, clonar e importar proyectos de código (GitHub)
- Chat con agentes CLI: Claude Code, Codex, OpenCode, Antigravity
- Adjuntar imágenes y archivos al chat del Taller
- Explorador de archivos del proyecto
- Configuración de servidores MCP por proyecto (`.mcp.json`)
- Habilidades instalables (skills) para el Taller y el chat
- Versiones y actualizaciones de CLIs (Codex, OpenCode, Antigravity)
- Proveedores de OpenCode (OAuth y claves API)
- Gestión de repos GitHub: listar, clonar uno o todos en Debian

### Modelos y motor
- Catálogo de modelos GGUF con chips de especificación (RAM, contexto, cuantización)
- Búsqueda de modelos en el catálogo
- Descarga de modelos desde Hugging Face (con llave HF opcional)
- Explorador de Hugging Face: buscar por categoría, estimar tamaño, descargar GGUF + mmproj
- Sugerencias separadas por tipo: «Para conversar» y «Para ver imágenes»
- Diagnóstico del motor (estado, trazas de crash, informe descargable)
- Benchmark de rendimiento (tok/s, RAM, tiempo de carga)
- Estadísticas de uso (Claude Code + modelos locales)
- Conexión a motor remoto del PC (llama-server vía SSH; modelos de visión con mmproj)

### Aprendizaje
- Cuadernos de estudio (NotebookLM-like): importar materiales, chat de estudio, índice
- Idiomas: EN, ZH, RU, DE, FR explicados desde español de Chile; repetición espaciada (SRS)
- Ciberseguridad: currículo Iplacex (CCNA-like), módulos y ejercicios prácticos
- Supervivencia: kits, guías, teléfonos de emergencia, manual offline EN/ES
- Material educativo de repositorios abiertos (descarga y convierte en cuaderno)
- Materia desde Drive: carpeta de nube (solo lectura) como cuaderno de asignatura
- Informe semanal de aprendizaje con sugerencias personalizadas
- Biblioteca de documentos con embedding semántico + OCR (para RAG local)

### Productividad personal
- Notas cifradas estilo Google Keep: color, checklist, kanban, recordatorios, búsqueda, PIN/huella
- Editor de nota individual: Markdown, checklist, backlinks, historial de deshacer
- Ajustes de notas: PIN/huella, sincronía con nube, importar Google Takeout
- Agenda: calendarios del teléfono + ICS externos; recordatorios, repeticiones
- Feeds ICS: importar y gestionar eventos externos
- Finanzas personales: ingresos/gastos, transferencias, cuentas, préstamos, activos, resumen patrimonial
- Salud: pasos, sueño y pulso desde Gadgetbridge (todo cifrado y local)
- Explorador de archivos del teléfono con envío al chat
- Perfil del asistente: datos locales que el asistente conoce del usuario
- Apps predeterminadas: elegir entre la app del sistema o PyroHorns para notas y archivos
- Tareas automatizadas (planificador): programar acciones del asistente con hora y días de la semana

### Multimedia
- Escáner de documentos: OCR, aplicar sellos, exportar PDF
- Firmas y huellas dactilares: captura y gestión
- Transcripción offline (Whisper GGUF): audio a texto
- Transmisión a TV: DirectPlay, Chromecast, DLNA, servidor web (4 modos)
- Descarga de torrents y magnets via aria2 en Debian
- Generación de modelos 3D con OpenSCAD asistida por visión IA

### Privacidad y seguridad
- VPN WireGuard: perfiles, activar/desactivar
- Auditoría de privacidad de la propia app + análisis de APKs de terceros
- Auditoría de seguridad del proyecto (6 herramientas en Debian): TruffleHog (secretos), Trivy (CVE), Floorplan (arquitectura), OSV-Scanner (dependencias), Lynis (hardening), Nmap+Vulscan (red)
- Huella dactilar para entrar a la app (opcional; configurable en Ajustes → Privacidad)
- Notas cifradas con SQLCipher; PIN o huella
- Todo el procesamiento local (ningún dato del usuario sale del teléfono salvo lo que el usuario elije)

### Sistema y red
- Terminal Debian (Proot) desde la app: acceso a shell completo
- Conexión a motor remoto del PC (llama-server en localhost por SSH)
- Almacenamiento en nube (rclone): Google Drive, OneDrive, Dropbox; sincronía automática
- Conectores: mapa de integraciones propias (calendario, nube, banco, GitHub) y MCP servers
- Gestión de sesiones: Claude AI, Codex, Antigravity, banca (OAuth y tokens)
- Node 24 automático: se instala al preparar Debian si no está presente

### Configuración
- Motor: modelo, temperatura, contexto, límite de respuesta, búsqueda web
- Aspecto: 8 temas (Plasma, Aurora, Mar profundo, Nebulosa, Oro negro, Cerezo, Grafito, Firma Plasma)
- Respuestas: idioma, formato, verbosidad, voz
- Privacidad y datos: huella para entrar, límite de inactividad, borrado de datos
- Agente en la nube: proveedor, modelo, claves API
- Taller: modelo del agente, permisos, CLIs instalados
- Acerca de: versión, licencias, diagnóstico

---

## 7. Herramientas e integraciones externas

| Herramienta | Tipo | Propósito |
|---|---|---|
| llama.cpp (via @pyrohorns/llama) | Nativa (C++ en Android) | Motor de inferencia GGUF local |
| Whisper GGUF | Nativa / modelo local | Transcripción de audio offline |
| OpenSCAD | Debian | Generación de modelos 3D desde código |
| aria2 | Debian | Descarga de torrents y magnets |
| TruffleHog | Debian | Detección de secretos en el código |
| Trivy | Debian | Análisis de CVE en dependencias y contenedores |
| Floorplan | Debian | Análisis de arquitectura de código |
| OSV-Scanner | Debian | Vulnerabilidades en dependencias open source |
| Lynis | Debian | Hardening de sistema Linux |
| Nmap + Vulscan | Debian | Escaneo de red y detección de vulnerabilidades |
| Claude Code (agentd) | Debian / CLI | Agente de programación de Anthropic |
| Codex CLI | Debian / CLI | Agente de programación de OpenAI |
| OpenCode | Debian / CLI | Agente de programación open source |
| Antigravity | Debian / CLI | Agente de programación alternativo |
| rclone | Debian | Sincronía con Google Drive, OneDrive, Dropbox |
| WireGuard | Nativa | VPN |
| Gadgetbridge | App Android externa | Export de datos de salud del reloj (Huawei) |
| GitHub API (gh CLI) | Red / OAuth | Clonado, gestión de repos, CI/CD |
| Hugging Face Hub | API externa | Búsqueda y descarga de modelos GGUF |
| NVIDIA API | API cloud | Inferencia cloud (NIM) |
| OpenRouter | API cloud | Acceso multi-modelo cloud |
| Google Gemini API | API cloud | Inferencia cloud de Google |
| Anthropic Claude API | API cloud | Inferencia cloud de Anthropic |
| llama-server del PC | Red local (SSH) | Motor de inferencia en el PC del usuario |
| expo-sqlite + SQLCipher | Local | Base de datos cifrada (notas, chat, finanzas, etc.) |
| expo-camera | Nativa | Cámara para escáner y adjuntos |
| expo-document-picker + AsyncFunction nativa | Nativa | Selector de archivos con Intent.ACTION_GET_CONTENT |
| Node.js 24 | Debian | Entorno de ejecución para CLIs del Taller |

---

## 8. Almacenamiento y datos

| Dato | Dónde se guarda | Notas |
|---|---|---|
| Conversaciones, notas, finanzas, agenda | expo-sqlite + SQLCipher (en almacenamiento privado de la app) | Cifrado; no sale del teléfono |
| Modelos GGUF | `/sdcard/IA/Proyectos/APK IA/` (fuera del repo) | Grandes; no versionados |
| APKs compilados | `APK IA/apk/` (fuera del repo) | Firmados con clave de prelanzamiento |
| Adjuntos del Taller | `.pyrohorns/adjuntos/` dentro del proyecto | Via API de almacenamiento nativa |
| Archivos escaneados, firmas | `Paths.document/sellos/`, `Paths.document/escaner/` | Almacenamiento privado de la app |
| Claves API cloud | Zustand + SecureStore (Ajustes → Agente en la nube) | Nunca en el repo |
| Clave de prelanzamiento | `APK IA/firma-prelanzamiento/` (fuera del repo) | También en secretos de GitHub |
| Informe de diagnóstico | `APK IA/diagnosticos/` (fuera del repo) | Puede contener textos del usuario si se activa «Incluir textos» |
| Datos de salud (Gadgetbridge) | Leídos del export del usuario; no se guardan en la app | Solo lectura; nada sale del teléfono |
| Datasets y materiales grandes | `APK IA/datasets/` (fuera del repo) | Con huella SHA-256 y atribución en THIRD_PARTY_NOTICES.md |
| Repositorios clonados | `/workspace/repos/` dentro del Debian PRoot | Dentro del entorno Linux de la app |
| Configuración de la app | Zustand con persistencia (AsyncStorage / expo-sqlite) | Local; no sincroniza salvo que el usuario lo habilite |

---

## 9. Pendiente de probar en el móvil

Las siguientes funcionalidades están implementadas y compilan correctamente, pero no han sido verificadas en el dispositivo físico:

- **Plasma DS 3.0** (Plasma DS 2.1 + refinamientos visuales): rediseño completo de Modelos, Proyectos, Chat, Taller + tema Firma Plasma
- **Plasma DS 2.0** (Fases 1–4): TabBar de 5 accesos, SidebarNav en tablet, `<Screen tabs>`, pantallas con Glass unificado, EmptyState normalizado
- **Nube (API) con acceso al repo**: herramientas para listar, buscar, leer, editar, escribir y ejecutar archivos
- **Selector de archivos nativo** (`Intent.ACTION_GET_CONTENT` + chooser): muestra gestores de terceros
- **Popup de adjuntos unificado**: chat general y Taller usan el mismo popup flotante (Archivo/Cámara/Galería + extras)
- **Mi PC lee imágenes**: `sendImage` como `image_url` (data URI); el escritorio empareja el mmproj del modelo de visión
- **Nube (API) como chip previo al Taller**: visible antes de entrar al chat del Taller
- **Huella dactilar para entrar a la app**: solo al abrir desde cero por defecto; configurable en Privacidad
- **Node automático en Debian**: se instala Node 24.24.0 al preparar Debian o al abrir la terminal si falta
- **Lectura en voz alta** de respuestas del chat general y del Taller
- **Consumo del agente** al pie del chat del Taller (tokens gastados, copiar respuesta completa)
- **Desplazamiento automático con teclado** real (posición real de pantalla en Chat, Taller, Cuadernos, Terminal, Finanzas)
- **Adjuntos del Taller guardados** en `.pyrohorns/adjuntos` via API de almacenamiento nativa
- **OpenCode en el teléfono**: arranque extendido a 120 s, `status` sin cerrojo, reintento si no hay modelos
- **Habilidades instalables** desde la app con resultado visible
- **Diagnóstico de motor y agentes**: correcciones de búsqueda compartida, error de carga, intento de OpenCode sin instalar
- **Dory** (parche propio del motor): implementado, sin probar
- **Terminal en Debian sin Alpine**: Alpine fue eliminado; solo Debian
- **Material desde Drive**: sincronía automática de carpeta de nube como cuaderno
- **Contadores de costo de API**: visible en el Taller
- **«Archivo» del chat general**: actualmente acepta cualquier adjunto (igual que el Taller); pendiente validar si debe restringirse a imágenes

---

## 10. Notas del auditor

### Deuda técnica visible
- **`heroui-native`**: se usa en algunas pantallas (`settings.tsx`, `search.tsx`, `tareas.tsx`, etc.) y en otras se usan componentes propios (Glass, Chip, Pill). La migración a componentes propios de Plasma DS es parcial; hay inconsistencias en algunas pantallas secundarias.
- **`modelos-hf.tsx`**: usa `TextField` y `Tabs` de `@/components/finanzas/ui`, no del sistema de diseño principal. Dependencia cruzada entre dominios.
- **`mcp-servidores.tsx`**: usa `TextField` de `@/components/finanzas/ui`. Misma dependencia cruzada.
- **Alertas**: mezcla de `Alert` de `@/components/dialog` (propio) y `Alert` de React Native en algunas pantallas antiguas.

### Funcionalidades incompletas o con advertencia
- **Codex OAuth (error 400)**: bug conocido en la CLI de OpenAI (falta `response_type`). Aviso mostrado en Ajustes → Taller; sin solución propia hasta que OpenAI publique versión corregida.
- **Packet Tracer**: activo para uso personal; pendiente decisión antes de publicar en F-Droid (licencia de Cisco).
- **F-Droid**: la biblioteca de voz está precompilada; F-Droid exige compilar desde el código fuente. Bloqueante para publicación.
- **Traducción de Supervivencia**: 30/34 módulos traducidos al español en el momento de esta auditoría; los 4 restantes quedan en inglés.
- **OpenCode en el teléfono**: causa del error 400 sin confirmar; solo se dispone del mensaje `error=Error` del informe.
- **44 con voz sintética**: sigue fallando (modo 44 = Automatización o Diversión; causa sin identificar).
- **Qwen3 / LFM3**: mezcla ocasional de idiomas (portugués, chino o razonamiento visible en la respuesta). Registrado en §Abierto de ESTADO.md.

### Observaciones de navegación
- **`/terminal/[kind]`**: parámetro `kind` acepta cualquier valor; en la práctica solo se usa `'debian'`. El código anterior usaba `'alpine'` que fue eliminado.
- **`/events.tsx`**: pantalla de feeds ICS/calendario; accesible solo desde `/calendario`. No figura en el menú lateral directamente.
- **`/files.tsx`**: el menú lateral abre el gestor de archivos del sistema con `openFiles()` en lugar de navegar a esta ruta. `/files` es accesible pero no tiene entrada directa en el menú principal.
- **`/biblioteca-nueva.tsx` y `/documentos.tsx`**: accesibles desde Ajustes o desde la navegación interna de Cuadernos; no figuran en el menú lateral.
- **`/aprendizaje.tsx`**: accesible desde Settings (informe semanal); no figura en el menú lateral.
- **`/defaults.tsx`, `/inicio-sesion.tsx`**: accesibles solo desde Ajustes (secciones colapsables). `/perfil-asistente.tsx` ya se alcanza desde Mi perfil.

### Seguridad y privacidad
- Todas las medidas de seguridad implementadas son las elegidas en `PLAN.md` §4 (S1–S19); no se detectaron restricciones no aprobadas.
- Las claves API y la clave de prelanzamiento están fuera del repositorio.
- Los informes de diagnóstico pueden contener textos del usuario si se activa «Incluir textos»; no se suben a GitHub.
- Los datos de salud son de solo lectura desde el export de Gadgetbridge; no se transmiten.
