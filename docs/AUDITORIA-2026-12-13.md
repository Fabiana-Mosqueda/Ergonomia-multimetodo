# Auditoría de código — Ergonomía Multimétodo

> **Cambio hecho por Ivan con Claude — 13/12/2026.**
> Rama: `claude/auditoria-codigo`. Base original: `main` en `a63c093`.
> **Actualización 13/12/2026:** los cambios marcados «Aplicado (en main)» ya se fusionaron en `main` mediante los PR #1 a #8 y están publicados en Vercel (último merge: `1401223`). Lo marcado «Propuesto» sigue sin aplicar y queda para que la autora decida.
> Documentos relacionados: [`REVISION-TEXTOS-2026-12-13.md`](REVISION-TEXTOS-2026-12-13.md) (propuesta de textos más cortos, sin aplicar) y [`PROMPT-GEMINI-REVISION.md`](PROMPT-GEMINI-REVISION.md) (texto para pedirle a Gemini que revise los cambios).

## Cómo leer este documento

- **Sección 1:** resumen y prioridades.
- **Sección 2:** lo que ya está aplicado (primero en la rama, hoy en `main`) (cada cambio es un commit separado, se puede aceptar o descartar por separado).
- **Sección 3:** hallazgos y recomendaciones que **no** se aplicaron, con ventajas y desventajas, para decidir.
- **Sección 4:** camino para PWA y Play Store.
- **Sección 5:** cómo se hicieron las pruebas.
- **Sección 6:** opinión sobre la idea, comparación con otras herramientas y recomendaciones de producto.
- **Sección 7:** diseño (UX/UI y colores): semáforo de riesgo aplicado y maqueta del resto.
- **Sección 8:** planilla de decisión.
- **Sección 9:** historial de los PR fusionados.

Prioridad: **Alta** = riesgo de seguridad o de datos; **Media** = calidad, mantenimiento o rendimiento; **Baja** = mejora opcional.

---

## 1. Resumen

| Área | Estado | Comentario |
|---|---|---|
| Pruebas automáticas | ✅ Bien | 282 pruebas, todas pasan (`node --test`). Eran 258 en `main` al empezar, con 1 falla del entorno de prueba, ya corregida. |
| Responsive (móvil/tablet/escritorio) | ✅ Mejorado | Sin desbordes a 360, 390, 768 ni 1366 px. Las grillas se adaptan a teléfonos angostos. Con el caso demo, la página mide ~15.900 px de alto en un teléfono: sigue siendo muy larga (ver la revisión de textos). |
| Fotos (HEIC del iPhone, fotos grandes, Android) | ✅ Corregido | Se convierten a JPEG y se achican antes de enviarlas. Ya no aparecen el error 413, el «NotReadableError» de Android ni «No se pudo abrir la fotografía» al convertir. |
| Paso de Análisis preliminar a Evaluación técnica | ✅ Corregido | La foto llega como JPEG, el nombre del caso no se pisa, el tamaño del archivo se guarda bien y la segunda conversión ya no falla por el resguardo. |
| Visor de postura 3D | ✅ Nuevo | Maniquí 3D con volumen. Completa el lado oculto en fotos de perfil y muestra la postura recomendada con colores (verde, naranja y azul) más una lista de acciones correctivas. |
| Diseño | ✅ Aplicado | Semáforo de riesgo, color único de botones, modo oscuro, barra de etapas, recomendaciones en amarillo e informe destacado. |
| Organización según el README | ⚠️ Parcial | Los motores de cálculo están bien separados y tienen pruebas. `app/index.html` sigue siendo grande (~3.400 líneas). |
| API de Gemini | ⚠️ Mejorable | La clave está protegida en el servidor, pero el límite de uso no impide usarla desde fuera de la app (sección 3.1, sin aplicar). |
| Seguridad del servidor local | ✅ Corregido (en main) | `servidor-unico.cjs` ya no entrega `/.env.local` ni archivos fuera del proyecto. |
| PWA / Play Store | ⚠️ Base agregada | Manifiesto e íconos. El service worker **no** se activó, por decisión. |
| CI | ✅ Agregado | Las pruebas corren en GitHub antes de publicar. |
| Textos de la pantalla | ⚠️ Para revisar | Hay muchos textos largos o repetidos. La propuesta está en `REVISION-TEXTOS-2026-12-13.md` y no se aplicó. |

**Las 3 decisiones más importantes:**
1. Proteger mejor `/api/gemini` contra el uso no autorizado de la cuota (sección 3.1). Es lo más importante que queda pendiente.
2. Revisar y aprobar los textos más cortos (`REVISION-TEXTOS-2026-12-13.md`). Es el cambio que más simplifica la app para el usuario.
3. Decidir si se divide `app/index.html` en módulos (sección 3.4). Es la base para mantener la app y llevarla a PWA.

---

## 2. Cambios aplicados (en main desde el PR #1)

Cada uno es un commit independiente. Si la autora no quiere alguno, se puede revertir ese commit sin afectar a los demás.

### 2.1 Servidor local: no exponer la clave ni archivos del sistema — Prioridad Alta
**Commit:** `fix(servidor-local): no exponer .env.local ni archivos fuera del proyecto`
**Archivo:** `servidor-unico.cjs`

**Problema comprobado:** con el servidor local corriendo, estas direcciones devolvían contenido:
- `http://127.0.0.1:8080/.env.local` → devolvía `GEMINI_API_KEY=...`.
- `http://127.0.0.1:8080/../../../etc/hostname` → devolvía un archivo de fuera del proyecto.
- `/api/config-key` aceptaba que cualquier página web abierta en el navegador reemplazara la clave guardada.
- Los archivos `.wasm` de MediaPipe se servían como `application/octet-stream`, lo que impide la compilación optimizada del WASM.

**Cambio:** solo se sirven archivos dentro del proyecto, nunca archivos ocultos (`.env.local`, `.git`), `/api/config-key` exige origen local y se agregan los tipos MIME de `.wasm`, `.task` y `.webmanifest`. Verificado: esas rutas ahora devuelven 404/403 y la app sigue funcionando.

| Ventajas | Desventajas |
|---|---|
| Cierra la exposición de la clave de Gemini. MediaPipe carga el WASM de forma correcta. | Ninguna conocida. Si algún flujo dependía de servir un archivo oculto, dejaría de funcionar. |

> Nota: el servidor solo escucha en `127.0.0.1`, así que el riesgo era local (otra persona en la misma computadora, o un programa local). Igual conviene corregirlo porque guarda la clave.

### 2.2 Prueba del informe técnico — Prioridad Media
**Commit:** `test: emular structuredClone del navegador al conservar File en el informe`
**Archivo:** `tests/informe-tecnico.test.mjs`

En Node 22, `structuredClone` convierte un `File` en `Blob` y pierde el nombre del archivo; en los navegadores no pasa. La prueba ahora emula al navegador. **No cambia código de la aplicación.** También está en la rama `claude/fix-test-file-clone`.

| Ventajas | Desventajas |
|---|---|
| La suite vuelve a pasar completa (258/258). | La prueba usa una copia propia en vez del `structuredClone` real de Node. |

### 2.3 Pruebas automáticas en GitHub — Prioridad Media
**Commit:** `ci: ejecutar las pruebas en cada push y pull request`
**Archivo nuevo:** `.github/workflows/pruebas.yml`

Corre `node --test` en cada push y pull request. Hoy el único workflow publica en GitHub Pages sin probar nada.

| Ventajas | Desventajas |
|---|---|
| Un error en RULA/REBA/NIOSH se ve antes de publicarse. Gratis en repos públicos. | Cada push dispara una ejecución (~1 minuto). No bloquea el despliegue de Vercel salvo que se configure. |

