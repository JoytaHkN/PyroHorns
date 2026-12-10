# PyroHorns en Kubuntu

| Quiero | Orden (desde la carpeta del repositorio) |
|---|---|
| Instalar o actualizar la app en el PC (paquete `.deb`) | `sh kubuntu/instalar-app.sh` |
| Que el teléfono use la potencia del PC | abre PyroHorns en el PC, elige un modelo en «Mi PC» y ejecuta `sh kubuntu/conectar.sh` |
| Lo mismo sin abrir la app en el PC | `sh kubuntu/motor.sh modelo.gguf` y después `sh kubuntu/conectar.sh` |
| Probar la app en el teléfono conectado | `sh kubuntu/probar-telefono.sh` |

El `.deb` sale del mismo código que la app del teléfono (flujo «Escritorio» de GitHub Actions) y trae el motor llama.cpp.
El motor de la app y el de `motor.sh` usan el mismo puerto (8808): no abras los dos a la vez.

En el escritorio hay: chat con modelos locales, Mi PC, Notas, Finanzas, Habilidades, Artefactos, Idiomas, Ciberseguridad,
Supervivencia y Ajustes. Faltan por portar las partes que usan piezas de Android (voz, documentos y cuadernos, agenda,
archivos, imágenes, terminal, Taller). Los datos del PC y los del teléfono son independientes.

**Sin probar en un Kubuntu real.**
