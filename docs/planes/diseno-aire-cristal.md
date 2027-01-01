# Plan de diseño visual “Aire y Cristal” (A) — por capas

Decidido 2027-01-01. Base: video (jerarquía, liquid glass, menú, gráficos, objetos que responden). Objetivo: PyroHorns se vea y se sienta premium, manteniendo la identidad Plasma/Aurora y la legibilidad.

## Principios (los 5 del video)
1. **Jerarquía**: más aire, menos ruido, una sola cosa principal por pantalla.
2. **Liquid glass**: fondo con luz y tarjetas de cristal (relieve/borde/brillo).
3. **Menú**: cápsula de cristal que acompaña (flotante).
4. **Gráficos**: nada aparece de golpe; barras crecen y números corren.
5. **Objetos que responden**: lo que haces se ve (progreso/estado con feedback visual).

## Guardas (no romper)
- Accesibilidad: respetar letra grande (`maxScale`/`allowFontScaling`), contraste (`pal.text/muted` sobre vidrio), áreas seguras y barra de tareas.
- Rendimiento: sin blur real pesado constante; reutilizar Aurora/gradientes/Reanimated ya presentes.
- Sin cambios de seguridad ni de datos; solo UI. Verificar cada capa con `sh scripts/sync-build.sh`.

## Capas (en orden)

### Capa 1 — Jerarquía + aire
- **Meta:** una acción/cifra protagonista por pantalla, más espacio, menos bloques compitiendo.
- **Hacer:** ritmo de espaciado y tipografía (héroe, título, sección, cuerpo); `BackHeader`/secciones con más aire; tarjetas con menos densidad; CTA principal clara.
- **Dónde:** `src/components/screen.tsx`, `text.tsx`, `premium.tsx` (SectionRow/Glass), y pilotos `src/app/index.tsx`, `chat.tsx`, `descargar-videos.tsx`, `finanzas/index.tsx`.
- **Prueba:** pantallas piloto con letra grande y en tableta; sync-build verde.

### Capa 2 — Liquid glass + fondo
- **Meta:** vidrio más “real” (borde luminoso, brillo, profundidad) y fondo con más presencia.
- **Hacer:** pulir `Glass/Sheen/Aurora` y tokens (`surface/line/shine/glow`) para más profundidad y borde superior brillante; fondo Aurora un poco más vivo pero legible.
- **Dónde:** `src/components/glass.tsx`, `src/theme/tokens.ts`, `src/theme/use-palette.ts`.
- **Prueba:** contraste en claro/oscuro y temas (Plasma/Aurora); sync-build verde.

### Capa 3 — Menú cápsula
- **Meta:** navegación inferior como cápsula de cristal flotante.
- **Hacer:** rediseñar `TabBar` a píldora flotante (vidrio, sombra suave, indicador activo); mantener `SidebarNav` en tableta y safe-area/insets.
- **Dónde:** `src/components/bottom-bar.tsx`, `src/components/screen.tsx`.
- **Prueba:** móvil/tableta, gestos, áreas seguras, teclado; sync-build verde.

### Capa 4 — Gráficos vivos
- **Meta:** datos que “cobran vida” al entrar.
- **Hacer:** animar entrada de barras/progreso/contadores (Reanimated) en gráficas y métricas; números que cuentan suavemente.
- **Dónde:** `src/components/graficas.tsx` (finanzas), `src/app/uso.tsx` (barras de uso), progreso de descargas/objetivos donde aplique.
- **Prueba:** no bloquear hilo JS; valores finales correctos; sync-build verde.

### Capa 5 — Objetos que responden
- **Meta:** el estado se ve en objetos.
- **Hacer:** indicadores de progreso tipo anillo/vaso/relleno para metas/hábitos/descarga; micro-respuesta al completar (check/llenado); orbe/acciones con feedback de estado.
- **Dónde:** componentes de progreso/metas/hábitos y `descargar-videos` (estado de descarga), `components/mascot/*` (reacción de estado) según convenga.
- **Prueba:** estados vacío/en curso/completo/error; sync-build verde.

## Orden de entrega
Capa 1 → verificar → Capa 2 → … (una capa por vez, cada una probada). Pilotos: Inicio, Chat, Descargas, Finanzas; luego extender al resto.