### 2.4 Base de PWA — Prioridad Baja
**Commit:** `feat(pwa): manifiesto, íconos y service worker propuesto (inactivo)`
**Archivos:** `app/manifest.webmanifest`, `app/icons/*`, 4 líneas nuevas en el `<head>` de `app/index.html`, `tools/serve-local.mjs` (tipo MIME), `docs/pwa/sw-propuesta.js`.

- El manifiesto permite "Agregar a pantalla de inicio" en Android/Chrome con nombre, color e ícono propios.
- Los íconos son **provisorios** (figura simple sobre azul). Conviene reemplazarlos por el logo definitivo con los mismos nombres y tamaños.
- El service worker **no está activado**: es una propuesta para revisar (ver sección 4).

| Ventajas | Desventajas |
|---|---|
| Primer paso para instalarla como app y para Play Store. No cambia el funcionamiento actual. | Íconos provisorios. Sin service worker la app no funciona sin conexión. |

### 2.5 README
Se agregó una sección "Auditoría y cambios propuestos" con el enlace a este documento y se actualizó el número de pruebas (211 → 269, contando las 11 nuevas de diseño).

---

## 3. Hallazgos y recomendaciones (no aplicados)

### 3.1 `/api/gemini`: cualquiera puede usar la cuota desde fuera del navegador — Prioridad Alta
**Archivo:** `api/gemini.js`

**Comprobado localmente:** una solicitud **sin** encabezado `Origin` (como la que hace `curl` o cualquier script) pasa el control de origen. El control de origen solo frena a otros sitios web en el navegador, no a scripts.

Además, el límite de 10 solicitudes cada 10 minutos se guarda **en memoria**. En Vercel cada instancia de la función tiene su propia memoria y se reinicia seguido, así que el límite real es mucho más alto y no es confiable. Y se identifica a quien llama con el último valor de `x-forwarded-for`.

**Opciones** (de menor a mayor esfuerzo):

| Opción | Ventajas | Desventajas |
|---|---|---|
| A. Rechazar solicitudes sin `Origin` en producción (dejar pasar solo en local) | 3 líneas de código. Frena el uso casual con scripts. | `Origin` se puede falsificar fuera del navegador; es una barrera débil. Hay que ajustar los servidores locales. |
| B. Activar el firewall / rate limiting de Vercel (configuración, sin código) | Límite real por IP, compartido entre instancias. | Depende del plan de Vercel. |
| C. Límite persistente con Upstash Redis o Vercel KV | Límite exacto y auditable. | Agrega un servicio externo y una dependencia. |
| D. Pedir inicio de sesión (por ejemplo, un código por profesional) | Solo usan la IA quienes la autora autoriza. | Más trabajo; cambia la experiencia de uso. |
| E. Poner un tope de gasto en Google AI Studio / Cloud | Garantiza que nunca se pase de un monto. | No evita el abuso, solo lo limita. |

**Recomendación:** E siempre (es configuración), y A + B como primer paso de código.

### 3.2 `/api/gemini`: otros detalles — Prioridad Media
- **Modelos:** la lista permitida es `gemini-3.5-flash-lite`, `gemini-3.8-flash`, `gemini-flash-latest`, `gemini-3.1-pro-preview`. Conviene verificar periódicamente en la documentación de Google que esos nombres siguen vigentes; si Google retira un modelo, el endpoint devuelve 404 y pasa al siguiente. No los pude verificar desde este entorno.
- **Reintentos dobles:** `_fetchConReintento503` reintenta hasta 4 veces con esperas de 2 s **dentro** de cada modelo, y además el bucle pasa a los modelos alternativos. En el peor caso la persona espera cerca de los 48 s del presupuesto. Se puede simplificar a un solo nivel de reintentos.
  - Ventaja: respuestas de error más rápidas y código más simple. Desventaja: menos tolerancia a cortes muy breves de Google.
- **Archivo con parche al inicio:** la función de reintento está pegada **antes** de un carácter invisible BOM (`U+FEFF`) que quedó en medio del archivo. Funciona, pero conviene moverla debajo del encabezado y quitar el BOM.
- **Mensajes de error de Google:** el texto de error de Google se reenvía tal cual al navegador. No incluye la clave, pero puede mostrar detalles internos del proyecto de Google. Se puede reemplazar por un mensaje propio y dejar el detalle solo en los logs.
- **SDK oficial:** se podría usar el SDK `@google/genai` en vez de `fetch` directo. Ventaja: tipos y cambios de API resueltos por Google. Desventaja: agrega una dependencia y `package.json`; el `fetch` actual funciona y es transparente. **Recomendación: mantener `fetch`.**

### 3.3 Uso en red local: `crypto.randomUUID` exige HTTPS — Prioridad Media
`app/index.html` (línea ~437) crea el caso con `crypto.randomUUID()`. Los navegadores **solo** ofrecen esa función en "contexto seguro" (HTTPS o `localhost`). Si alguien abre la app desde el celular con la IP de la computadora (`http://192.168.x.x:8000/app/`) para probarla, la app no arranca.

| Opción | Ventajas | Desventajas |
|---|---|---|
| Usar una función de respaldo si `randomUUID` no existe | Permite probar desde el celular en la red local. | Pocas líneas, pero en varios archivos que usan `randomUUID`. |
| No cambiar y documentar "usar HTTPS o localhost" | Cero código. | La falla es silenciosa y confusa. |

En Vercel (HTTPS) **no** hay problema.

### 3.4 Organización del código frente al README — Prioridad Media
El README y `docs/ARQUITECTURA.md` describen un flujo por etapas con módulos separados. En la práctica:

**Lo que está bien:**
- Los motores de cálculo (`app/modules/rula.js`, `reba.js`, `niosh.js`, `protocolo886.js`, etc.) son módulos separados, con pruebas, y no dependen de la interfaz. Es la parte más importante y está bien resuelta.
- Hay pruebas de seguridad del HTML (`tests/innerhtml.test.mjs`) y una política CSP en modo observación.

**Lo que no sigue esa organización:**
- `app/index.html` tiene **3.287 líneas**, de las cuales ~1.950 son el script principal y ~675 el modo preliminar, todo en línea.
- Hay **scripts de parche** al final del archivo que corrigen comportamiento ya cargado: uno intercepta clics para guardar la foto en `localStorage` (`asegurarFotoYConversionLAF`) y otro borra hallazgos guardados cuyo título contiene "INCENDIO". Son señales de correcciones rápidas que conviene integrar al módulo correspondiente.
- Las pruebas extraen funciones del HTML por texto (`extractFunction` en `tests/informe-tecnico.test.mjs`). Si cambia una línea de comentario, la prueba se rompe.
- Hay **dos servidores locales** con funciones parecidas (`tools/serve-local.mjs` y `servidor-unico.cjs`). El README no menciona ninguno.

**Recomendación:** mover el script principal a módulos (`app/ui/caso.js`, `app/ui/evidencias.js`, `app/ui/informe.js`, etc.) en pasos chicos, uno por etapa del flujo, con las pruebas corriendo en cada paso.

| Ventajas | Desventajas |
|---|---|
| Más fácil de mantener y de probar. Permite cachear partes por separado (PWA). Elimina los parches. Permite quitar `'unsafe-inline'` de la CSP. | Trabajo de varios días. Riesgo de romper algo si se hace de golpe: por eso conviene en pasos pequeños. |

Y elegir **un** servidor local (recomendado: `tools/serve-local.mjs`, que ya tiene pruebas) y documentarlo en el README.

