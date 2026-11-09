# Prueba de concepto: MediaPipe Pose Landmarker en navegador

La sección **Prueba local de pose — solo visualización** de `app/index.html` ejecuta Pose Landmarker sobre una fotografía de evidencia ya cargada. El modelo es `app/models/pose_landmarker_lite.task`, versión Lite Float16. SHA-256 del archivo incorporado: `59929E1D1EE95287735DDD833B19CF4AC46D29BC7AFDDBBF6753C459690D574A`.

El bundle JavaScript y los cuatro recursos WASM se sirven localmente desde `app/vendor/mediapipe/tasks-vision/0.10.22-rc.20250304/`. La versión publicada es `0.10.22-rc.20250304`: el identificador `0.10.22` usado anteriormente no existe en npm (404). El artefacto npm declara licencia Apache-2.0; se conserva el texto de licencia junto a los recursos. La suma SHA-512 del tarball fuente fue `dElxVXMFGthshfIj+qAVm8KE2jmNo2p8oXFib8WzEjb7GNaX/ClWBc8UJfoSZwjEMVrdHJ4YUfa7P3ifl6MIWw==` (SHA-1 `22576ae7b7b799d83fdcfe894ec6007ab758aa3b`). La guía oficial documenta `@mediapipe/tasks-vision`, la resolución del WASM mediante `FilesetResolver.forVisionTasks()` y `PoseLandmarker.detect()` para imágenes: <https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker/web_js>. No hace falta descargar la librería al iniciar; el modelo local permanece sin cambios y la inferencia ocurre localmente en el navegador, sin API, clave ni Gemini. El archivo del modelo procede del repositorio oficial de modelos MediaPipe: <https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task>. El nombre remoto incluye `latest`; el SHA-256 anterior identifica el artefacto que quedó fijado en este workspace.

## Cómo probar

1. Desde la raíz del proyecto, iniciar el servidor local con `node --env-file=.env.local tools/serve-local.mjs`. Está limitado a `app/`, escucha solo en `127.0.0.1` y declara los MIME de JS/MJS, HTML, CSS, JSON, WASM, imágenes y otros recursos. El mismo servidor expone `POST /api/gemini` y lo enruta al handler seguro existente. Para usar el análisis IA, `.env.local` debe contener `GEMINI_API_KEY`; el archivo está excluido de Git y la clave se mantiene en el proceso servidor.
2. Abrir `http://127.0.0.1:8000/app/` en un navegador moderno con WebAssembly.
3. Cargar una fotografía en **2. Evidencia** y, cuando aparezca en la lista, elegirla en **Fotografía de evidencia**.
4. Pulsar **Detectar puntos anatómicos**. Se muestran únicamente landmarks reales devueltos por el modelo con visibilidad igual o superior a 0,5. El canvas usa las dimensiones naturales de la imagen y se escala junto con ella mediante CSS.
5. Probar una imagen sin persona: el flujo presenta “No se detectó ninguna persona…” si el modelo devuelve cero poses. Si hay detección parcial, informa cuántos puntos superan el umbral y si faltan referencias de hombros/caderas.

El análisis IA necesita conexión con Gemini y una clave configurada en `.env.local`; la POC de pose sigue funcionando sin esa clave. Si falta, `POST /api/gemini` responde con HTTP 500 y el mensaje de configuración, en vez de un 405 del servidor de archivos.

La clasificación de suficiencia de esta POC es un aviso de interfaz, no una regla ergonómica: considera insuficiente menos de ocho landmarks visibles o menos de tres de cuatro referencias centrales (hombros y caderas). La prueba automatizada cubre la respuesta de cero poses, sin afirmar que se haya ejecutado inferencia real sobre una fotografía vacía. Las pruebas de recursos comprueban que el bundle se importa como módulo ES, que la API requerida existe y que están presentes tanto los recursos WASM SIMD como los no SIMD.

## Alcance y límites

- La salida permanece en memoria de la interfaz: no modifica el estado del caso, evidencia, almacenamiento, trazabilidad ni resultados.
- No envía puntos al motor RULA/REBA/NIOSH ni los convierte en observaciones confirmadas o mediciones.
- El modelo estima 33 landmarks; oclusión, ropa, perspectiva, encuadre, iluminación y una única vista pueden degradar la detección. Un landmark no equivale a un ángulo biomecánico ni a una valoración profesional.
- La inferencia síncrona de esta primera POC ocurre en el hilo principal y puede congelar brevemente la interfaz en dispositivos lentos. Un Web Worker queda para una iteración posterior.
- Los límites de visibilidad son filtros de visualización configurables, no umbrales normativos o clínicos.
