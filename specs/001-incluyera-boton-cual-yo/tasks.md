# Tareas: Botón para salto de agente, lista de modelos compacta, OpenRouter como agente, orden por capacidad y ventanas de preguntas

Generado a partir de `specs/001-incluyera-boton-cual-yo/spec.md` y `specs/001-incluyera-boton-cual-yo/plan.md`.

## Tareas

- [x] **T1 (R1–R5):** Añadir función pura de disponibilidad y selección de salto manual de agente (`src/lib/manual-relief.ts`) reutilizando `src/lib/smo/agent-relief.ts` (máximo 3 saltos, sin perder información) y sus pruebas (`tests/manual-relief.test.ts`).
- [x] **T2 (R6–R7):** Crear componente compacto de rueda con desplazamiento vertical (`src/components/model-wheel.tsx`).
- [x] **T3 (R8):** Añadir OpenRouter como agente en la guía `src/lib/elegir-agente.ts` y mapearlo a `agent: 'cloud', cloudProvider: 'openrouter'` en `src/app/elegir-agente.tsx`.
- [x] **T4 (R9):** Crear selector automático que ordena primero por capacidad (programación, razonamiento y herramientas) y después por disponibilidad (`src/lib/auto-model-selector.ts`) y sus pruebas (`tests/auto-model-selector.test.ts`).
- [x] **T5 (R10):** Crear ventana modal con opciones seleccionables para preguntas, ideas o aprobaciones (`AgentQuestionModal` en `src/components/question-modal.tsx`).
- [x] **T6 (R11):** Crear ventana modal del selector automático con modos y casillas de proveedores (`AutoSelectorConfigModal` en `src/components/question-modal.tsx`).
- [x] **T7:** Integrar el botón flotante de relevo manual en `src/app/taller-chat.tsx` y `src/app/chat.tsx`, y conectar `ModelWheel` en `src/components/agent-picker.tsx`.
