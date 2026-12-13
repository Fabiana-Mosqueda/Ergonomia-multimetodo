# Texto para pedirle a Gemini que revise los cambios

> **Cambio hecho por Ivan con Claude — 13/12/2026.**
> Cómo usarlo: copiá todo lo que está entre las dos líneas `=====` y pegalo en Gemini (mejor en Gemini 2.5 Pro o en un Gem con acceso a GitHub). Si Gemini no puede abrir enlaces, pegá también el contenido de los tres documentos de `docs/` que se mencionan.

=====

Sos un revisor técnico senior en desarrollo web y en ergonomía laboral (Argentina, Res. SRT 886/2015). Necesito que revises cambios que otra persona hizo en mi aplicación y que me expliques con palabras simples qué se hizo, si está bien y qué riesgos ves. Respondé en español rioplatense.

## La aplicación

- Repositorio público: https://github.com/Fabiana-Mosqueda/Ergonomia-multimetodo (rama principal `main`).
- Es «Ergonomía Multimétodo», una app web (HTML y JavaScript, sin framework) para evaluar puestos de trabajo. Está publicada en Vercel.
- Tiene dos modos:
  1. **Análisis preliminar:** se sube una foto, Gemini la analiza a través de `api/gemini.js` (la clave queda en el servidor) y devuelve alertas y recomendaciones orientativas.
  2. **Evaluación técnica:** evidencias, validación profesional, factores de la Planilla 1 de la Res. 886, cálculo de RULA, REBA y NIOSH, seguimiento antes/después e informe técnico.
- La idea central es que **la IA propone, el algoritmo calcula y el profesional valida**.
- La detección de postura usa MediaPipe Pose Landmarker en el navegador, y la foto no se envía a ningún servidor para eso. Los casos se guardan en IndexedDB del navegador.
- Las pruebas automáticas se corren con `npm test` (`node --test`). Hoy son 282 y todas pasan.

## Qué se hizo (13/12/2026, 8 pull requests ya fusionados en `main`)

Los hizo un colaborador (Ivan) con un asistente de IA (Claude). Cada PR se probó con las pruebas automáticas y en un navegador real.

1. **PR #1 — Auditoría y primeras mejoras.**
   - Seguridad: el servidor local `servidor-unico.cjs` entregaba el archivo `.env.local` (con la clave de Gemini) y archivos fuera del proyecto. Se corrigió.
   - GitHub Actions corre las pruebas en cada cambio.
   - Se agregaron el manifiesto PWA y los íconos. El service worker quedó **desactivado** a propósito.
   - Diseño: semáforo de riesgo en los resultados, detalle técnico plegable, informe destacado, un solo color para los botones principales, modo oscuro/claro, barra de etapas y nombres fijos de secciones.
   - Fotos: las fotos HEIC del iPhone se convierten a JPEG y las grandes se achican, para no superar el límite de 4,5 MB de Vercel (error 413). En Android, la foto se lee una sola vez para evitar el error «NotReadableError».
   - Las recomendaciones preliminares pasaron de verde a **amarillo** (precaución) y se ajustaron las grillas para teléfonos angostos.
2. **PR #2:** el muñeco de postura se detecta automáticamente al convertir un hallazgo preliminar en evaluación técnica y al abrir un caso guardado. Antes había un error que usaba una variable no definida.
3. **PR #3:** la foto ya convertida a JPEG es la que pasa al caso técnico, no el HEIC original.
4. **PR #4:** la foto se normaliza otra vez al convertir. Se desactivó un «conector antiguo» que corría en paralelo y que pisaba el nombre del caso y dejaba el archivo en 0 KB.
5. **PR #5:** el resguardo automático que se hace antes de convertir perdía las fotos al copiar el caso con JSON, y por eso la segunda conversión fallaba con «falta archivo original». Ahora conserva los archivos.
6. **PR #6:** nuevo **maniquí 3D** con volumen en el visor de postura (`app/modules/maniqui3D.js`). Se dibuja en canvas, se puede rotar con el dedo y usa proporciones corporales fijas.
7. **PR #7:** en fotos de perfil, el lado del cuerpo que no se ve se completaba mal (brazo y pierna cruzados). Ahora se reflejan respecto del plano del cuerpo (`completarPosePorSimetria` en `app/modules/poseLandmarker.js`).
8. **PR #8:** **postura recomendada** (`app/modules/posturaCorregida.js`).
   - El visor tiene tres modos: Actual, Corregida y Comparar.
   - Colores: verde = en rango, naranja = a corregir, azul = dónde debería ir.
   - Muestra una lista de acciones correctivas.
   - Las metas orientativas son: tronco 5°, cuello 5°, brazo 10° y antebrazo 80°.

## Documentos para leer

- `docs/AUDITORIA-2026-12-13.md`: el informe completo. Incluye lo aplicado, lo **propuesto y no aplicado** (por ejemplo, proteger `/api/gemini` contra el uso de la cuota desde fuera de la app, dividir `app/index.html` y el camino a PWA y Play Store), una planilla de decisión y el historial de PR (sección 9).
- `docs/REVISION-TEXTOS-2026-12-13.md`: propuesta, **no aplicada**, para acortar y simplificar unos 80 textos de la pantalla, con sugerencias de UX/UI.
- `docs/ux/`: capturas de pantalla.

## Qué te pido

1. **Explicame en lenguaje simple** qué cambió para el usuario de la app. No soy programadora, así que dámelo en una lista corta.
2. **Revisá el código de los PR #1 a #8** (podés ver los commits en `main` desde `bc23fbe` hasta `47d6bbf`) y decime:
   - si ves errores, casos que se rompan o algo que haya quedado a medias;
   - si algún cambio puede afectar **cálculos** (RULA, REBA, NIOSH) o el **informe técnico**. Según el historial, no se modificó ningún módulo de cálculo: solo se agregaron módulos de presentación (`semaforoRiesgo.js`, `presentacionResultados.js`), el maniquí y la postura recomendada. Confirmalo;
   - si los colores de la postura recomendada y las metas (tronco 5°, cuello 5°, brazo 10°, antebrazo 80°) son razonables desde la ergonomía, o si pueden llevar a una conclusión equivocada.
3. **Seguridad y datos:** ¿hay algún riesgo con las fotos de los trabajadores, la clave de Gemini o los casos guardados en el navegador? ¿Qué harías primero con la sección 3.1 de la auditoría (`/api/gemini`)?
4. **Revisión de textos:** leé `REVISION-TEXTOS-2026-12-13.md` y decime:
   - cuáles propuestas aceptarías;
   - cuáles no, en especial los avisos legales que quizás **deban quedar textuales** en el informe por la Res. 886;
   - si mejorarías alguna redacción.
5. **Prioridades:** dame una lista ordenada de las 5 cosas que harías a continuación, con un esfuerzo estimado (bajo, medio o alto).
6. **Dudas:** si algo no se entiende o no podés verificarlo, decilo en lugar de suponer.

Formato de la respuesta: títulos cortos, listas y una tabla final con las columnas «Tema | ¿Está bien? | Riesgo | Qué hacer».

=====

## Notas para la dueña

- Gemini puede equivocarse o inventar detalles del código si no puede abrir el repositorio. Si dice algo raro sobre un archivo, pedile que cite la línea exacta.
- Los PR fusionados se pueden ver en https://github.com/Fabiana-Mosqueda/Ergonomia-multimetodo/pulls?q=is%3Apr+is%3Amerged
- Nada de lo que figura como «Propuesto» en la auditoría ni en la revisión de textos está aplicado en la app.
