# Vidrio traslúcido real (P132)

## Resumen para recordar
- **Qué pediste:** que la app tenga un vidrio traslúcido de verdad (como en el video de los seis pedidos) y que se note.
- **Por qué no se nota hoy:** `expo-blur` está instalado pero **ninguna pantalla lo usa**; `Glass` solo pone degradados y un fondo semiopaco (55–68 %) sobre una Aurora de luces suaves. Sin nada detrás que desenfocar y sin desenfoque, es «gris con brillo», no vidrio.
- **Qué falta (3 cosas):** (1) desenfoque real en superficies que flotan, (2) algo con contenido detrás (fondo con luz y escenas, no solo manchas), (3) fondo de la tarjeta mucho más transparente (18–30 %) con borde luminoso.
- **Los 6 pedidos del video vs. la app:** jerarquía (parcial), cuadrícula de 8 (parcial), escala tipográfica (sin ordenar: 9 tamaños sueltos), imagen completa (no hay), **vidrio en capas (no hay blur)**, luz ambiental (Aurora estática, sin modo noche).
- **Se propone:** etapas V1–V5, una a la vez, cada una verificada; no se toca código hasta que elijas.

## Diagnóstico (verificado en el código)
| Hallazgo | Dónde | Efecto |
|---|---|---|
| `expo-blur` en `package.json`, 0 importaciones | `package.json` | Nunca hay desenfoque |
| `baseBg` 0.55–0.68 de opacidad | `glass.tsx` `useGlass` | La tarjeta tapa la luz de atrás |
| Comentario «no usa desenfoque real» | `glass.tsx` | Decisión antigua por fluidez |
| Detrás solo 4 manchas SVG radiales | `Aurora` | No hay contenido que se vea borroso |
| 130 usos de `<Glass`, 5 de `<Aurora` | `src` | Un solo cambio llega a toda la app |
| Tamaños de letra sueltos: 12, 13, 14, 15, 16, 18, 22, 24, 40 | `src/**/*.tsx` | Jerarquía débil (el video: «de doce a cuatro») |
| Fallos visuales de probadores (texto cortado, 48 dp, chips) | `peticiones/pedidos/P083, P084, P116` | Ya corregidos en su mayoría; quedan 48 dp en algunas filas |

## Etapas
- **V1 · Vidrio real (lo pedido).** `Glass` con `BlurView` (expo-blur, `intensity` 40–60, `tint` según tema) y fondo 18–30 %; borde superior luminoso; variante `fija` (sin blur, como hoy) para listas largas y equipos lentos. Interruptor «Efecto vidrio: Completo / Ligero / Apagado» en Tema y letra, con «Ligero» por defecto en equipos de poca RAM.
- **V2 · Algo que desenfocar.** Fondo ambiental: Aurora + escena (siluetas/luces) que se mueve muy despacio; modo «noche cálida» automático con el tema por hora (ya existe `tema-horario`).
- **V3 · Menú y hojas.** Cápsula inferior, hojas y diálogos con vidrio real (es donde más se ve).
- **V4 · Escala y cuadrícula.** Cuatro tamaños de letra (héroe, título, cuerpo, apoyo), espaciado múltiplo de 8, una cifra protagonista por pantalla.
- **V5 · Revisión pantalla por pantalla.** Contraste sobre vidrio, 48 dp, letra grande y tableta; capturas antes/después.

## Riesgos
- Rendimiento: el blur cuesta GPU; por eso V1 trae los tres niveles y se mide en el teléfono.
- Android antiguo (y Huawei/HarmonyOS): `BlurView` puede verse sin desenfoque; el nivel «Ligero» cubre ese caso.
- Legibilidad: menos opacidad exige subir el contraste del texto sobre vidrio (se prueba en claro y oscuro).

## Estado
Aprobado V1–V5, nivel «Completo» por defecto, fondos escena + Aurora viva + foto propia (P133). Implementado el 2027-01-02; tipos, 312 archivos de pruebas y paquete de Android OK. **Sin probar en el móvil:** rendimiento del desenfoque (si va lento, «Ligero» o «Apagado» en Tema y letra), legibilidad real y cómo se ve en Huawei/HarmonyOS. Queda la revisión pantalla por pantalla con capturas reales del móvil (V5).
