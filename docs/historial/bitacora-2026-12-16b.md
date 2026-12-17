# Bitácora 2026-12-16 (b): auditoría de Ajustes, menú y Cuadernos Premium

- **2026-12-16, brechas de Ajustes vs and-code (auditoría pedida por el usuario sobre capturas de and-code; compila, 147/147
  pruebas OK, sin probar en el móvil):**
  - **Taller, bienvenida:** chat nuevo del Taller muestra avatar del agente, «¿En qué trabajamos?» y 4 ideas para tocar y mandar
    directo, en vez de una línea gris (`Welcome` en `taller-chat.tsx`).
  - **Proveedores de OpenCode:** pantalla nueva `/opencode-proveedores` (fila «🔑 Proveedores de OpenCode» en el panel del Taller,
    solo con OpenCode activo) conecta clave o inicia OAuth con cada proveedor; el backend (`listIntegrations`/`connectProviderKey`/
    `startProviderOAuth`/`completeProviderOAuth` en `opencode-local.ts`) ya existía sin ninguna pantalla que lo usara.
  - **Versión de los agentes del Taller:** pantalla nueva `/agentes-cli` (Ajustes → «Agentes del Taller») compara la versión fijada
    de Codex/OpenCode/Antigravity con la última de GitHub y muestra el changelog (`lib/agent-cli-updates.ts`); no instala sola una
    versión nueva (se mantiene el pin de huella S12-C, requiere revisión humana antes de subirlo). De paso, bug real corregido en
    `agent-clis.ts`: `installCli()` nunca reinstalaba si el binario ya existía, aunque la app subiera la versión fijada en un commit
    futuro; ahora guarda la versión instalada y reinstala si no coincide (`reinstallCli()` es el «revertir» real y seguro).
  - **Servidores MCP por proyecto:** pantalla nueva `/mcp-servidores` (fila «🧩 Servidores MCP» en el panel del Taller) lee y escribe
    el `.mcp.json` del proyecto sin tener que editarlo a mano en la terminal (`lib/mcp-config.ts`, `lib/mcp-servers.ts`); por ahora
    solo el formato de Claude Code (Codex usa TOML, OpenCode el suyo; quedan fuera de esta vuelta).
  - **Sesiones:** Ajustes → «Sesiones» — archivar chats inactivos solos (a los N días) y limitar cuántos quedan activos a la vez,
    archivando los más antiguos (`lib/chat-archive.ts`, se corre una vez al abrir el chat).
  - **Tamaño de letra:** Ajustes → Apariencia, interfaz y código por separado, con chips (Pequeña/Normal/Grande/Muy grande); aplica
    en el propio componente `T` según el peso «mono» sea código o no.
  - Descartado tras comparar con and-code (no aplica a la arquitectura de PyroHorns o choca con decisiones ya tomadas): voz en la
    nube (voz 100 % local a propósito), palabra de activación/wake word (escucha continua, pendiente de decidir si se quiere),
    navegador controlado por el agente (el WebView actual es solo vista previa).
- **2026-12-16, menú reorganizado (P142) y Cuadernos Premium (pedido explícito: superar a NotebookLM; compila, 143/143 pruebas OK, sin
  probar en el móvil):**
  - **Menú en 5 grupos parejos** (`src/components/menu.tsx`): nuevo grupo «Medios» (Escáner, Firmas y huellas, Transcribir, Transmitir,
    Torrents); Conectores y Nubes pasan a Sistema; Auditoría pasa a Ajustes → Privacidad y datos. El rail fijo de tablet (`Screen.tsx`)
    ya mostraba el menú completo; con grupos parejos se hojea sin desplazar tanto.
  - **Cuadernos — artefactos visuales nuevos**: `diagrama` (flujo, comparación, pirámide, ciclo, SVG real, nunca ASCII — nuevo tipo en
    `estudio.ts`), línea de tiempo visual (`cuaderno/timeline.tsx`, antes texto plano), mapa conceptual en red con zoom/pan
    (`cuaderno/mindmap-graph.tsx`, alternable con el árbol de siempre), tarjetas con volteo 3D (`cuaderno/flashcard-3d.tsx`, conectado en
    `deck-review.tsx`; la repetición espaciada SM-2 ya existía en `lib/srs.ts` y no se tocó).
  - **Exportación premium**: PDF editorial con portada y fuentes numeradas, PDF de diagramas/mapas/líneas de tiempo (captura con
    `react-native-view-shot` + `expo-print`), mazo de tarjetas imprimible 2×3 con líneas de corte (`lib/cuaderno-pdf.ts`). Audio con
    capítulos reales (ID3/FFMETADATA1) vía espeak-ng + ffmpeg en el Debian de la app (`lib/cuaderno-audio*.ts`; la síntesis propia no
    guarda a archivo). Presentación (`cuaderno/slides.tsx`) rediseñada con fondo degradado y animaciones de entrada; exportación a
    `.mp4` con ffmpeg (`lib/cuaderno-video*.ts`, sin sincronía palabra a palabra, puede tardar varios minutos en gama media).
  - Nuevas dependencias: `expo-print`, `react-native-view-shot`.
