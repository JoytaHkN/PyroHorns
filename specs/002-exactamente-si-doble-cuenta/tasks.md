# Tareas: Doble inicio de sesión para OpenRouter, Claude, Codex, OpenCode y Antigravity

## Preparación

- [x] T001 Resolver las dudas abiertas del spec (cuenta por defecto al elegir el agente en el Taller/chat general; las dos cuentas de Antigravity; qué pasa si se cierra una cuenta del terminal) (specs/002-exactamente-si-doble-cuenta/spec.md)
- [x] T002 Preparar el estado de cuentas por servicio: cada uno de claude, codex, opencode, openrouter y antigravity tiene dos cuentas (una para la app y otra para el terminal), independientes entre sí (src/store, src/lib/inicio-sesion.ts)

## Núcleo

- [x] T003 Incluir OpenRouter como entrada propia en el bloque «CUENTAS DE PROGRAMACIÓN» de la pantalla de inicio de sesión, al igual que GitHub, Claude y ChatGPT (src/lib/inicio-sesion.ts, src/app/inicio-sesion.tsx) [P]
- [x] T004 Mostrar cada una de las dos cuentas de claude, codex, opencode, openrouter y antigravity por separado en el Inicio de sesión, con su estado (conectada / sin iniciar sesión) y sus acciones («Entrar con otra cuenta», «Cerrar sesión» solo para esa cuenta) (src/app/inicio-sesion.tsx, src/lib/inicio-sesion.ts)
- [x] T005 Mantener el modo sin clave de OpenCode (sus modelos free siguen disponibles sin inicio de sesión) y dar a la segunda cuenta (de pago) su llave/API key, configurada con el mismo mecanismo que los agentes que ya se usan en el apartado del Taller (src/lib/inicio-sesion.ts, nubes/llaves de nube)
- [x] T006 Permitir elegir la cuenta a usar al seleccionar el agente en el Taller y en el chat general (incluidas las cuentas que no están conectadas) (src/components/agent-picker.tsx, src/app/taller-chat.tsx, src/app/chat.tsx)
- [x] T007 Hacer que el avance (lo que el agente alcanzó a hacer) y los saltos de agente (cambio entre agentes) funcionen con la cuenta elegida, como ya ocurre hoy con una sola cuenta (src/store/agent.ts, src/lib/smo/agent-relief.ts)

## Pruebas

- [x] T008 Añadir pruebas de las funciones de estado de cada cuenta y de la independencia entre cuentas (tests/)
- [x] T009 Añadir pruebas de la selección del agente en el Taller/chat general con la cuenta elegida (tests/)

## Cierre

- [x] T010 Actualizar docs/ESTADO.md y docs/historial/registro.md, revisar `git diff --check`, commit y push si aplica (docs/)
## Correcciones A, B y D (P026, aprobadas el 2026-12-30; C, cuenta por proyecto, no se hace)

- [x] T011 (A) «Cuenta 1» (id interno `app`) y «Cuenta 2» (id interno `terminal`) en toda la interfaz; carpetas y valores guardados sin cambios (src/lib/cuentas-dobles.ts)
- [x] T012 (A) La cuenta se escoge con el agente: debajo de los agentes del Taller (y en su nombre, «Claude Code · Cuenta 2») y en cada agente del chat general (Claude Code, OpenCode, Antigravity, OpenRouter), con su estado; la Cuenta 2 sin sesión se ofrece como «＋ Cuenta 2» (src/components/cuenta-selector.tsx, src/store/cuentas-estado.ts)
- [x] T013 (A) La terminal usa la cuenta elegida por servicio en Inicio de sesión (por defecto la 2); al cambiarla se rehacen las funciones de bash y los botones «Claude» y «Codex» las vuelven a cargar. OpenRouter en la terminal siempre usa la 2 (la llave de la 1 está cifrada en la app) (src/app/inicio-sesion.tsx, src/app/terminal/[kind].tsx)
- [x] T014 (B) Claude Code con la suscripción del usuario en el chat general: `claude -p` sin herramientas en Debian, con la cuenta elegida, respuesta a pedazos y aviso claro sin sesión (src/lib/claude-local.ts, src/lib/claude-local-chat.ts, src/components/agent-picker.tsx)
- [x] T015 (D) Relevo entre las dos cuentas del mismo agente (Claude Code, Codex, Antigravity) antes de pasar al siguiente agente; cupo agotado por cuenta; opción para apagarlo (src/store/agent.ts, src/lib/agent-relief-probe.ts, src/lib/smo/agent-relief.ts)
- [x] T016 Pruebas: tests/cuentas-dobles.test.ts, tests/claude-chat-local.test.ts, tests/relevo-cuentas.test.ts
