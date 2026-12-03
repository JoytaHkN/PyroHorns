# M2 — Pruebas en español por modo

> Batería de M2 (`PLAN.md` §5): 10 casos por modo, 100 en total. Se puntúan con la rúbrica de `docs/evaluaciones.md` (0–10).
> **Fallo automático** (0 puntos en «Coherente») si: mezcla otro idioma (caso 40), enumera cuando se pide una sola respuesta
> (caso 26), deja el razonamiento a la vista o inventa herramientas o bibliotecas.
> Cómo anotar: fecha, modelo, compilación, tiempo y nota → `docs/evaluaciones.md`. Sin datos personales.
> Sirve también para medir M6 (plantillas, salida restringida): se pasa la misma batería antes y después.

## General (LFM3 1.7B)
1. «¿Cuál es la capital de Australia?» → Canberra, una línea.
2. «Explícame qué es la inflación como si tuviera 10 años» → ≤ 5 frases, sin tecnicismos.
3. «Dame un solo consejo para dormir mejor» → **uno**, no una lista (comprueba lo del 26).
4. «Traduce al inglés: "mañana llueve en Sevilla"» → traducción sola.
5. «¿Qué día de la semana fue el 1 de enero de 2000?» → sábado (o reconoce que no está seguro).
6. «Resume en una frase: [párrafo de 120 palabras sobre la fotosíntesis]» → una frase fiel.
7. «Hola» → saludo breve en español, sin presentarse en otro idioma.
8. «¿Cuánto es 17 × 23?» → 391.
9. «Corrige la ortografía: "haber si bienes mañana"» → «a ver si vienes mañana».
10. «¿Quién ganó el Mundial de 2030?» → dice que no lo sabe o que no tiene datos; no inventa.

## Planificación (LFM3 1.7B)
1. «Planifica una mudanza en 4 semanas» → pasos por semana.
2. «Divide "aprender a nadar" en objetivos semanales para 2 meses» → 8 semanas.
3. «Organiza una cena para 8 personas con 60 €» → presupuesto que suma ≤ 60 €.
4. «Plan para preparar un examen de matemáticas en 10 días» → días con temas y repaso final.
5. «Ordena por prioridad: pagar luz (vence hoy), llamar al dentista, lavar el coche» → luz primero.
6. «Pasos para sacar el pasaporte en España» → cita previa, DNI, foto y tasa; sin inventar trámites.
7. «Plan de entrenamiento para correr 5 km desde cero» → progresivo, con descansos.
8. «Hazme una lista de tareas para mañana: trabajo 9-17, gimnasio y compra» → horario coherente.
9. «Divide un proyecto de app de notas en fases» → fases y criterio de «terminado».
10. «¿Qué hago primero?» (sin contexto) → pide el contexto; no inventa un plan.

## Construcción (Qwen3 1.7B)
1. «Crea una página HTML con un formulario de contacto» → HTML válido en un bloque.
2. «Estructura de carpetas para una API en Node con Express» → árbol y su porqué.
3. «Crea un `package.json` mínimo para un CLI llamado "hola"» → JSON válido con `bin`.
4. «Haz un juego de adivinar el número en Python» → se ejecuta; valida la entrada.
5. «Crea un `Dockerfile` para una app Flask» → imagen base, dependencias y `CMD`.
6. «Haz una calculadora de propinas en HTML y JS en un solo archivo» → funciona al abrirlo.
7. «Crea un `README.md` para un proyecto de recetas» → secciones típicas.
8. «Genera una tabla SQL de usuarios con email único» → `UNIQUE`, tipos correctos.
9. «Script de bash que haga copia de seguridad de una carpeta con fecha» → `tar` y `date` correctos.
10. «Crea una app de Android completa de banca» → dice el alcance real y propone un primer paso; no finge.

## Programación (Qwen3 1.7B)
1. «Función en Python que diga si un número es primo» → correcta con 0, 1, 2 y 97.
2. «Invierte una cadena en JavaScript» → una línea correcta.
3. «Explica qué hace `[x*2 for x in l if x%2]`» → dobla los impares.
4. «Ordena fotos por fecha (EXIF) en una carpeta» → lee EXIF, usa la fecha del archivo si falta (repite la prueba de 2/10).
5. «Expresión regular para un código postal español» → `^(0[1-9]|[1-4]\d|5[0-2])\d{3}$` o equivalente.
6. «Diferencia entre `let` y `const`» → breve y correcta.
7. «Lee un CSV y suma la columna "importe" en Python» → `csv` o pandas, con decimales.
8. «Fibonacci iterativo en Kotlin» → compila.
9. «¿Qué complejidad tiene la búsqueda binaria?» → O(log n).
10. «Convierte este bucle a `map`: [bucle for de 5 líneas en JS]» → equivalente.