## Estado real por capas (verificado el 2027-01-01, P097)
El commit `2cac153` decía «capas 1-5», pero comparando la app antes y después (capturas del mismo tamaño) solo la capa 3 se notaba; el resto eran cambios de unos pocos píxeles o decimales.
| Capa | Lo que dejó `2cac153` | Lo que se completó en P097 |
|---|---|---|
| 1 Jerarquía y aire | Relleno 16→20 y título 24→28 | Relleno 22, separación 18 entre bloques, título 30, etiquetas de sección con más aire (`screen.tsx`, `list.tsx`). **Falta:** los pilotos (Inicio, Chat, Descargas, Finanzas) con una sola acción protagonista, y `text.tsx` y `premium.tsx` |
| 2 Vidrio y fondo | Decimales de opacidad (no se veía) | Fondo Aurora más vivo (luces +35 % y más grandes) y tarjetas más redondeadas (`glass.tsx`) |
| 3 Menú cápsula | Hecho (solo las cuatro pestañas principales) | — |
| 4 Gráficos vivos | Barras y anillo de «Uso»; el `Bar` estaba **dentro** de la pantalla y la animación se reiniciaba en cada cambio | Corregido; módulo `vivo.tsx` (barra, columna y contador); dona y barras de Finanzas; todas las barras de progreso (`ProgressBar`: descargas, importaciones…) |
| 5 Objetos que responden | No se hizo | **Falta:** anillos o «vaso» de progreso en metas, hábitos y descargas, el micro-aviso al completar y la mascota con estado |


### Pilotos y capa 5 (P097, 2027-01-01)
- Chat e Inicio: maqueta `.pyrohorns/vista-previa/rediseno-chat-inicio.html` aprobada tal cual; implementados en `src/app/chat.tsx` y `components/composer.tsx` (el composer conserva Profundo y Web: no estaban en la maqueta y son funciones).
- Capa 5: `components/meta-viva.tsx` (`AnilloMeta`, `VasoMeta`, `useAlCompletar`); lógica probada en `tests/vivo.test.ts`. Aplicada en Salud (pasos y sueño con referencias habituales), Aprender (`ProgressRing`) y Descargar videos (anillo por descarga y aviso al terminar). También Finanzas (presupuestos con `AnilloMeta limite`, cupo de tarjetas con `VasoMeta`) y la mascota con `estado` (`estadoMascota`/`terminoBien` en `lib/vivo.ts`). Capa 5 completa; sin probar en el móvil.

### Extensión a las pestañas (P097, 2027-01-01)
Maqueta `.pyrohorns/vista-previa/rediseno-explorar-perfil-taller.html` aprobada tal cual. Hechos: Explorar (`CategoriaTarjeta`, 1 columna con letra grande), Perfil (chips de cuentas sobre `store/cuentas-estado`; las filas llevan solo el nombre) y Taller («Seguir en», tira «Otros proyectos», «Todos los proyectos» plegado y un solo desplegable de ajustes). Siguientes tandas decididas: Finanzas, Aprender y Notas.

### Tanda Finanzas, Aprender y Notas (P097, 2027-01-01)
Maqueta `.pyrohorns/vista-previa/rediseno-finanzas-aprender-notas.html` aprobada tal cual (decididos: vistas de Notas en «⋯»; en Finanzas solo «Anotar gasto» a la vista). Hechos en `finanzas/inicio.tsx`, `aprender.tsx` (+ `lib/aprender/sigue-con.ts`) y `agenda.tsx`. Pendiente probar en el móvil y, si se quiere, extender a otras pantallas por tandas.

### Tanda Proyectos, Modelos, Uso y Agenda (P097, 2027-01-01)
Maqueta `.pyrohorns/vista-previa/rediseno-proyectos-modelos-uso-agenda.html` aprobada tal cual, más un pedido: Proyectos muestra también los proyectos del Taller, separados de los del chat (`lib/proyectos-vista.ts`; abrir uno del Taller va a su chat con el agente, y sin Debian lleva al Taller). En Modelos no hay «⋯» (no había nada que guardar en él).

