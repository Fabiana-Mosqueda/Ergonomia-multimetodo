# Auditoría de código — Ergonomía Multimétodo

> **Cambio hecho por Ivan con Claude — 13/12/2026.**
> Rama: `claude/auditoria-codigo`. Base: `main` en `a63c093`.
> Este documento es para que la autora decida qué aplicar. Nada de esto está en `main` hasta que ella haga el merge.

## Cómo leer este documento

- **Sección 1:** resumen y prioridades.
- **Sección 2:** lo que ya está aplicado en esta rama (cada cambio es un commit separado, se puede aceptar o descartar por separado).
- **Sección 3:** hallazgos y recomendaciones que **no** se aplicaron, con ventajas y desventajas, para decidir.
- **Sección 4:** camino para PWA y Play Store.
- **Sección 5:** cómo se hicieron las pruebas.
- **Sección 6:** opinión sobre la idea, comparación con otras herramientas y recomendaciones de producto.
- **Sección 7:** planilla de decisión.

Prioridad: **Alta** = riesgo de seguridad o de datos; **Media** = calidad, mantenimiento o rendimiento; **Baja** = mejora opcional.

---

## 1. Resumen

| Área | Estado | Comentario |
|---|---|---|
| Pruebas automáticas | ✅ Bien | 258 pruebas. En `main` falla 1 (problema del entorno de prueba, no de la app); corregida en esta rama. |
| Responsive (móvil/tablet/escritorio) | ✅ Bien, con mejoras posibles | Sin desbordes horizontales a 360, 768 ni 1366 px, incluso con el caso demo cargado. En móvil la página con el caso demo mide ~14.000 px de alto. |
| Organización según el README | ⚠️ Parcial | Los motores de cálculo están bien separados en módulos con pruebas. Pero `app/index.html` tiene 3.287 líneas, ~2.700 de JavaScript en línea, y parches posteriores que modifican comportamiento ya cargado. |
| API de Gemini | ⚠️ Mejorable | La clave está protegida en el servidor y la validación de solicitudes es buena. El límite de uso y el control de origen no impiden el uso desde fuera del navegador. |
| Seguridad del servidor local | ❌ Corregido en esta rama | `servidor-unico.cjs` entregaba `/.env.local` (la clave de Gemini) y archivos fuera del proyecto. |
| PWA / Play Store | ⚠️ Base agregada | Manifiesto e íconos agregados; service worker propuesto pero no activado. |
| CI | ⚠️ Agregado | El workflow existente publicaba en GitHub Pages sin correr pruebas. |

**Las 3 decisiones más importantes:**
1. Aceptar la corrección de `servidor-unico.cjs` (seguridad, sección 2.1).
2. Proteger mejor `/api/gemini` contra uso no autorizado de la cuota (sección 3.1).
3. Decidir si se divide `app/index.html` en módulos (sección 3.4); es la base para mantener la app y llevarla a PWA.

---

## 2. Cambios aplicados en esta rama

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
Se agregó una sección "Auditoría y cambios propuestos" con el enlace a este documento y se actualizó el número de pruebas (211 → 258).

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

### Paso 1 — Instalable (✅ hecho en esta rama)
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

- **Pruebas automáticas:** `node --test` con Node 22 → 258 pruebas, 258 aprobadas en esta rama.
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

## 7. Planilla de decisión

| # | Cambio | Prioridad | Estado | ¿Aplicar? |
|---|---|---|---|---|
| 2.1 | Seguridad de `servidor-unico.cjs` | Alta | En la rama | ☐ Sí ☐ No |
| 2.2 | Prueba del informe técnico | Media | En la rama | ☐ Sí ☐ No |
| 2.3 | Pruebas automáticas en GitHub | Media | En la rama | ☐ Sí ☐ No |
| 2.4 | Manifiesto e íconos PWA | Baja | En la rama | ☐ Sí ☐ No |
| 2.5 | Nota y conteo de pruebas en el README | Baja | En la rama | ☐ Sí ☐ No |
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

**Para aplicar todo lo de la rama:** hacer merge de `claude/auditoria-codigo` en `main`.
**Para aplicar solo una parte:** usar `git cherry-pick` con el commit de cada cambio, o revertir los que no se quieran después del merge.