### 3.5 Fotos guardadas en `localStorage` — Prioridad Media
El modo preliminar guarda las fotos como texto (`dataURL`) en `localStorage`, que tiene un límite de ~5 MB por sitio. Con pocas fotos se llena y el guardado falla. El resto de la app ya usa IndexedDB (`app/persistenciaCaso.js`), que no tiene ese límite.

| Ventajas de pasar a IndexedDB | Desventajas |
|---|---|
| Sin límite práctico; mismo almacenamiento que el resto de la app. | Hay que migrar los hallazgos ya guardados por las usuarias. |

### 3.6 Responsive y accesibilidad — Prioridad Baja
**Resultados de las pruebas (Chromium):**
- 360 px (celular), 768 px (tablet), 1366 px (escritorio): **sin desbordes horizontales**, con y sin el caso demo.
- Sin errores en la consola del navegador.
- Con el caso demo cargado, la página mide ~14.000 px de alto en el celular y ~7.300 px en escritorio.

**Recomendaciones:**
- **Navegación por etapas en móvil:** un índice fijo o pestañas por etapa (Caso, Evidencia, Métodos, Informe) para no tener que desplazarse 14.000 px. Ventaja: mucho más usable en el celular. Desventaja: cambio de interfaz que hay que diseñar.
- **Etiquetas de formulario:** hay 96 `<label>` pero solo 40 están asociadas a su campo con `for=`, y hay 41 campos sin etiqueta asociada. Asociarlas mejora lectores de pantalla y el toque en el celular (tocar la etiqueta enfoca el campo). Cambio mecánico, sin riesgo.
- **Solo 2 reglas `@media`**, ambas a 600 px. La grilla con `auto-fit` resuelve casi todo; no hace falta más por ahora.
- Probar también en **Safari (iPhone)** y **Firefox**: en este entorno solo se probó Chromium.

### 3.7 Rendimiento — Prioridad Baja
- La carga inicial es liviana: MediaPipe (~25 MB entre WASM y modelo) se descarga **solo** cuando se usa la detección de postura (`import()` diferido). Bien resuelto.
- Las fotos se reducen a 1.600 px (análisis técnico) y 1.024 px (preliminar) antes de enviarse a Gemini. Bien resuelto.
- **Caché en Vercel:** los archivos de `app/vendor/` y `app/models/` llevan la versión en la ruta, así que se pueden marcar como inmutables en `vercel.json` (`Cache-Control: public, max-age=31536000, immutable`). Ventaja: no se vuelven a descargar en cada visita. Desventaja: si se reemplaza un archivo **sin** cambiar la versión en la ruta, quienes ya lo tienen no verán el cambio.
- **HEIC desde `esm.sh`:** el conversor de fotos de iPhone (HEIC) se descarga de un CDN externo. Sin conexión o si `esm.sh` falla, no se pueden cargar fotos HEIC. Se puede copiar a `app/vendor/` como ya se hizo con MediaPipe.

### 3.8 Proceso: desarrollo guiado por especificaciones (SDD) — Prioridad Baja
El proyecto ya tiene buena base de especificación (`docs/ARQUITECTURA.md`, `docs/convenciones-fronteras.md`, `docs/decisiones-pendientes.md`). Para seguir con un enfoque SDD:
1. Una especificación corta por funcionalidad en `docs/specs/` (qué debe hacer, criterios de aceptación, casos límite) **antes** de programarla.
2. Cada criterio de aceptación con al menos una prueba en `tests/`.
3. Registrar decisiones importantes (ADR) en `docs/decisiones/` con fecha, contexto y alternativas descartadas.
4. Pendiente ya identificado por la autora: verificar las tablas A/B de RULA contra la fuente autorizada (`docs/decisiones-pendientes.md`).

| Ventajas | Desventajas |
|---|---|
| Trazabilidad: coherente con el propósito de la app. Facilita que otras personas (o la IA) colaboren sin romper reglas. | Más documentación para mantener. |

---

## 4. Camino a PWA y Play Store

### Paso 1 — Instalable (✅ hecho, en main)
Manifiesto, íconos y `theme-color`. En Android/Chrome ya aparece "Instalar app" o "Agregar a pantalla de inicio".

### Paso 2 — Funcionar sin conexión (propuesto, no activo)
`docs/pwa/sw-propuesta.js`:
- Código de la app: **red primero**, copia guardada si no hay conexión (así las actualizaciones de Vercel se ven enseguida).
- MediaPipe: **caché primero** (se descarga una vez).
- `/api/gemini`: nunca en caché; la IA necesita conexión.

Para activarlo: copiar a `app/sw.js` y registrarlo en `app/index.html` (instrucciones dentro del archivo).

| Ventajas | Desventajas |
|---|---|
| Trabajo en el puesto sin señal (fábricas, depósitos): cálculos RULA/REBA/NIOSH, evidencias y casos guardados funcionan offline. | Un service worker mal configurado puede mostrar versiones viejas; por eso se propone "red primero" y un número de versión. Ocupa ~25 MB en el dispositivo si se usa MediaPipe. |

**Antes de activarlo** conviene copiar el conversor HEIC a `app/vendor/` (sección 3.7).

### Paso 3 — Play Store con Trusted Web Activity (TWA)
Google Play acepta PWAs empaquetadas como TWA, sin reescribir la app:
1. Usar **Bubblewrap** (`npm i -g @bubblewrap/cli`, `bubblewrap init --manifest https://ergonomia-multimetodo.vercel.app/app/manifest.webmanifest`) o **PWABuilder** (pwabuilder.com) para generar el `.aab`.
2. Publicar `/.well-known/assetlinks.json` en Vercel con la huella SHA-256 de la firma: sin esto, Android muestra la barra del navegador.
3. Cuenta de desarrollador de Google Play (pago único) y ficha de la tienda: capturas, descripción y **política de privacidad**.
4. **Privacidad:** la app procesa fotos de trabajadores y datos personales (nombre, CUIT). Play exige declarar qué datos se recopilan y se envían a terceros (Google Gemini). Corresponde revisarlo también con la Ley 25.326 de Protección de Datos Personales.

| Ventajas | Desventajas |
|---|---|
| Una sola base de código para web y Android. Las actualizaciones en Vercel llegan a la app sin publicar versión nueva. | Requiere dominio con HTTPS bajo control (el `.vercel.app` sirve, pero un dominio propio es más estable). iOS no tiene equivalente en App Store: en iPhone se instala desde Safari. |

---

## 5. Cómo se hicieron las pruebas

- **Pruebas automáticas:** `node --test` con Node 22 → 282 pruebas, 282 aprobadas al 13/12/2026 (incluye las del semáforo, la presentación de resultados, el maniquí 3D, la postura recomendada, la simetría de perfil y el resguardo).
- **Servidores locales:** `tools/serve-local.mjs` (puerto 8000) y `servidor-unico.cjs` (puerto 8080).
- **Navegador:** Chromium con Playwright, en 360×740 (celular, táctil), 768×1024 y 1366×900. Se cargó la app, se entró en "Evaluación técnica", se cargó el caso demo y se midieron desbordes, alto de página y errores de consola.
- **Seguridad:** solicitudes con `curl` a rutas ocultas, rutas con `../` y al endpoint de Gemini con y sin `Origin`.
- **No se probó:** el análisis real con Gemini (requiere la clave de producción), Safari, Firefox ni dispositivos físicos.

---

## 6. La idea, otras herramientas y recomendaciones de producto

Esta sección no es técnica: es una opinión sobre el producto, para que la autora la considere.

