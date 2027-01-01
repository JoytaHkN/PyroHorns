# AGENTS.md — PyroHorns

Instrucciones para cualquier agente de IA (Claude Code, Codex, OpenCode, Antigravity…) que trabaje en
este repositorio. El usuario cambia de agente cuando se le acaban los créditos: **todo el contexto
necesario está en este repo**, no en la memoria de ningún agente.

## Al empezar (obligatorio)
1. Lee `docs/ESTADO.md` (qué está hecho y qué sigue), `PLAN.md` (decisiones D1–D9, seguridad
   S1–S19, fases) y `docs/CONTINUIDAD.md` (checklist de cierre y prompts para móvil y PC).
   Si el trabajo toca datos de intenciones, notas, agenda, archivos o nubes, lee también `docs/integraciones.md`.
2. Ejecuta `git log --oneline -10` y `git status`: puede haber trabajo hecho desde otro agente.
3. Responde siempre en español, con explicaciones claras (el usuario trabaja desde el móvil).

## Reglas del usuario
- **Hitos (P31).** Se trabaja en el hito en curso (`PLAN.md` §5); las ideas nuevas van a la lista de pendientes salvo que
  el usuario decida otra cosa.
- **Pruebas (decidido el 2026-12-07; anula las casillas y el límite de 1 semana).** La Autoprueba se eliminó de la app. Verificar es
  trabajo del agente (`sh scripts/sync-build.sh`, pruebas nuevas en `tests/`, revisar el código); no se le piden listas de comprobación
  al usuario. El usuario usa la app y avisa de los errores que encuentre. Lo que solo se puede ver en el teléfono se dice como «sin probar».
- **ESTADO.md, máximo 120 líneas.** La historia va a `docs/historial/` y las medidas a `docs/mediciones.md`; léelos solo si hace falta.
- **Planes antes que código.** Si cambia el alcance o hay una decisión abierta, propón y espera su
  visto bueno. No des por definitivo nada que haya dejado pendiente.
- **Código y datos de terceros.** Antes de copiar, enlazar o empaquetar código o datos ajenos, verifica su licencia (`gh api repos/<dueño>/<repo> --jq .license`, o su fichero LICENSE/NOTICE) y compárala con la de PyroHorns (GPL-3.0-only). Lo que sea AGPL, tenga licencia dudosa o no tenga ninguna no se integra sin decisión del titular. Los datos grandes van fuera del repo (`APK IA/datasets/`), con su huella SHA-256 y, si se usan en la app, su atribución en `THIRD_PARTY_NOTICES.md`.
- **Datos reales del usuario: nunca en el repo (es público).** Pruebas, `ESTADO.md`, `PLAN.md`, bitácoras y mensajes de commit usan
  valores inventados («Tienda de ejemplo», «Tarjeta de ejemplo», `4321`, montos y fechas inventados), aunque el usuario mande capturas o
  correos reales para mostrar el fallo: ni dígitos, cupos, saldos ni montos de sus tarjetas o cuentas, ni el nombre del producto de su
  tarjeta, ni comercios, ciudades, fechas u horas de sus compras, ni su nombre. Antes de cada commit de Finanzas, `git grep` de lo que se
  vio en sus capturas. Pasó dos veces (2026-12-27 y 2026-12-28); reescribir el historial público solo lo decide el usuario.
- **Registro de peticiones (decidido el 2026-12-30).** Cada pedido del usuario (mejora, cambio, fallo o decisión) se anota en
  `APK IA/peticiones/` (fuera del repo) **antes de trabajar**: `pedidos/PNNN.md` con su texto exacto, sin resumir, y sus capturas
  copiadas de `.pyrohorns/adjuntos/` a `capturas/`; al terminar, lo que se hizo (commits) y la revisión contra el texto original
  (cumple, parcial, no). Las correcciones se hacen leyendo ese texto, no lo que se recuerde. Índice: `registro.md`; cómo: `LEEME.md`.
- **Figuras con `anatomy` (pedido del 2027-01-01).** Cuando una petición en el Taller o en el chat general se entienda mejor viéndola
  (cómo funciona un sistema, cómo se relacionan sus partes, un flujo, una estructura), además de responder arma una figura isométrica
  interactiva con la habilidad `anatomy` (`~/.claude/skills/anatomy`; una sola página .html sin internet, cifras reales, en español) y
  déjala en un bloque ```vista-previa```. No para peticiones simples. La regla ya va a los agentes en `GUIA_FIGURAS` (`lib/bloques-chat.ts`);
  el chat general, sin habilidades, la tiene en el menú ⋮ de cada respuesta («Ver como figura isométrica»). Ejemplo: `docs/figuras/materia/`.
- **Seguridad: solo lo elegido.** Aplica únicamente las medidas S1–S19 de `PLAN.md` §4. No añadas
  restricciones ni avisos por tu cuenta; si crees que hace falta uno nuevo, preséntalo como opciones
  (de la más libre a la más protegida) y que decida.
- **Todo dentro de APK IA.** El proyecto es `/sdcard/IA/Proyectos/APK IA`; el repo, `APK IA/PyroHorns`.
- **Al cerrar cada bloque de trabajo:** sigue el checklist de `docs/CONTINUIDAD.md` §2: actualiza
  `docs/ESTADO.md` (estado, siguiente paso, registro) y `PLAN.md` si cambia el alcance, comprueba que
  todo está en verde, haz commit y push. El usuario lo pidió el 2026-11-23 para poder continuar desde
  otro entorno. Nunca subas claves ni secretos.
