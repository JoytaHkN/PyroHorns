# Plan: Doble inicio de sesión para OpenRouter, Claude, Codex, OpenCode y Antigravity

## Enfoque técnico y por qué

El pedido quiere que cada uno de OpenRouter, Claude (Claude Code), Codex (ChatGPT), OpenCode y Antigravity pueda tener dos cuentas de inicio de sesión independientes: una para el uso de la app (Taller y chat general) y otra para el terminal. Las dos cuentas de un mismo agente deben ser totalmente independientes (una puede estar conectada mientras la otra no, y ninguna debe afectar al estado de la otra).

El enfoque es reutilizar lo que ya existe: las entradas de cuentas de la pantalla «Inicio de sesión» (`src/app/inicio-sesion.tsx` y `src/lib/inicio-sesion.ts`, que ya gestionan GitHub, Claude y Codex por terminal, y Antigravity con su OAuth) y el mecanismo de selección de agente en el Taller y el chat general (donde ya se puede elegir el modelo/agente por el selector). El OpenCode sin clave (modelos free) se mantiene tal cual; su segunda cuenta (de pago) se configura con el mismo mecanismo que los agentes que ya se usan en el apartado del Taller. OpenRouter pasa a ser una entrada de la sección «CUENTAS DE PROGRAMACIÓN», como GitHub, Claude y ChatGPT.

## Tecnologías

Las que ya usa el proyecto: TypeScript con React Native (Expo), los componentes existentes de la pantalla de inicio de sesión y del selector de agentes, y las funciones de estado/login de los servicios existentes (estado de gh/claude/codex vía terminal, estado de Antigravity vía token, llaves de nube vía SecureStore). Salvo una razón fuerte: ninguna (no se necesita una tecnología nueva).

## Archivos que se crean o cambian

- Se crean `specs/002-exactamente-si-doble-cuenta/plan.md` (este) y `specs/002-exactamente-si-doble-cuenta/tasks.md` (en la fase Tareas).
- A futuro, los archivos que tocarán: `src/app/inicio-sesion.tsx` y `src/lib/inicio-sesion.ts` (entradas de OpenRouter y de la segunda cuenta de cada agente), el registro de cuentas por servicio (`src/store/*` o su equivalente actual de estado de cuenta), la selección del agente en el Taller/chat general (factor de cuenta) y, si hacen falta, el módulo nativo de terminal para ejecutar los procesos con su propio HOME.

## Datos y estados

- Cada servicio (claude, codex, opencode, openrouter, antigravity) pasa a tener dos cuentas: una para la app (Taller y chat general) y otra para el terminal. Sus estados son independientes (conectada / sin iniciar sesión / mirando) y no se borran entre sí.
- El OpenCode mantiene el modo sin clave (sus modelos free siguen disponibles); su segunda cuenta (de pago) requiere su llave/API key y solo está disponible cuando se conecta.
- GitHub no cambia: sigue con una sola cuenta.
- Las dudas abiertas del spec (cuál cuenta se usa por defecto al elegir el agente; las dos cuentas de Antigravity; y qué pasa si se cierra una cuenta del terminal) deben resolverse antes de implementar.

## Cómo se va a probar

Con las pruebas de las funciones de estado/login de cada cuenta (estado por cuenta, independencia de una sobre la otra) y de la selección del agente en el Taller/chat general con la cuenta elegida; más las pruebas de las pantallas que muestran cada entrada y su estado.

## Riesgos

- Las credenciales de los agentes de terminal viven en un único HOME (`/root`), así que separar cuentas puede requerir ejecutar los procesos con su propio HOME: es el riesgo mayor y puede tocar el módulo nativo de terminal.
- La segunda cuenta de OpenCode (de pago) debe seguir funcionando como el agente que ya se usa en el Taller, sin romper el modo sin clave.
- Las tres dudas abiertas debo resolverse antes de implementar.

Cumple la constitución: el usuario decide (las dudas quedaron en «Dudas abiertas» del spec) y no se adivinan datos del usuario; no se escribe código todavía.
