# Fase 1 — Estabilización y cierre técnico (2026-12-23)

## Correcciones aplicadas

### 1. Cancelación real en Habilidades (`src/app/habilidades.tsx`)
`runJob` se llamaba sin `onCancel`: el tiempo máximo de 90 s expiraba pero no mataba el proceso de Debian. Se añadió `cancelRef` con `agentStop` para terminar el proceso al cancelar.

### 2. Respaldo no atómico (`src/lib/respaldo-auto.ts`)
`writeInFolder` sobrescribía el archivo directamente; un fallo a mitad dejaba el respaldo corrupto. Ahora se crea una copia `.bak` antes de escribir y se elimina al terminar.

### 3. Re-descarga innecesaria (`src/store/downloads.ts`)
Después de completar una descarga, una segunda llamada con el mismo `id` volvía a bajar el archivo. Se añade una comprobación al inicio de `run`: si el archivo ya existe con el tamaño y la huella SHA-256 correctos, se salta la descarga.

### 4. Comentario inexacto en OpenCode (`src/lib/opencode-local.ts`)
El JSDoc de `ensureOpenCodeServer` decía que Kotlin mata y relanza el proceso de OpenCode al cambiar la config. Kotlin solo mata (`setConfig` en `PyroHornsOpenCode.kt`); el relanzamiento lo hace TypeScript al verificar el status y llamar a `openCodeStart`.

## Limitaciones Kotlin (no editables en este entorno)

### LocalSend — TLS sin verificar
**Archivo:** `PyroHornsLocalSend.kt`, líneas 119–134.
**Comportamiento:** `trustAll` acepta cualquier certificado; `hostnameVerifier` devuelve `true` siempre. La huella SHA-256 propia se anuncia pero no se verifica en conexiones salientes.
**Riesgo:** otro dispositivo en la misma wifi puede suplantar un receptor.
**Mitigación necesaria:** verificar la huella del receptor contra la anunciada en mDNS antes de enviar.

### Chromecast — TLS sin verificar
**Archivo:** `PyroHornsCast.kt`, líneas 600–613.
**Comportamiento:** `TrustManager` acepta todo; sin verificación de hostname.
**Contexto:** intencionado para el protocolo Chromecast (certificados autofirmados), pero un atacante en la LAN podría interceptar.
**Mitigación opcional:** fijar el certificado tras el primer contacto (TOFU).

### VPN — estado visual desincronizado
**Archivo:** `PyroHornsVpn.kt`.
**Comportamiento:** el hilo `watch()` (línea 196) escribe `up` cada 10 s mientras `wanted=true`, incluso si el túnel se cayó. El `Tile` (línea 294) puede mostrar ACTIVE sin que haya túnel real.
**Mitigación TS:** ya documentada en `src/app/vpn.tsx`. Para corregir de raíz hay que condicionar `watch` al estado real del túnel en Kotlin.

### Gadgetbridge — sin `<queries>`
**Archivo:** `AndroidManifest.xml`.
**Comportamiento:** el broadcast se envía con `setPackage` (no requiere `<queries>`), pero no se puede confirmar si Gadgetbridge está instalado.
**Impacto:** bajo; el envío silenciosamente no llega si no está instalado.

## Hallazgos funcionales documentados

### Finanzas — tres cálculos de gasto distintos
1. `finanzas.ts:178-184` (`summarize`/`summarizeRange`): excluye comisiones de transferencia.
2. `resumen.ts:78-92` (`spendingIn`): incluye comisiones como categoría «Cargos».
3. `finanzas-avisos.ts:75-80` (`widgetTexts`): incluye comisiones, solo el día de hoy.

**Decisión pendiente del usuario** (ya registrada en ESTADO.md).

### `notesApp` — preferencia sin efecto
`store/settings.ts` define `notesApp`; `defaults.tsx` permite escribirla. Ninguna lógica de enrutamiento la lee. Es una preferencia muerta. No se elimina por no romper migración; queda documentada.
