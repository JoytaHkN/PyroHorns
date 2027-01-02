# Plan SMO: presupuesto OpenCode Go (decidido 2027-01-01)

Base: texto del usuario sobre OpenCode Go (ventanas 5 h / semanal / mensual; multiplicador por modelo).

## Decisiones
- Opción B: **presupuesto automático por ventanas + planificador/ejecutor**.
- Ahorro: desde **50 %** de la ventana más apretada → ahorro; desde **80 %** → ahorro fuerte; **100 % / limitada** → solo gratis.
- En ahorro fuerte: el **automático** usa flash/gratis; un modelo **pesado** se permite solo si el usuario lo elige a mano para una tarea puntual.

## Reglas
1. **Clase por bolsa** (confirmar ids reales del catálogo): pesado (se gasta rápido), amplio, muy amplio/flash, gratis.
2. **Planificador/ejecutor**: planear/arquitectura/depuración difícil = capaz (pesado o amplio según presupuesto); ejecutar/refactor/pruebas/investigar/rápido = amplio/muy amplio (flash). “Caro para pensar una vez, barato para trabajar muchas veces”.
3. **Ventana más apretada manda** (leer uso Go ya existente): <50 % normal; 50–79 % sin pesados automáticos; 80–99 % solo muy amplio/flash automático; 100 % solo gratis hasta reinicio.
4. **Contexto**: sesiones/tareas acotadas para no reenviar historial grande.
5. **Bloqueado**: seguir en gratis y mostrar qué ventana bloqueó y cuándo reinicia.

## Dónde encaja (código existente)
- `src/lib/smo/reparto.ts` (tabla curada/actividad), `src/lib/reparto-run.ts` (elige modelo, ya cae a gratis si agotado/sin saldo), `src/lib/opencode-uso.ts` (ventanas/planAgotadoAhora), pantalla Reparto/ Uso.

## Verificación (2027-01-01, P100)
**Hecho en la APK** (`opencode-uso.ts`, `smo/reparto.ts`, `reparto-run.ts`, `reparto-modelos.tsx`, `uso-opencode-go.tsx`; prueba `tests/presupuesto-go.test.ts`):
- Modos por la ventana más apretada (50 / 80 / 100 %) y aviso con ventana, porcentaje y reinicio, en Reparto y en Uso.
- Peso de bolsa por modelo (`bolsaDeModelo`: pesado, amplio, flash, gratis) y filtro por modo en el reparto automático; lo elegido a mano se respeta.
- **Corregido hoy:** en ahorro o ahorro fuerte, si no quedaba ningún modelo permitido, el reparto caía en uno pesado (ahora cae al gratis); «gemini» se tomaba por flash (ahora se busca la palabra entera); el uso solo se leía al abrir «Uso» (ahora se lee solo si lo último tiene más de 5 min, al elegir modelo y al abrir un proyecto del Taller).
- Sigue usando lo último leído en memoria: el primer mensaje tras abrir la app puede decidir con «normal» si la lectura aún no llegó.

**Sin hacer:**
- ~~Aviso en el selector de agente~~ **hecho (P104)**: bajo «OpenCode · Local», solo cuando el modo no es «normal».
- **Ids reales contrastados (P104)** con el catálogo público `opencode.ai/zen/go/v1/models` (40 entradas): los 5 ids pesados existen. **Pero los precios no coinciden con la lista:** `gpt-6-luna` cuesta US$ 0,1/0,5 por millón (de lo más barato) y `kimi-k3.1-pro` (2/10), `qwen3.8-max` (2/6), `glm-5.3` y `glm-5.4` (1,4/4,4) son caros y hoy cuentan como «amplios». Queda **a decisión del usuario** si «pesado» sigue la lista original (pueden pesar más en la bolsa por sus multiplicadores) o el precio de salida (≥ US$ 4 por millón).
- **PC (Windows/Linux): no aplica todavía.** OpenCode y su lectura de uso corren en el Debian del teléfono (`linuxRun`); en el escritorio es un vacío. Hace falta decidir cómo llega OpenCode Go al PC (ver opciones en la respuesta de P100).
- ~~Límite de contexto por tarea~~ **hecho (P105)** para el Taller con agentes de nube y local del PC: `tallerMaxTokens` (32 000 por defecto; 0 = sin tope; sin pantalla aún) recorta el historial con `trimWireHistory`. OpenCode guarda su sesión en su servidor: ahí no se recorta (la compacta él).
- **«Pesado» por precio (P105):** salida desde US$ 4 por millón (`SALIDA_PESADA`), no por lista.
