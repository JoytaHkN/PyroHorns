# Tareas: Doble inicio de sesión para OpenRouter, Claude, Codex, OpenCode y Antigravity

## Preparación

- [x] T001 Resolver las dudas abiertas del spec (cuenta por defecto al elegir el agente en el Taller/chat general; las dos cuentas de Antigravity; qué pasa si se cierra una cuenta del terminal) (specs/002-exactamente-si-doble-cuenta/spec.md)
- [x] T002 Preparar el estado de cuentas por servicio: cada uno de claude, codex, opencode, openrouter y antigravity tiene dos cuentas (una para la app y otra para el terminal), independientes entre sí (src/store, src/lib/inicio-sesion.ts)

## Núcleo

- [x] T003 Incluir OpenRouter como entrada propia en el bloque «CUENTAS DE PROGRAMACIÓN» de la pantalla de inicio de sesión, al igual que GitHub, Claude y ChatGPT (src/lib/inicio-sesion.ts, src/app/inicio-sesion.tsx) [P]
- [x] T004 Mostrar cada una de las dos cuentas de claude, codex, opencode, openrouter y antigravity por separado en el Inicio de sesión, con su estado (conectada / sin iniciar sesión) y sus acciones («Entrar con otra cuenta», «Cerrar sesión» solo para esa cuenta) (src/app/inicio-sesion.tsx, src/lib/inicio-sesion.ts)
- [x] T005 Mantener el modo sin clave de OpenCode (sus modelos free siguen disponibles sin inicio de sesión) y dar a la segunda cuenta (de pago) su llave/API key, configurada con el mismo mecanismo que los agentes que ya se usan en el apartado del Taller (src/lib/inicio-sesion.ts, nubes/llaves de nube)
- [x] T006 Permitir elegir la cuenta a usar al seleccionar el agente en el Taller y en el chat general (incluidas las cuentas que no están conectadas) (src/components/agent-picker.tsx, src/app/taller-chat.tsx, src/app/chat.tsx)
- [ ] T007 Hacer que el avance (lo que el agente alcanzó a hacer) y los saltos de agente (cambio entre agentes) funcionen con la cuenta elegida, como ya ocurre hoy con una sola cuenta (src/store/agent.ts, src/lib/smo/agent-relief.ts)

## Pruebas

- [ ] T008 Añadir pruebas de las funciones de estado de cada cuenta y de la independencia entre cuentas (tests/)
- [ ] T009 Añadir pruebas de la selección del agente en el Taller/chat general con la cuenta elegida (tests/)

## Cierre

- [ ] T010 Actualizar docs/ESTADO.md y docs/historial/registro.md, revisar `git diff --check`, commit y push si aplica (docs/)