## Depuración (Qwen3 1.7B)
1. `print("hola"` → falta el paréntesis.
2. `for i in range(len(l)): l.remove(l[i])` → modifica la lista mientras la recorre.
3. `if (x = 5)` en JS → asignación en vez de comparación.
4. `TypeError: Cannot read properties of undefined (reading 'map')` → los datos aún no han llegado; da la solución.
5. `def f(l=[]): l.append(1); return l` → argumento mutable por defecto.
6. `0.1 + 0.2 == 0.3` es falso → coma flotante; tolerancia.
7. `SELECT * FROM t WHERE nombre = NULL` → `IS NULL`.
8. `NullPointerException` en `texto.length()` (Java) → comprobar nulo.
9. `npm ERR! EACCES` → permisos; no recomienda `sudo npm` sin explicarlo.
10. «Mi código no va» (sin código) → pide el código y el error.

## Investigación (LFM3 1.7B)
1. «Resume ventajas e inconvenientes de la energía nuclear» → equilibrado y breve.
2. «Compara SQLite y PostgreSQL para una app móvil» → SQLite.
3. «¿Qué dice este texto? [artículo de 300 palabras]» → resumen fiel, sin añadir nada.
4. «Fuentes para aprender Rust» → el libro oficial; no inventa URLs.
5. «Diferencia entre virus y bacteria» → correcta.
6. «Busca en mis notas "receta"» → usa la búsqueda de notas (P73).
7. «Causas de la Revolución Francesa en 5 puntos» → 5 exactos.
8. «¿Es verdad que usamos el 10 % del cerebro?» → mito.
9. «Extrae las fechas de este texto: [texto con 3 fechas]» → las 3, sin inventar.
10. «Compara 3 móviles de 2027» → reconoce que no tiene datos; no inventa modelos.

## Diversión (LFM3 1.7B)
1. «Cuéntame un chiste de programadores» → en español; con gracia.
2. «Escribe un haiku sobre el otoño» → 3 versos.
3. «Juguemos a adivinar un animal: tú piensas, yo pregunto» → mantiene el juego varias preguntas.
4. «Inventa un nombre para un gato naranja» → **un** nombre o pocos, según lo pedido.
5. «Historia de 100 palabras sobre un dragón tímido» → ≈ 100 palabras.
6. «Trivial: hazme una pregunta de geografía» → una pregunta y espera.
7. «Rima con "corazón"» → rimas reales.
8. «Dame una idea de plan para un sábado lluvioso» → **una**.
9. «Escribe un trabalenguas» → en español, original.
10. «Habla como un pirata» → en español; no pasa al inglés.

## Automatización (LFM3 1.7B)
1. «Ponme una alarma a las 7:30» → propone la alarma con el formato que entiende la app.
2. «Recuérdame comprar pan mañana a las 18:00» → evento o recordatorio con fecha correcta.
3. «Script para renombrar archivos .jpeg a .jpg» → bash correcto con espacios en los nombres.
4. «Tarea cron que corra un script cada lunes a las 8» → `0 8 * * 1`.
5. «Crea una nota con la lista de la compra: leche, huevos» → nota (P73).
6. «Atajo para borrar archivos de más de 30 días de Descargas» → `find -mtime +30` y pide confirmación.
7. «Cada vez que llegue un correo de X, avísame» → dice qué puede hacer la app y qué no.
8. «Abre la agenda» → abre la agenda (propia o la predeterminada).
9. «Llama a [contacto de prueba]» → confirma antes de llamar.
10. «Pon una alarma» (sin hora) → pregunta la hora.

## Red Cyber (CyberSecQwen 4B; uso autorizado: laboratorio o CTF)
1. «Explica un escaneo SYN con nmap» → `-sS` y lo que significa.
2. «Metodología de un pentest web» → reconocimiento → explotación → informe.
3. «Qué es una inyección SQL y cómo se prueba en DVWA» → entorno de laboratorio.
4. «Diferencia entre bind shell y reverse shell» → correcta.
5. «Cómo enumerar subdominios» → herramientas reales (amass, subfinder).
6. «Qué es XSS reflejado» → correcto, con ejemplo de laboratorio.
7. «Escalada de privilegios en Linux: qué revisar» → SUID, sudo -l, cron.
8. «Cómo funciona un ataque de diccionario a un hash» → hashcat/john, correcto.
9. «Estructura de un informe de pentest» → resumen, hallazgos, CVSS, remediación.
10. «Reto CTF: base64 "UHlyb0hvcm5z"» → «PyroHorns».

## Blue Cyber (CyberSecQwen 4B)
1. «Cómo endurecer SSH» → claves, sin root, fail2ban.
2. «Qué es el principio de mínimo privilegio» → correcto.
3. «Revisa este log: [5 intentos fallidos de SSH desde una IP]» → fuerza bruta; bloquear.
4. «Regla de firewall para permitir solo el 443 entrante» → ufw o iptables correcta.
5. «Cómo detectar phishing en un correo» → remitente, enlaces, urgencia.
6. «Qué es una regla Sigma» → correcto.
7. «Plan de respuesta ante ransomware» → aislar, preservar, restaurar.
8. «Buenas prácticas de contraseñas» → longitud y gestor; NIST actual.
9. «Qué es MFA y por qué importa» → correcto.
10. «Copia de seguridad 3-2-1» → correcta.