- Commits en español. Autor ya configurado en el repo: `JoytaHkN <JoytaHkN@users.noreply.github.com>`.

## Entorno (and-code en Android, Linux PRoot)
- `/sdcard` es FUSE: sin enlaces simbólicos ni bit de ejecución. Por eso `node_modules` vive en la
  caché `/workspace/pyrohorns-build`, que nunca se edita a mano.
- **Node en el Debian de la app** (desde el 2026-12-17): la app instala Node 24 oficial en `/usr/local` al preparar Debian o al abrir
  la terminal (`src/lib/node-setup.ts`). Con un APK anterior, está en `/workspace/tools/node`, enlazado en `/usr/local/bin`.
- **Verificar:** `sh scripts/sync-build.sh` (comprobar tipos + pruebas). Para otro comando en la caché:
  `sh scripts/sync-build.sh npx expo export --platform web`.
- Si `npm ci` falla en la caché con `EPERM … unlink` (enlace roto de PRoot), mueve `/workspace/pyrohorns-build/node_modules`
  a `/workspace/.papelera-pyrohorns/` y repite. Mira la salida: un `echo` posterior puede ocultar el código de error.
- El APK **no** se compila en el móvil (hermesc y el Android SDK solo existen para x86-64; Java no
  arranca). Lo compila GitHub Actions al hacer push a `main`.
- git en `/sdcard` ya está configurado (`core.createObject=rename` y `safe.directory`). No muevas
  carpetas con historial git dentro de `/workspace`: PRoot deja enlaces que luego no se pueden borrar.
- En el shell principal no hagas `cd` fuera de `/sdcard/IA/Proyectos/APK IA`; usa rutas absolutas o
  subshells `( cd … )`.
- GitHub: `gh` tiene sesión iniciada como JoytaHkN en este Linux (Alpine, compartido por Claude Code,
  Codex y OpenCode). Repo público: https://github.com/JoytaHkN/PyroHorns. La PWA (visor web) se
  descartó el 2026-12-05: todo el foco en el APK.
- Clave de firma de prelanzamiento: `APK IA/firma-prelanzamiento/` (fuera del repo; ya está en los
  secretos de GitHub). Para la v1 se creará una clave nueva en el PC.
- Modelos GGUF y mockup: en la raíz de `APK IA`, fuera del repo.
- **Descargar el APK de GitHub Actions:** las descargas largas se cortan en este entorno. Bajarlo por trozos con `curl -r`
  (8 MB, varios a la vez, reintentando cada uno) desde la URL de `actions/artifacts/<id>/zip` y comprobar tamaño y zip.
- **Visores** (orbe, voces de lectura, modelos de dictado): `APK IA/mockups/`, fuera del repo, con un índice. Para
  enseñarlos: `python3 -m http.server 8765 --bind 127.0.0.1 --directory "/sdcard/IA/Proyectos/APK IA/mockups"` en
  segundo plano y abrir `http://127.0.0.1:8765/` con `browser_show`. Las muestras de voz se generan con ONNX Runtime de
  Alpine (`py3-onnxruntime`, `espeak-ng`); gcc no funciona en este PRoot. Los orbes se pueden dibujar sin pantalla para
  revisarlos (el navegador de and-code no deja capturarlo): `mockups/orbe/render.py`, con `mesa-egl`, `mesa-gles`,
  `mesa-dri-gallium`, `py3-opengl` y `py3-pillow`, y `EGL_PLATFORM=surfaceless GALLIUM_DRIVER=llvmpipe`.

- **Probar modelos e imágenes aquí:** `llama-server` de Alpine (no conoce LFM3) y stable-diffusion.cpp compilado en
  `/workspace/sdtest` (copia del vendorizado + `main.cpp`; `clang`, `-fuse-ld=lld`, `llvm-ar`). Con DreamShaper, ≈ 25 s por paso.
- **Informes de la app:** «Guardar» en Diagnóstico → `APK IA/diagnosticos/informe-*.txt`. Quedan fuera del repo (pueden traer textos
  si activó «Incluir textos»). Léelos de ahí antes de pedir que los pegue. No los subas a GitHub.

## Stack
Expo SDK 58 · React Native 0.88 · heroui-native 1.1 · Uniwind/Tailwind v4 · TypeScript estricto ·
zustand · expo-sqlite con SQLCipher. Estructura de carpetas: `README.md`.

## Antes de cada commit
- `sh scripts/sync-build.sh` en verde (0 errores de tipos, todas las pruebas OK).
- Si tocas código de plataforma o módulos nativos, genera también el bundle de Android:
  `sh scripts/sync-build.sh sh -c 'npx expo export --platform android --no-bytecode --output-dir dist-android'`.
- Cambios solo de documentación no recompilan el APK (paths-ignore en los workflows).
<!-- PYROHORNS-METODO:INICIO -->
## Metodología de trabajo (la pone PyroHorns; no la edites a mano)
- **Mapa del proyecto (Graphify).** Antes de buscar o leer archivos uno por uno, pregunta al mapa: `graphify query "<pregunta>"`, `graphify explain "<símbolo>"` o `graphify path "A" "B"`. Para la arquitectura general lee `graphify-out/GRAPH_REPORT.md`.
- Si el mapa no existe o está viejo, se arregla sin modelo y sin costo con `graphify update .`.
<!-- PYROHORNS-METODO:FIN -->