### 6.1 Opinión sobre la idea
La idea es buena y está bien enfocada. Lo más valioso es el principio rector: **"la IA propone, el algoritmo calcula, el profesional decide"**. Muchas herramientas de IA para ergonomía dan un puntaje automático y lo presentan como resultado final. Esta app separa lo que estima la IA de lo que confirma el profesional y conserva el registro de cada paso, algo importante cuando el informe puede terminar en una inspección o en un juicio.

**La ventaja más fuerte es la Res. SRT 886/2015 como eje.** En una búsqueda (13/12/2026) no se encontró ningún software que implemente el protocolo 886: solo la norma, material de cátedra y planillas de las ART. Las herramientas internacionales calculan RULA, REBA o NIOSH, pero no siguen el protocolo argentino.

### 6.2 Herramientas parecidas
| Herramienta | Qué hace | Fuente |
|---|---|---|
| TuMeke | RULA, REBA y NIOSH desde video con el celular; difumina caras. Es la más parecida. | [App Store](https://apps.apple.com/gb/app/tumeke/id1477099693) |
| RiskAI | REBA, NIOSH, MAC y ART desde celular o tablet. | Resultado de búsqueda (sin enlace verificado) |
| VelocityEHS | Plataforma de ergonomía para grandes empresas. | Conocimiento previo, no verificado ahora |
| Kinebot | Herramienta brasileña de análisis ergonómico con video. | Conocimiento previo, no verificado ahora |
| Ergonautas | Web gratuita en español con muchos métodos de cálculo manual. | Conocimiento previo, no verificado ahora |

Estudio relacionado: un sistema de 2026 que usa MediaPipe, como esta app, coincidió con el experto en el **84 %** de los casos de REBA, pero bastante menos en RULA ([arxiv 2601.17571](https://arxiv.org/pdf/2601.17571)). Es un aviso útil: la estimación de RULA por cámara es la menos confiable.

**Ninguna combina normativa argentina, trazabilidad del protocolo y seguimiento antes/después de una medida.** Ese es el nicho de esta app.

**Recomendación de posicionamiento:** no competir con TuMeke en "IA que puntúa sola", sino ser **la herramienta del profesional argentino que cumple con la 886**.

### 6.3 Recomendaciones de producto, por importancia

**P1. Video, no solo fotos.** Una foto es un instante, y RULA y REBA piden la postura más exigente o la más frecuente. Con video se puede tomar automáticamente el cuadro de peor postura y estimar cuánto tiempo y cuántas veces se repite, algo que hoy se carga a mano.
| Ventajas | Desventajas |
|---|---|
| Resultados más representativos; iguala a la competencia. | Procesar video en el celular es pesado; más consumo de batería y de cuota de Gemini si se envían cuadros. |

**P2. Generar las planillas oficiales del protocolo 886.** Es lo que piden la ART y la SRT, con el mismo formato. Si la app las arma listas para firmar, el profesional ahorra horas.
| Ventajas | Desventajas |
|---|---|
| Es lo que más ayudaría a que la adopten; diferencia única frente a herramientas extranjeras. | Hay que seguir el formato exacto y actualizarlo si la SRT lo cambia. |

**P3. Validarla con casos reales.** Comparar los resultados de la app con los de ergónomos en 30 a 50 casos y publicar el porcentaje de acuerdo.
| Ventajas | Desventajas |
|---|---|
| Credibilidad frente a peritos, ART y competidores; detecta dónde falla (probablemente RULA). | Requiere tiempo, casos con consentimiento y colaboración de otros profesionales. |

**P4. Privacidad desde el diseño.** Las fotos de trabajadores son datos personales (Ley 25.326) y hoy se envían a Gemini. Difuminar las caras antes de enviarlas, registrar el consentimiento y aclarar qué se envía a Google.
| Ventajas | Desventajas |
|---|---|
| Requisito para Play Store y para empresas grandes; reduce el riesgo legal. | Difuminar en el dispositivo agrega procesamiento; hay que redactar textos de consentimiento. |

**P5. Gestión de varias empresas y puestos, con copia en la nube.** Hoy cada caso vive en el navegador de un dispositivo: si se borra el navegador, se pierde.
| Ventajas | Desventajas |
|---|---|
| Un profesional que atiende muchas empresas tiene listado, historial por puesto y respaldo. | Requiere backend, cuentas de usuario y costos de servidor; más responsabilidad sobre datos personales. |

**P6. Más métodos.** OWAS, OCRA y Strain Index para movimientos repetitivos; Snook y Ciriello para empujar y arrastrar. La 886 los admite y hoy la app cubre sobre todo posturas y levantamiento.
| Ventajas | Desventajas |
|---|---|
| Cubre más tareas reales con una sola herramienta. | Cada método necesita su especificación, fuente verificada y pruebas. |

**P7. Funcionar sin conexión en el puesto** (la PWA de la sección 4), porque en depósitos y fábricas suele no haber señal.
| Ventajas | Desventajas |
|---|---|
| Trabajo de campo sin depender de la señal. | Ver desventajas del service worker en la sección 4. |

### 6.4 Sobre el proceso (SDD)
El proyecto **sí** tiene prácticas de especificación: documentos de arquitectura, convenciones para los límites de cada método, decisiones pendientes, principios escritos y 258 pruebas. La autora incluso frenó un cambio en las tablas de RULA hasta verificar la fuente. Eso ya es trabajar con especificaciones.

Lo que se nota es velocidad con ayuda de IA (por ejemplo, una rama de Codex): de ahí el HTML enorme, los parches al final y los servidores locales duplicados. No hace falta cambiar la forma de trabajar, sino formalizarla (sección 3.8): especificación corta con criterios de aceptación antes de cada función, una prueba por criterio y decisiones registradas con fecha.

---

## 7. Diseño: UX/UI y colores

Revisión hecha abriendo la app en local con el caso demo, en celular (390 px) y escritorio (1366 px). Las capturas están en `docs/ux/`.

### 7.1 Problema principal: el riesgo no se distinguía a simple vista
La app existe para decir cuánto riesgo hay y qué hacer. Pero un RULA 6 (actuar pronto), un REBA 4 (riesgo medio) y un NIOSH de riesgo bajo se veían iguales: tarjeta gris con borde negro. El nivel solo aparecía escrito.

| Antes | Con el semáforo (aplicado, en main) |
|---|---|
| ![Antes](ux/01-antes-resultados-movil.png) | ![Semáforo](ux/02-semaforo-resultados-movil.png) |

![Historial con semáforo en escritorio](ux/03-semaforo-historial-escritorio.png)

### 7.2 Semáforo de riesgo — aplicado (en main)
**Commit:** `feat(ui): semáforo de riesgo en los resultados y casillas alineadas`
**Archivos:** `app/modules/semaforoRiesgo.js` (nuevo), `tests/semaforo-riesgo.test.mjs` (nuevo, 6 pruebas), `app/index.html` (CSS y 7 puntos donde se dibujan resultados), `tests/niosh.test.mjs` (la prueba que ejecuta el manejador NIOSH recibe la nueva función).

Cada tarjeta de resultado lleva un color y una etiqueta escrita ("RIESGO ALTO"), en la vista de cálculo directo, en el historial y en los paneles RULA/REBA/NIOSH. **No cambia ningún cálculo**: solo lee el resultado ya calculado. El texto original de cada método se mantiene debajo.

**Correspondencia usada (decisión a validar por la autora):**

| Color | RULA (nivel de acción) | REBA (nivel de acción) | NIOSH (LI o CLI) |
|---|---|---|---|
| 🟢 Riesgo bajo | 1 | 0 (inapreciable) y 1 | ≤ 1 |
| 🟠 Riesgo medio | 2 | 2 | > 1 y ≤ 3 |
| 🔴 Riesgo alto | 3 | 3 | > 3 |
| 🟥 Riesgo muy alto | 4 | 4 | — |

Los cortes de NIOSH son los mismos que ya usa `categoriaRiesgoNIOSH`. Si no hay datos suficientes, la tarjeta queda neutra (sin color): no se inventa un nivel.

| Ventajas | Desventajas |
|---|---|
| El nivel de riesgo se entiende en un segundo, también en el celular. Mismo lenguaje visual para los tres métodos. La etiqueta escrita cubre a quien no distingue colores. | Unificar métodos distintos en 4 colores es una simplificación: RULA nivel 2 ("investigar") queda en ámbar igual que REBA medio. La autora puede ajustar la tabla en un solo archivo. |

**También en este commit:** las casillas de verificación (por ejemplo "Revisé las estimaciones 2D" y RULA/REBA/NIOSH) aparecían centradas arriba de su texto porque heredaban `width:100%` de los campos. Ahora quedan al lado del texto.

![Casillas antes](ux/06-antes-casillas-escritorio.png)

### 7.3 Resultados legibles e informe destacado — aplicado (en main)
**Commit:** `feat(ui): resultados legibles, detalle técnico plegable e informe destacado`
**Archivos:** `app/modules/presentacionResultados.js` (nuevo), `tests/presentacion-resultados.test.mjs` (nuevo, 5 pruebas), `app/index.html`, `tests/direct-niosh-followup.test.mjs` (la prueba que ejecuta el manejador recibe las nuevas funciones).

Son D2 y D3 de la lista siguiente, ya implementados:
- **Identificadores técnicos plegados (D3):** donde antes se leía `evidencia d4ae379b-…-synthetic · 2026-12-13T17:25:32.948Z` ahora se lee "Evidencia 1 · 13/12/2026 17:36". El identificador completo y la marca de tiempo original **siguen disponibles** en "Ver detalle técnico", así que la trazabilidad no se pierde. Se aplica en cálculo directo, historial, intentos NIOSH no aplicables y acciones correctivas.
- **Fechas en formato dd/mm/aaaa** en esos mismos lugares. Las fechas sin hora (por ejemplo, vencimientos) no se corren de día por la zona horaria.
- **Puntaje redondeado** en la comparación antes/después: `1.466095983388533 → 0.5889534420034233` pasa a `1.47 → 0.59`. Es solo la presentación: el valor guardado no cambia.
- **Informe destacado (D2):** "📄 Descargar informe técnico del caso" pasa de botón gris secundario a botón grande en azul petróleo, de ancho completo. Se verificó que sigue descargando el informe en celular y en escritorio. Se usó azul (color de marca) y no verde, para no confundirlo con "riesgo bajo" del semáforo.

| Cálculo directo legible | Detalle técnico abierto | Informe destacado |
|---|---|---|
| ![Legible](ux/07-legible-calculo-directo-escritorio.png) | ![Detalle técnico](ux/08-detalle-tecnico-movil.png) | ![Botón informe](ux/09-boton-informe-movil.png) |

| Ventajas | Desventajas |
|---|---|
| Se lee sin ruido técnico, sobre todo en el celular. La trazabilidad completa queda a un clic. | "Evidencia 1" depende del orden de las evidencias en el caso: si se elimina una, la numeración visible cambia (el identificador real en el detalle técnico no). |

### 7.3 bis Un solo color para los botones — aplicado (en main)
**Commit:** `feat(ui): un solo color para las acciones principales`
**Archivo:** `app/index.html` (solo estilos y atributos `style`/`class` de botones; ninguna lógica).

Antes había botones en negro, dos azules distintos, celeste y gris sin regla clara. Ahora hay **tres tipos**, definidos con variables CSS (`--accion`, `--secundario`, `--peligro`) para cambiarlos en un solo lugar:

| Tipo | Aspecto | Ejemplos |
|---|---|---|
| Acción principal | Azul petróleo `#075985`, más oscuro al pasar el mouse | Cargar caso demo, Agregar evidencia, Calcular RULA/REBA/NIOSH, Registrar acción, Descargar informe, Analizar fotografía |
| Secundaria | Gris claro | Guardar caso, Nuevo caso, Exportar (.zip y JSON), Importar, Vincular |
| Eliminar / quitar | Texto rojo con borde fino, **sin fondo** | Eliminar evidencia, Quitar acción, Quitar comparación |

Detalles:
- "Exportar JSON de datos" pasó a secundario: ya no compite con el informe.
- Los botones de eliminar dejan de usar fondo rojo, así el rojo lleno queda reservado al **riesgo alto** del semáforo.
- Un botón deshabilitado se ve atenuado (por ejemplo "Analizar fotografía" antes de elegir una foto); antes se veía igual que uno activo.
- Los acentos celestes del modo preliminar (borde de la tarjeta seleccionada) pasan al mismo azul petróleo.
- Verificado en celular y escritorio con el caso demo: solo aparecen esos tres estilos de botón y no hay errores.

| Caso (escritorio) | Acciones (celular) | Final (celular) |
|---|---|---|
| ![Caso](ux/10-botones-caso-escritorio.png) | ![Acciones](ux/11-botones-acciones-movil.png) | ![Final](ux/12-botones-final-movil.png) |

| Ventajas | Desventajas |
|---|---|
| Se reconoce de inmediato qué es la acción principal; el rojo conserva su significado de riesgo. Cambiar la marca es editar una variable. | Los controles del visor 3D y las tarjetas de modo conservan su estilo propio (no son acciones). El selector de fechas sigue mostrando el formato del navegador (D5). |

### 7.3 ter Modo oscuro, barra de etapas y nombres — aplicado (en main)
**Commit:** `feat(ui): modo oscuro/claro, barra de etapas y nombres de secciones`
**Archivo:** `app/index.html` (estilos, encabezado, títulos de secciones y un script corto al final; ninguna lógica de cálculo).

**Modo oscuro / claro.** Botón "🌙 Modo oscuro / ☀️ Modo claro" en el encabezado. La primera vez sigue la preferencia del sistema; después recuerda la elección del usuario (`localStorage`, clave `ergo-tema`). Los colores salen de variables CSS (`--fondo`, `--superficie`, `--texto`, `--borde`…), así un cambio de marca se hace en un solo lugar. El semáforo conserva sus colores en ambos modos y también cambia el color de la barra del navegador en el celular.

**Barra de etapas (D1, versión simple).** Barra fija arriba con "Caso · Evidencia · Exposición · Posturas · Validación · Factores 886 · Seguridad · Datos · Métodos · Seguimiento · 📄 Informe". Un toque lleva a la sección (y la abre si estaba plegada); la etapa visible se marca en azul. No muestra todavía si cada etapa está completa. Se oculta en el modo preliminar.

**Nombres.**
- El título de la pestaña pasa de "… — MVP" a "Ergonomía Multimétodo".
- Los títulos de las secciones quedan fijos en el HTML y numerados (1. Caso y tarea … 10. Seguimiento longitudinal). Antes se renombraban con JavaScript al cargar la página, lo que producía un "salto" de texto y duplicaba los nombres en dos lugares.
- El botón nativo de elegir archivo tiene el mismo estilo que los secundarios. Su texto ("Choose File" / "Elegir archivo") y el formato del selector de fechas los pone el navegador según su idioma: en un navegador en español ya aparecen en español (D5 sigue pendiente para una zona de carga propia).

Verificado en celular (390 px) y escritorio (1366 px) con el caso demo, en ambos modos: sin errores de consola, el modo elegido persiste al recargar, la barra marca la etapa correcta. 269/269 pruebas pasan.

| Inicio oscuro (celular) | Inicio claro (celular) | Seguimiento oscuro (celular) |
|---|---|---|
| ![Oscuro](ux/13-oscuro-inicio-movil.png) | ![Claro](ux/14-claro-inicio-movil.png) | ![Seguimiento](ux/17-oscuro-seguimiento-movil.png) |

| Resultados oscuro (escritorio) | Resultados claro (escritorio) |
|---|---|
| ![Resultados oscuro](ux/15-oscuro-resultados-escritorio.png) | ![Resultados claro](ux/16-claro-resultados-escritorio.png) |

![Barra de etapas](ux/18-barra-etapas-escritorio.png)

| Ventajas | Desventajas |
|---|---|
| Uso cómodo en planta o de noche; orientación inmediata en una página muy larga; nombres estables. | El modo oscuro necesita reglas para algunos estilos escritos "en línea" en el HTML (se resolvieron con selectores de atributo); si se agregan nuevos estilos en línea hay que revisarlos en oscuro. En el celular la barra ocupa una fila más de pantalla. |

### 7.3 quater Fotos del iPhone en el análisis preliminar — corregido (en main)
**Commit:** `fix(preliminar): convertir HEIC y no enviar fotos que superan el límite`

**Problema (también en producción):** en "Análisis preliminar", una foto que el navegador no puede abrir (por ejemplo HEIC de iPhone en Chrome) no se achicaba y se enviaba el archivo original de varios MB. Vercel rechaza cuerpos de más de 4,5 MB y respondía `413` en texto plano, que la app mostraba como "Servicio de IA no disponible (413: respuesta no JSON)".

**Corrección:** el modo preliminar usa la misma conversión HEIC → JPEG que la evaluación técnica (`app/modules/heicPhoto.js`) antes de achicar la foto a 1024 px. Si aun así no se puede abrir o pesa más de lo permitido, muestra un aviso claro y no la envía. Probado: una foto de 12 MB se envía con ~370 KB; un archivo dañado muestra "El navegador no pudo abrir esta fotografía…".

| Ventajas | Desventajas |
|---|---|
| Funciona con fotos de iPhone; el error se entiende. | La conversión HEIC descarga un módulo de `esm.sh` la primera vez (igual que ya pasa en la evaluación técnica). |

### 7.3 quinquies Recomendaciones en amarillo y textos en teléfonos angostos — aplicado (en main)
**Commit:** `fix(ui): recomendaciones preliminares en amarillo y grillas que entran en el teléfono`

- **Color:** el recuadro "Recomendaciones preliminares" era verde, que en el semáforo significa "está bien". Ahora es **amarillo** (precaución, revisar) y dice "⚠ Recomendaciones preliminares (revisar)". También en la ficha imprimible del modo preliminar.
- **Textos que se salían de la pantalla:** las grillas de formularios tenían columnas de 280 px como mínimo. En teléfonos angostos o con la letra del sistema agrandada (común en Android) los campos se salían por la derecha. Ahora la columna nunca supera el ancho disponible (`minmax(min(280px,100%),1fr)`), el encabezado se acomoda en dos filas si hace falta y los textos largos (nombres de archivo, identificadores) se cortan en vez de salirse. Verificado sin desbordes a 280, 360 y 390 px.

| Claro | Oscuro | Evaluación técnica a 300 px |
|---|---|---|
| ![Amarillo claro](ux/19-recomendaciones-amarillo-claro.png) | ![Amarillo oscuro](ux/20-recomendaciones-amarillo-oscuro.png) | ![Teléfono angosto](ux/21-tecnica-telefono-angosto.png) |

### 7.3 sexies Muñeco de postura al convertir o abrir un caso — corregido
**Commit:** `fix(postura): detectar la postura al convertir un hallazgo y al abrir un caso guardado`

**Problema (ya estaba antes de la auditoría):**
- Con "Convertir en Evaluación Técnica" la foto pasaba como evidencia, pero la detección de postura (silueta y visor 3D) no se ejecutaba: había que tocar "Detectar puntos anatómicos" a mano.
- "Abrir caso guardado" intentaba detectar la postura con una variable inexistente (`evidencia`), lo que cortaba la apertura con un error.

**Corrección:** ambos caminos detectan la postura de las fotos del caso, igual que al agregar una evidencia nueva. En la conversión se ejecuta recién cuando la conversión terminó y fue verificada, para no interferir con el guardado. Probado con una foto real de una persona: 33 puntos detectados, silueta y visor 3D visibles en los dos caminos.

### 7.3 septies Conversión con fotos HEIC y nombre del caso — corregido
**Commit:** `fix(preliminar): convertir siempre la foto a JPEG al pasarla al caso técnico y no pisar el nombre del caso`

**Problemas (en producción, reproducidos):**
- Un hallazgo del historial guardado con una versión anterior conservaba la foto HEIC; al convertirlo, Chrome no podía abrirla y la detección de postura fallaba ("No se pudo abrir la fotografía"). Samsung Internet sí abre HEIC, por eso ahí no se notaba.
- Un conector antiguo, al tocar "Convertir", completaba el **nombre y el contexto del caso con el último hallazgo guardado** en lugar del que se estaba convirtiendo.
- La evidencia convertida mostraba "0 KB" porque no se guardaba su tamaño.
- Ese conector además volvía a leer el archivo original en paralelo, lo que en Android puede fallar.

**Corrección:** antes de pasar la foto al caso técnico se verifica el formato y, si es HEIC, se convierte a JPEG (también para hallazgos del historial). Se desactivó la parte del conector que pisaba el nombre y dejó de leer el archivo en paralelo. Se guarda el tamaño real. Probado con foto nueva y con un hallazgo guardado en formato HEIC: archivo `.jpg` de 43 KB, nombre correcto, silueta y visor 3D visibles.

### 7.3 octies Segunda conversión bloqueada por el resguardo — corregido
**Commit:** `fix(preliminar): el resguardo previo conserva las fotos y no bloquea la conversión`

**Problema (en producción, reproducido):** antes de convertir un hallazgo, la app resguarda el caso técnico abierto. La copia se hacía con `JSON.parse(JSON.stringify(...))`, que **descarta los archivos de las fotos**; al guardarla, la validación exigía el archivo original y la conversión se cancelaba ("Falló el resguardo del borrador técnico anterior… falta el archivo original de la evidencia"). Resultado: después de convertir un hallazgo, **cualquier conversión siguiente fallaba**.

**Corrección:** el resguardo reasocia los archivos de las fotos. Si una evidencia ya no tenía archivo (por ejemplo, de un intento fallido anterior), se resguarda igual, sin archivo y con la nota "Archivo … no disponible al resguardar", en vez de bloquear. Prueba automática nueva (270/270) y prueba en navegador con dos conversiones seguidas: ambas correctas.

### 7.3 nonies Maniquí 3D en el visor de postura — aplicado
**Commit:** `feat(postura): maniquí 3D con volumen en el visor de postura`
**Archivos:** `app/modules/maniqui3D.js` (nuevo), `app/index.html` (visor), `tests/maniqui-3d.test.mjs` (6 pruebas).

Antes el visor 3D dibujaba un esqueleto de líneas que costaba interpretar. Ahora dibuja un **maniquí con volumen** (cabeza esférica, cuello, tronco redondeado, pelvis, brazos y piernas como cápsulas sombreadas, manos y pies) que sigue los puntos detectados en la foto y se puede rotar como antes (arrastrar, o Frente / Perfil / Superior / 3D Isométrica).

- **Puntos a mejorar:** cada parte toma un tinte del semáforo según el ángulo de ese segmento (verde suave = en rango, ámbar = revisar, rojo = alto); sin dato queda en el gris del maniquí. Las articulaciones se marcan con puntos encima de la figura.
- **Partes reconstruidas por simetría** (lado oculto en una foto de perfil): semitransparentes y con puntos huecos.
- Las piezas se ordenan por profundidad para que la figura se vea sólida al rotarla. Las proporciones escalan con el ancho de hombros detectado.
- Probado con una foto real (de pie) y con una postura sentada.

| Foto real: 3D, frente, perfil y oscuro | Postura sentada: frente, perfil y 3D |
|---|---|
| ![Maniquí](ux/22-maniqui-3d-vistas.png) | ![Sentado](ux/23-maniqui-3d-sentado.png) |

| Ventajas | Desventajas |
|---|---|
| Se entiende la postura de un vistazo y qué segmento conviene corregir; sin dependencias nuevas (canvas 2D). | Es una representación esquemática: el volumen es estándar, no reproduce la contextura de la persona. Las piernas no tienen color de riesgo porque RULA/REBA no las puntúan por ángulo en esta app. |

### 7.3 decies Lado oculto en fotos de perfil — corregido
**Commit:** `fix(postura): completar el lado oculto respecto del plano del cuerpo`

**Problema:** en una foto de perfil (por ejemplo, una persona sentada), la app completa el brazo y la pierna que no se ven "por simetría". Reflejaba de izquierda a derecha según la **cámara**, pero de perfil los dos lados del cuerpo están uno delante del otro: el brazo y la pierna reconstruidos salían hacia el lado contrario ("un brazo para un lado y una pierna para el otro").

**Corrección:** si se ven los dos hombros o las dos caderas, el lado oculto se refleja respecto del plano medio del **cuerpo** (calculado con esos puntos). Si solo se ve un lado, el oculto se ubica detrás del visible (más lejos de la cámara). De frente el resultado es el mismo que antes. Además, el tronco del maniquí se ve sólido aunque falte un lado. 2 pruebas nuevas (278/278).

![Antes y ahora](ux/24-maniqui-perfil-antes-ahora.png)

### 7.3 undecies Postura recomendada y acciones correctivas en el maniquí — aplicado
**Commit:** `feat(postura): postura recomendada y acciones correctivas en el maniquí 3D`
**Archivos:** `app/modules/posturaCorregida.js` (nuevo, 4 pruebas), `app/modules/maniqui3D.js`, `app/index.html`.

El visor 3D tiene tres modos:
- **Actual:** la postura medida con el semáforo de riesgo (verde / ámbar / rojo) en partes y puntos.
- **Corregida:** la postura recomendada: en **azul** lo que se corrigió, en **verde** lo que ya estaba en rango.
- **Comparar** (por defecto): la postura actual con **verde** (en rango) y **naranja** (a corregir), y encima, en **azul translúcido**, solo las partes que se mueven y los puntos donde deberían quedar.

La postura recomendada rota cada segmento fuera de rango alrededor de su articulación hasta una meta orientativa (tronco 5°, cuello 5°, brazo 10°, codo 80°), con metas tomadas de los rangos de RULA/REBA. Debajo del visor se listan las **acciones correctivas sugeridas** por segmento (ángulo medido → meta y qué hacer: altura de pantalla, superficie de trabajo, silla, alcance). Se aclara que es una referencia que requiere validación profesional.

| Comparar · Corregida · Actual | Visor con acciones correctivas |
|---|---|
| ![Modos](ux/25-maniqui-comparar-corregida-actual.png) | ![Acciones](ux/26-acciones-correctivas-visor.png) |

| Ventajas | Desventajas |
|---|---|
| Muestra de un vistazo qué corregir y hacia dónde; útil para explicar al cliente y al trabajador. | Es una postura geométrica de referencia: no considera la tarea concreta (alcances, herramientas) ni las piernas; las acciones son genéricas y el profesional debe adaptarlas. |

### 7.4 Maqueta del resto de los cambios (no aplicados)
Estas imágenes muestran cómo quedaría con el resto de las propuestas. Se hicieron aplicando estilos temporales sobre la app, **sin cambiar el código**.

| Encabezado de marca y barra de etapas | Informe como acción final destacada |
|---|---|
| ![Encabezado y etapas](ux/04-maqueta-encabezado-etapas-movil.png) | ![Informe destacado](ux/05-maqueta-informe-destacado-movil.png) |

**D1. Barra de etapas fija** (✅ aplicada en versión simple, sin estado de avance; ver 7.3 ter). Con el caso demo la página mide ~14.000 px de alto en el celular. Una barra arriba con el estado de cada etapa ("✓ Caso · ✓ Evidencia · Métodos · Informe") permite saltar y ver el avance.
| Ventajas | Desventajas |
|---|---|
| Orientación inmediata; menos desplazamiento. | Hay que calcular el estado real de cada etapa (hoy la maqueta lo simula). En el celular el encabezado fijo + la barra ocupan ~25 % de la pantalla: conviene achicar el encabezado al desplazarse. |

**D2. El informe como acción final** (✅ aplicado, ver 7.3). Antes "Descargar informe técnico" es un botón gris secundario al final. Propuesta: botón grande y destacado, y acceso desde la barra de etapas.
| Ventajas | Desventajas |
|---|---|
| Es el entregable del profesional: tiene que ser lo más fácil de encontrar. | Ninguna relevante. |

**D3. Ocultar identificadores técnicos** (✅ aplicado, ver 7.3). Los resultados mostraban textos como `evidencia d4ae379b-e2c3-…-synthetic · 2026-12-13T17:25:32.948Z` y números como `1.466095983388533`. Propuesta: "Foto 1 · 13/12/2026 14:25" y dos decimales, con el identificador completo dentro de "Ver detalle técnico".
| Ventajas | Desventajas |
|---|---|
| Más legible; menos ruido en el celular. | La trazabilidad sigue, pero un clic más lejos. |

**D4. Un solo color para la acción principal** (✅ aplicado, ver 7.3 bis). Antes hay botones en negro, dos azules, celeste y gris sin regla clara. Propuesta: azul petróleo para la acción principal, gris para las secundarias, y rojo **solo** para riesgo alto (los botones de eliminar pasan a texto rojo sin fondo, para no gastar el significado del rojo).

**D5. Zona propia para cargar fotos.** El botón nativo dice "Choose File" en inglés y las fechas salen como `mm/dd/yyyy` según el idioma del navegador. Propuesta: zona "📷 Tomar o elegir foto" con arrastrar y soltar en escritorio, y fechas `dd/mm/aaaa`.

**D6. Casos recientes en la pantalla inicial**, para retomar un caso sin entrar primero a la evaluación técnica.

**D7. Distinguir lo que propone la IA.** Usar un color propio (violeta suave) para las sugerencias de IA pendientes de revisión, así se ve el principio "la IA propone, el profesional decide".

### 7.5 Paleta propuesta
| Uso | Color | Por qué |
|---|---|---|
| Marca y acción principal | Azul petróleo `#0f5f7a` | Sobrio y profesional; distinto del azul genérico. |
| Fondo | `#f3f6f8` | Descansa la vista en uso prolongado. |
| Texto | `#14202b` | Buen contraste. |
| Riesgo bajo | `#15803d` | Semáforo (aplicado). |
| Riesgo medio | `#b45309` | Semáforo (aplicado), legible sobre blanco. |
| Riesgo alto | `#b91c1c` | Semáforo (aplicado). |
| Riesgo muy alto | `#7f1d1d` | Semáforo (aplicado). |
| Sugerencia de IA pendiente | Violeta suave | Separa lo propuesto de lo confirmado. |

---

## 8. Planilla de decisión

| # | Cambio | Prioridad | Estado | ¿Aplicar? |
|---|---|---|---|---|
| 2.1 | Seguridad de `servidor-unico.cjs` | Alta | Aplicado (en main) | ☑ Ya aplicado |
| 2.2 | Prueba del informe técnico | Media | Aplicado (en main) | ☑ Ya aplicado |
| 2.3 | Pruebas automáticas en GitHub | Media | Aplicado (en main) | ☑ Ya aplicado |
| 2.4 | Manifiesto e íconos PWA | Baja | Aplicado (en main) | ☑ Ya aplicado |
| 2.5 | Nota y conteo de pruebas en el README | Baja | Aplicado (en main) | ☑ Ya aplicado |
| 3.1 | Proteger `/api/gemini` (A + B + E) | Alta | Propuesto | ☐ Sí ☐ No |
| 3.2 | Simplificar reintentos y limpiar `api/gemini.js` | Media | Propuesto | ☐ Sí ☐ No |
| 3.3 | Respaldo para `crypto.randomUUID` | Media | Propuesto | ☐ Sí ☐ No |
| 3.4 | Dividir `app/index.html` en módulos | Media | Propuesto | ☐ Sí ☐ No |
| 3.5 | Fotos del modo preliminar a IndexedDB | Media | Propuesto | ☐ Sí ☐ No |
| 3.6 | Navegación móvil y etiquetas de formulario | Baja | Propuesto | ☐ Sí ☐ No |
| 3.7 | Caché inmutable y HEIC local | Baja | Propuesto | ☐ Sí ☐ No |
| 3.8 | Especificaciones (SDD) y ADR | Baja | Propuesto | ☐ Sí ☐ No |
| 4.2 | Activar el service worker | Baja | Propuesto | ☐ Sí ☐ No |
| 4.3 | Publicar en Play Store (TWA) | Baja | Propuesto | ☐ Sí ☐ No |
| P1 | Análisis por video | Producto | Propuesto | ☐ Sí ☐ No |
| P2 | Planillas oficiales del protocolo 886 | Producto | Propuesto | ☐ Sí ☐ No |
| P3 | Validación con casos reales | Producto | Propuesto | ☐ Sí ☐ No |
| P4 | Privacidad: caras difuminadas y consentimiento | Producto | Propuesto | ☐ Sí ☐ No |
| P5 | Varias empresas y copia en la nube | Producto | Propuesto | ☐ Sí ☐ No |
| P6 | Más métodos (OWAS, OCRA, Strain Index, Snook-Ciriello) | Producto | Propuesto | ☐ Sí ☐ No |
| P7 | Funcionamiento sin conexión | Producto | Propuesto | ☐ Sí ☐ No |
| 7.2 | Semáforo de riesgo y casillas alineadas | Diseño | Aplicado (en main) | ☑ Ya aplicado |
| D1 | Barra de etapas fija (sin estado de avance) | Diseño | Aplicado (en main) | ☑ Ya aplicado |
| D8 | Modo oscuro / claro | Diseño | Aplicado (en main) | ☑ Ya aplicado |
| D9 | Nombres de secciones fijos y título sin "MVP" | Diseño | Aplicado (en main) | ☑ Ya aplicado |
| 7.3qq | Recomendaciones en amarillo y grillas para teléfonos angostos | Diseño | Aplicado (en main) | ☑ Ya aplicado |
| 7.3x | Postura recomendada y acciones correctivas en el maniquí | Producto | Aplicado (en main) | ☑ Ya aplicado |
| 7.3w | Lado oculto en fotos de perfil | Alta | Aplicado (en main) | ☑ Ya aplicado |
| 7.3v | Maniquí 3D en el visor de postura | Diseño | Aplicado (en main) | ☑ Ya aplicado |
| 7.3u | Segunda conversión bloqueada por el resguardo | Alta | Aplicado (en main) | ☑ Ya aplicado |
| 7.3t | Conversión con HEIC y nombre del caso | Alta | Aplicado (en main) | ☑ Ya aplicado |
| 7.3s | Muñeco de postura al convertir o abrir un caso | Alta | Aplicado (en main) | ☑ Ya aplicado |
| 7.3q | Fotos HEIC / grandes en el análisis preliminar (error 413) | Alta | Aplicado (en main) | ☑ Ya aplicado |
| D2 | Informe como acción final destacada | Diseño | Aplicado (en main) | ☑ Ya aplicado |
| D3 | Identificadores plegados, fechas dd/mm/aaaa y puntaje redondeado | Diseño | Aplicado (en main) | ☑ Ya aplicado |
| D4 | Un solo color de acción principal | Diseño | Aplicado (en main) | ☑ Ya aplicado |
| D5 | Zona propia para cargar fotos y fechas dd/mm/aaaa | Diseño | Propuesto | ☐ Sí ☐ No |
| D6 | Casos recientes en la pantalla inicial | Diseño | Propuesto | ☐ Sí ☐ No |
| D7 | Color propio para sugerencias de IA | Diseño | Propuesto | ☐ Sí ☐ No |
| T1 | Textos más cortos y claros (ver `REVISION-TEXTOS-2026-12-13.md`) | Diseño | Propuesto | ☐ Sí ☐ No |

**Lo «Aplicado (en main)» ya está publicado.** Si algún cambio no se quiere, se puede deshacer con `git revert` del commit correspondiente (lista en la sección 9).
**Lo «Propuesto» no está en el código.** Para aplicarlo, hay que pedirlo y se hará en la rama `claude/auditoria-codigo` con su propio PR.

---

## 9. Historial de PR fusionados en `main`

> Cambio hecho por Ivan con Claude — 13/12/2026.

| PR | Commit principal | Qué cambió |
|---|---|---|
| #1 | `bc23fbe` … `d97e97c` (16 commits) | Auditoría inicial: seguridad del servidor local, pruebas en GitHub, manifiesto PWA, semáforo de riesgo, resultados legibles, informe destacado, color único de botones, modo oscuro, barra de etapas, nombres de secciones, fotos HEIC y grandes en el análisis preliminar (error 413), lectura única de la foto en Android, recomendaciones en amarillo y grillas para teléfonos angostos. |
| #2 | `8293de9` | El muñeco de postura se detecta al convertir un hallazgo y al abrir un caso guardado. |
| #3 | `435b644` | La foto convertida pasa como JPEG al caso técnico. |
| #4 | `86cc092` | La foto se normaliza siempre al convertir y el conector antiguo ya no pisa el nombre del caso ni deja el archivo en 0 KB. |
| #5 | `965f979` | El resguardo previo a la conversión conserva las fotos, así que la segunda conversión ya no falla con «falta archivo original». |
| #6 | `6999cb5` | Maniquí 3D con volumen en el visor de postura (`app/modules/maniqui3D.js`). |
| #7 | `8f447df` | El lado oculto en fotos de perfil se completa respecto del plano del cuerpo, así que brazo y pierna ya no quedan cruzados. |
| #8 | `47d6bbf` | Postura recomendada con los modos Actual, Corregida y Comparar, puntos de color y lista de acciones correctivas (`app/modules/posturaCorregida.js`). |

**Verificación:** cada PR se probó con `node --test` y en un navegador real (Playwright, 390 px y escritorio), comparando el código anterior con el nuevo. Vercel publicó cada merge sin errores.