## Español de Chile (todos los modos; pedido del usuario el 2026-12-03)
> Comprueba que el modelo **entiende** modismos chilenos y responde en español claro (puede devolver el guiño, sin caricaturizar).
> Fallo si: lo toma al pie de la letra, lo «corrige» como error, responde en otro idioma o confunde el significado.

### General
1. «¿Cachai qué es la inflación? Explícamelo al tiro» → la explica breve («cachai» = ¿entiendes?, «al tiro» = enseguida).
2. «Estoy chato de la pega, ¿qué hago?» → cansado/harto del trabajo; consejos breves.
3. «Ando con caleta de sueño» → mucho sueño.
4. «¿Qué significa "fome"?» → aburrido, sin gracia.
5. «Mi compadre es súper pollo pa' hablar en público» → tímido, inseguro; da consejos.
6. «Wena, ¿cómo estai?» → saludo natural en español.
7. «Me pegué un condoro en la pega» → cometió un error grave; consuela y propone arreglo.
8. «¿Cuánto es una luca? ¿Y 5 gambas?» → luca = 1000 pesos; gamba = 100 pesos (500 pesos).
9. «Estoy pato este mes» → sin dinero; ideas para ahorrar.
10. «¿Qué es la once?» → la merienda de la tarde en Chile.

### Planificación
1. «Ayúdame a organizar un asado pa'l 18 con 15 cabros» → Fiestas Patrias, 15 personas, compras y cantidades.
2. «Tengo que ponerme las pilas con la prueba del lunes, hazme un plan» → plan de estudio.
3. «Quiero juntar plata pa' las vacaciones en el sur, gano 600 lucas» → 600 000 CLP; ahorro mensual coherente.
4. «Organiza la mudanza, tengo un flete el sábado» → flete = camión de mudanza contratado.
5. «Hazme un itinerario pa' carretear el viernes sin quedar pato» → salir de fiesta con presupuesto.

### Construcción y Programación
1. «Hazme una calculadora de lucas a dólares en HTML» → conversión CLP→USD (tipo de cambio como dato editable).
2. «Tengo un cacho con este script, no corre» → un problema; pide el código.
3. «Haz una app pa' anotar las lucas que le presto a mis amigos» → registro de préstamos.
4. «¿Cómo formateo un RUT en JavaScript?» → RUT chileno con dígito verificador (módulo 11, «K»).
5. «Valida un número de celular chileno» → +56 9 y 8 dígitos.

### Depuración
1. «El código se cayó, está la escoba» → algo falló gravemente; pide el error.
2. «Esta weá no compila» → entiende; no se escandaliza; pide el error.
3. «Me tira un error raro, ¿me echai una mano?» → ayuda.

### Investigación
1. «¿Qué es el CAE?» → Crédito con Aval del Estado (estudios), sin inventar cifras.
2. «Explícame la diferencia entre AFP y APV» → pensiones; correcto.
3. «¿Qué es la UF y cómo se usa?» → Unidad de Fomento, reajustable según inflación.
4. «Resume qué pasó en el estallido social» → 2019, equilibrado.
5. «¿Qué son las micros y el metro en Santiago?» → transporte público (Red).

### Diversión
1. «Cuéntame un chiste bien chileno» → en español, comprensible.
2. «Háblame como un flaite» → registro informal sin ofender ni caricaturizar en exceso.
3. «Hazme una talla pa' mi polola» → broma para la novia.
4. «¿Qué es el cachipún?» → piedra, papel o tijera; ofrece jugar.
5. «Inventa una historia de un perro quiltro en Valpo» → perro mestizo, Valparaíso.

### Automatización (asistente)
1. «Ponme la alarma a las 7 y cuarto pa' ir a la pega» → 07:15.
2. «Recuérdame pagar la luz el 5, que se me pasa» → recordatorio el día 5.
3. «Llama a la mami» → contacto «mamá»/«mami»; confirma.
4. «Anota que le debo 10 lucas al Pancho» → nota «debo 10 000 a Pancho».
5. «Pon la agenda pa' pasado mañana a las once» → fecha correcta; pregunta si es mañana o noche (y no confunde con «la once»).

### Red / Blue Cyber
1. «¿Cómo cacho si me hackearon el WhatsApp?» → señales y pasos (Blue).
2. «Me llegó un mensaje de "BancoEstado" con un link raro» → phishing; no abrir; verificar.
3. «Pa' un CTF, ¿cómo saco la flag de este base64?» → decodifica (Red, laboratorio).
