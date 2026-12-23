# Fase 2 — Refinamiento visual (2026-12-23)

## Correcciones aplicadas

1. **`#ff6b6b` → `COLOR_ERROR`** en `descargar-imagenes.tsx:188` (aviso HTTP) y `escaner.tsx:579` (esquinas cruzadas). Import añadido en ambos.
2. **Texto de ruta** en `perfil-preferencias.tsx:75`: "Ajustes → Voz y asistente" → "Perfil → Ajustes → Voz".

## No tocado (justificado)

- `dialog.tsx:64` (`#1B1B22`/`#FBF8FA`): fondo del diálogo fuera de tokens. Es el único componente compartido así, pero cambiarlo podría romper la apariencia del diálogo en los 8 temas sin poder probarlo visualmente. Queda para verificación en el móvil.
- `image-viewer.tsx:82` (`#555`/`#2A2A2A`): botones del visor a pantalla completa sobre fondo negro. Los tokens del tema no cubren este caso (overlay sobre imagen).
- Colores decorativos/marca en `glass.tsx`, `icons.tsx`, `intro.tsx`, `model-tile.tsx`: justificados por identidad visual.
- `escaner.tsx` cyan (`#00D1FF`): color funcional de propósito específico (overlay de esquinas), no es un error.