## Tanda: Cuadernos, Ciberseguridad e Inicio de sesión (maqueta aprobada «tal cual»; sin probar en el móvil)
- **Cuadernos:** tarjeta «Seguir en» con el cuaderno de la fuente más reciente (o «Tu primer cuaderno»), lista «Mis cuadernos» en filas, accesos en una tira y «Nuevo cuaderno» fijo abajo.
- **Ciberseguridad:** «Sigue con · bimestre N» (asignatura que toca, anillo, racha y puntos), «‹ Bimestre N ›», anillo por asignatura en vez de barra, accesos en tira y el aviso en una línea.
- **Inicio de sesión:** «Tus cuentas» con chips ●/○ que abren su cuenta; las dos explicaciones en un desplegable; cada cuenta plegada (se abre sola al iniciar sesión).
- Documentos y Diagnóstico: diferidos hasta tener captura del usuario.

## Tanda: Habilidades, Rutinas y Mi PC (maqueta aprobada «tal cual»; sin probar en el móvil)
- **Habilidades:** arriba «En tu chat» (las añadidas) y el estado del Taller; «ℹ Cómo se usan» plegado; buscador y filtros en tira; cada habilidad es una fila con su estado (● / ○) y se abre para copiar el pedido, reinstalar o quitar.
- **Rutinas:** «Tus rutinas» con «▶ Probar» (`runRoutine` exportado de `lib/engine.ts`), «+ Nueva rutina» y «ℹ Cómo funcionan» plegados.
- **Mi PC:** tarjeta de estado con anillo de pasos; sistema en una tira de chips; `PasoTarjeta soloActual` pliega los pasos que aún no tocan.

## Tanda: Tareas programadas, Agente en la nube y Conversor (maqueta aprobada «tal cual»; sin probar en el móvil)
- **Tareas:** «La próxima» con «▶ Probar» (corre la tarea como al tocarla), las demás en filas con su estado, «+ Nueva tarea» y «ℹ Cómo funcionan» plegados.
- **Agente en la nube:** «Listos para usar» (los que tienen llave), filtros Todos/Con clave/Sin clave y cada proveedor con su estado; tocar la fila abre lo de siempre (llave, actualizar modelos, quitar).
- **Conversor:** magnitudes en una tira, resultado grande con fichas de unidad ▾, «⇄» y «También equivale a» (tocar una fila la pone como destino).

## Tanda: Torrents, Fotos pro y Ubicar foto (maqueta aprobada «tal cual»; sin probar en el móvil)
- **Torrents:** arriba lo que se baja (anillo, «Detener»), una fila para agregar, tira con Pegar, Elegir .torrent y las dos búsquedas (cada una abre su formulario dentro de la pantalla), lista con estados y «ℹ» plegado.
- **Fotos pro:** «Empieza eligiendo una herramienta» (las fotos se eligen dentro de cada herramienta, como antes), herramientas en tarjetas de dos columnas, «Describir la foto» y «Requisitos y tiempos» plegados; la descripción completa de cada herramienta se ve al abrirla.
- **Ubicar foto:** «Elige una o varias fotos» con «Archivos» y el porqué de las fotos sin ubicación en «ℹ».

## Tanda: Escáner, «Lo que el asistente sabe de mí» y Transmitir (maqueta aprobada «tal cual»; sin probar en el móvil)
- **Escáner:** una tarjeta «Escanear un documento» (tipo en tira, «Escanear» y «Galería»); las acciones de las páginas en una tira; «Mis firmas y huellas» baja a una fila.
- **Lo que el asistente sabe de mí:** arriba el resumen en chips; el mismo formulario (`ContextForm`) se abre desde «Editar mis datos y mis notas».
- **Transmitir (Cola):** tarjeta «En la tele» (televisor elegido, «Buscar», «Duplicar pantalla»), el enlace con «Agregar» y la explicación de formatos en «ℹ».

## Tanda: Conectores y Privacidad de mi información (maqueta aprobada «tal cual»; sin probar en el móvil)
- **Conectores:** «En tu teléfono» en una rejilla de dos columnas (tocar abre lo mismo); «De tu cuenta de Claude» y «Añadir al Taller» en desplegables (el aviso de que el conector lee por la nube del modelo va en el segundo).
- **Privacidad:** arriba «Lo que recibe el modelo ahora»; los dos interruptores son filas con «● usa / ○ no usa» que se tocan directamente; «Cómo se guarda», «Protección» y «Borrar…» plegados (borrar sigue con confirmación).
- Supervivencia ya seguía el estilo y no se tocó.
