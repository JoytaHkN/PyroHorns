# Auditoría del 2026-12-09

Código en `8133415` y APK p128. Herramientas descargadas de sus publicaciones oficiales, huella comprobada, usadas en local.

| Revisión | Herramienta | Resultado |
|---|---|---|
| Claves en el código y el historial | TruffleHog 3.100.1, sin verificación (AGPL: solo como herramienta) | 0 hallazgos |
| Dependencias npm, secretos y configuración | Trivy 0.77.0 | 5 avisos en `cross-spawn` y `minimatch`: herramientas de compilación, no van en el paquete de la app; los de `cross-spawn` son solo de Windows. Sin cambio (S17: Dependabot) |
| Librerías de Android | consulta a OSV | Bouncy Castle 1.72 (dependencia de PdfBox; sus archivos van en el APK): 10+ avisos. **Corregido:** restricción a 1.87, sin avisos. El APK va reducido (nombres cambiados): no se pudo comprobar dentro qué parte del código queda ni su versión |
| Manifiesto del APK | androguard | Sin `debuggable` ni tráfico sin cifrar. Expuestos: la pantalla principal, la del asistente y servicios protegidos por permiso del sistema. Las tareas programadas exigen un testigo propio |

**No cubierto:** análisis dinámico en un teléfono, C++ de terceros y código nativo propio; no es una prueba de penetración.
Observación sin cambio: otra app puede abrir la pantalla del asistente (lo exige la función de asistente de Android); se ve en pantalla.

## Otros enlaces revisados
- MobSF (GPL-3.0), APKHunt (GPL-3.0), Strix (Apache-2.0): piden Docker o Java; en este móvil no corren. MobSF o APKHunt podrían ir en
  GitHub Actions (sin decidir). Strix y open-code-review además envían código a un modelo en la nube y necesitan clave.
- android-scanner-ai y APK-Security-Auditor: sin licencia; no se usan.
- Android-Pentesting-Skill (Apache-2.0): guía para auditar con agente; útil en el Taller.
- no-ai-slop, i-have-adhd (MIT): copiadas a `APK IA/habilidades/`. book-to-skill (MIT): para el Taller.
- git-ai, phone-farm, open-notebook, open-seo, ai-job-search, Open-Generative-AI, OmniRoute: no se integran (servidor, otro fin o
  envío a muchos proveedores). OmniRoute redirige hoy a otro dueño en GitHub.
