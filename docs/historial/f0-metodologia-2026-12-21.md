# F0 parcial de la metodología (2026-12-21, Alpine de desarrollo, graphify 0.9.130)
Repo desechable en `/workspace/f0test` (git init + un commit). Resultados:
- `graphify claude install`: escribe `CLAUDE.md` y `.claude/settings.json` (hooks PreToolUse y SessionStart). **Funciona.**
- `graphify hook install`: instala `post-commit`, `post-checkout`, `post-merge`, `post-rewrite` y registra un **driver de fusión** que crea `.gitattributes`. **Funciona.** El estado de la app (`grep graphify .git/hooks/post-commit`) es correcto.
- `graphify update .`: construye `graphify-out/` sin modelo. **Funciona.** Un commit con el hook lanza la reconstrucción en segundo plano (`[graphify hook] launching background rebuild`).
- `graphify hook uninstall` y `graphify claude uninstall`: **existen y funcionan** (quitan los hooks, el driver y borran `.gitattributes` si no tenía otras entradas). Ya no hay dudas de que «uninstall» exista.
- **Hallazgo:** el hook deja un `.gitattributes` sin que el guion de la app lo supiera: aparecía como archivo nuevo en el repo del usuario. Corregido: `.gitattributes` va a `.git/info/exclude` junto con `graphify-out/` y `.ua/`.
- **No probado** (solo se puede en el teléfono): lo mismo en el Debian aarch64 del móvil (pipx, versión 0.9.131), Understand Anything y su panel, RAM, y el comportamiento de cada agente con el bloque de `AGENTS.md`.
