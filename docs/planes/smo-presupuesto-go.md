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

## Falta implementar
- Etiqueta de “peso de bolsa” por modelo y modo normal/ahorro/ahorro fuerte en la lógica.
- Consultar peor ventana antes de elegir (no solo cuando ya está limitada).
- Aviso en selector/Reparto/Uso (“semanal 60 % → ahorro”).
- Confirmar mapeo de nombres del texto a ids reales de OpenCode.
