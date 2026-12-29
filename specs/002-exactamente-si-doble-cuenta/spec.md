# Spec: Doble inicio de sesión para OpenRouter, Claude, Codex, OpenCode y Antigravity

## Resumen

Se quiere que cada uno de OpenRouter, Claude (Claude Code), Codex (ChatGPT), OpenCode y Antigravity pueda tener dos cuentas de inicio de sesión independientes: una para el uso de la app (Taller y chat general) y otra para el terminal. Las dos cuentas de un mismo agente deben ser totalmente independientes: una puede estar conectada mientras la otra no, y ninguna debe afectar al estado de la otra. Además, OpenRouter debe aparecer como entrada de cuenta en el bloque de cuentas de programación de la pantalla «Inicio de sesión», junto a GitHub, Claude y ChatGPT; y OpenCode mantiene su modo sin clave (sus modelos free siguen disponibles sin inicio de sesión), con una segunda cuenta de pago que requiere su propia llave.

## Para quién

- Al usuario del Taller y del chat general, que elige entre varias cuentas de cada agente y necesita ver el estado de cada cuenta por separado.
- Al usuario que usa la terminal de la app (Debian) y necesita tener abiertas las dos cuentas de un mismo agente al mismo tiempo, para que cada proceso (terminal, app) pueda usar su propia cuenta.
- Al usuario de los agentes, que quiere poder elegir la cuenta a usar al seleccionar el agente en el Taller o en el chat general.

## Historias de usuario

- Como usuario del Taller y del chat general, quiero que el Inicio de sesión muestre cada cuenta (dos por agente) por separado, para saber cuál está conectada y cuál sigue sin entrar.
- Como usuario que usa la terminal, quiero tener abiertas las dos cuentas de un mismo agente al mismo tiempo, para que cada proceso (terminal, app) pueda usar su propia cuenta.
- Como usuario, quiero que las dos cuentas de un mismo agente sean totalmente independientes: iniciar una no cambia el estado de la otra, ni borra su sesión ni su avance.
- Como usuario de los agentes, quiero que al elegir el agente en el Taller o en el chat general se pueda seleccionar la cuenta a usar entre las cuentas disponibles de ese agente.
- Como usuario, quiero que OpenCode siga funcionando sin inicio de sesión (sus modelos free), manteniendo esa opción mientras la segunda cuenta (de pago) también queda disponible.

## Requisitos numerados (R1, R2…) que se puedan comprobar

- R1: En la pantalla «Inicio de sesión», el bloque «CUENTAS DE PROGRAMACIÓN» incluye OpenRouter como una entrada propia, al igual que GitHub, Claude y ChatGPT.
- R2: Cada uno de Claude, Codex, OpenCode, OpenRouter y Antigravity puede tener dos cuentas de inicio de sesión: una para el uso de la app (Taller y chat general) y otra para el terminal.
- R3: Las dos cuentas de un mismo agente son totalmente independientes: una cuenta puede estar conectada mientras la otra no, y el estado de una no cambia al iniciar, cerrar o usar la otra.
- R4: Cada una de las dos cuentas de un agente se muestra por separado en el Inicio de sesión, con su estado (conectada / sin iniciar sesión) y sus acciones correspondientes («Entrar con otra cuenta», «Cerrar sesión» solo para esa cuenta).
- R5: OpenCode mantiene su modo sin clave: sus modelos free siguen disponibles sin inicio de sesión. La segunda cuenta de OpenCode (de pago) requiere su propia llave/API key y solo está disponible cuando se conecta.
- R6: Al elegir el agente en el Taller o en el chat general, se puede seleccionar la cuenta a usar entre las cuentas disponibles de ese agente (incluidas las que no están conectadas).
- R7: El avance (lo que el agente alcanzó a hacer) y los saltos de agente (cambio entre agentes) funcionan con la cuenta elegida, como ya ocurre hoy con una sola cuenta.

## Criterios de aceptación

- Se puede comprobar con pruebas de las funciones de estado de cada cuenta: cada entrada muestra su estado y permite iniciar una cuenta nueva sin afectar a la existente.
- Se puede comprobar con pruebas de la selección del agente en el Taller/chat general: se puede elegir la cuenta de una de las dos cuentas de cada agente.

## Aclaraciones

- La segunda cuenta de OpenCode (de pago) se configura con el mismo mecanismo que los agentes que actualmente se usan en el apartado del Taller: el token/login que hace que el agente ocupe su recurso correctamente, como los agentes que ya funcionan allí.

## Fuera del alcance

- GitHub no entra en el doble inicio de sesión: sigue con una sola cuenta.
- No se añaden cuentas de pago nuevas ni modos de autorización nuevos.

## Dudas resueltas (2026-12-29, respuesta del usuario: «1 si, 2 si, 3 si»)

1. Al elegir el agente en el Taller o en el chat general se usa por defecto la cuenta de la app; se puede elegir la otra a mano.
2. Las dos cuentas de Antigravity son dos inicios de sesión de Google independientes, cada uno con su propia sesión.
3. Si se cierra la sesión de una cuenta del terminal, la otra sigue disponible.
