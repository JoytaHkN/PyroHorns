# Plan: Botón para generar el salto de agente, lista de modelos compacta, OpenRouter como agente, orden por capacidad y ventanas de preguntas

## Enfoque técnico y por qué

El pedido pide varias mejoras sobre el comportamiento existente: un botón flotante para generar el salto de agente de forma automática (sin pérdida de información), una lista de modelos más compacta (rueda en vez de la lista completa), OpenRouter como agente al igual que OpenCode, un selector automático que prioriza la capacidad del modelo y luego la disponibilidad, y que las peticiones tipo pregunta se presenten en ventanas con opciones seleccionables, como los planteamientos de ChatGPT o Claude.

El enfoque es reutilizar lo que ya existe: el relevo/salto de agentes (selección del siguiente agente listo, máximo 3 por pedido, traspaso del pedido pendiente y lo hecho, nuevo agente con sus propios permisos y modelo), el selector automático de modelos/agente y los componentes de lista/desplegable de la app. Solo se añaden las piezas que falten; no se cambia el comportamiento existente salvo lo pedido.

## Tecnologías

Las que ya usa el proyecto: TypeScript con React Native (Expo), los componentes existentes de la app (list, agent-picker, selectores) y las funciones de relevio/agente existentes (src/store/agent.ts, src/lib/smo/agent-relief.ts, src/lib/elegir-agente.ts, etc.). Salvo una razón fuerte: ninguna (no se necesita una tecnología nueva).

## Archivos que se crean o cambian

- Se crea `specs/001-incluyera-boton-cual-yo/plan.md` (este).
- A futuro, los archivos que tocarán: los componentes de UI del selector de agentes/modelos y de las ventanas de preguntas (p. ej. `src/components/agent-picker.tsx`, `src/components/list.tsx` y sus alrededores), la lógica del selector automático (orden por capacidad y disponibilidad) y el registro de agentes (alta de OpenRouter como agente).

## Datos y estados

El estado relevante son los ya existentes: agentes, modelos, cupos, permisos y la lista de modelos. No se introducen datos nuevos en esta fase; las resoluciones de las dudas quedaron en la sección «Aclaraciones» del spec.

## Cómo se va a probar

Con las pruebas de las funciones existentes que el spec ya menciona: las de las funciones de relevio (selección del siguiente agente, traspaso sin pérdida de información), las de la visualización de la lista de modelos (de rueda y cambio de opciones), las de los agentes (OpenRouter como agente) y las de las ventanas de preguntas (p. ej. pruebas de los componentes de UI).

## Riesgos

- La forma de rueda y de ventana debe encajar con los componentes existentes sin romper la lista actual.
- El criterio de capacidad del selector automático debe poder medirse (capacidad para programación, razonamiento y uso de herramientas).
- Las ventanas de preguntas deben no mezclarse con la cola de espera ni generar conflictos de interés.

Cumple la constitución: el usuario decide (las dudas quedaron en Aclaraciones) y no se adivinan datos del usuario; no se escribe código todavía.
