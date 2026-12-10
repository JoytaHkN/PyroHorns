# PyroHorns en Kubuntu

| Quiero | Orden (desde la carpeta del repositorio) |
|---|---|
| Instalar o actualizar la app en el PC (Waydroid) | `sh kubuntu/instalar-app.sh` |
| Que la app use la potencia del PC | `sh kubuntu/motor.sh modelo.gguf` y después `sh kubuntu/conectar.sh` |
| Probar la app en el teléfono conectado | `sh kubuntu/probar-telefono.sh` |

La app del PC sale del mismo código y commit que la del teléfono (flujo «Android PC» de GitHub Actions). En el PC no están la
terminal Linux ni generar imágenes (dependen de piezas de ARM). Todo esto está **sin probar en un Kubuntu real**.
