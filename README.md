# Ergonomía Multimétodo

Plataforma experimental de evaluación y gestión ergonómica multimétodo, asistida por visión artificial e IA y adaptada al contexto profesional argentino. Integra como marco de trazabilidad la **Res. SRT 886/2015**, junto con la **Res. MTEySS 295/2003** y referencias nacionales e internacionales aplicables.

🔗 **Demo en producción:** [ergonomia-multimetodo.vercel.app](https://ergonomia-multimetodo.vercel.app) — incluye el botón «⚡ Cargar caso demo (Auditoría completa)» para iniciar una demostración logística en un clic.

## Propósito

La unidad de análisis es el trabajo real. La plataforma organiza la trazabilidad desde la evidencia del puesto hasta la medida correctiva y la reevaluación posterior, usando la **Res. SRT 886/2015** como columna vertebral argentina y conectándola con métodos específicos de evaluación.

## Principio rector

**La IA propone; el algoritmo calcula; el profesional valida, interpreta y decide.**

La IA no decide el método de forma autoritativa ni transforma una estimación visual en una medición instrumental.

## Flujo de trabajo

`CASO INSTITUCIONAL` → `TAREA Y CONTEXTO` → `EVIDENCIA` → `OBSERVACIÓN E IA VISUAL` → `FACTORES 886` → `VALIDACIÓN PROFESIONAL` → `DATOS PARA EL MÉTODO` → `APLICABILIDAD` → `CÁLCULO` → `RESULTADO HISTÓRICO` → `ACCIÓN PREVENTIVA` → `REEVALUACIÓN` → `INFORME TÉCNICO`

## Capacidades actuales

- **Encabezado institucional Res. SRT 886/15:** identificación de empresa/establecimiento, CUIT, sector o puesto, trabajador/a, profesional actuante y matrícula, disponible en el caso y en la cabecera del informe técnico.
- **Trazabilidad Res. SRT 886/2015:** observaciones, validación profesional, factores de riesgo, datos metodológicos, aplicabilidad, medidas y resultados conservados en el historial.
- **Evidencia y postura 2D/3D:** registro de evidencia fotográfica, estimaciones locales de postura y visor 3D interactivo rotable 360° con vistas rápidas. Ante oclusión, reconstruye por simetría anatómica los segmentos del lado no visible y distingue los trazos reconstruidos.
- **Asistencia visual con IA:** propuestas de observaciones y factores 886, con revisión profesional y auditoría contextual de EPP y condiciones de seguridad.
- **Motores directos RULA y REBA:** cálculos desde la evidencia y las condiciones contextuales confirmadas por el profesional.
- **NIOSH Simple y Levantamiento Compuesto CLI:** cálculo directo de la Ecuación NIOSH Revisada para una tarea o para levantamientos multitarea mediante el **Composite Lifting Index (CLI)**. El resultado compuesto conserva FIRWL, FILI, STRWL y STLI por subtarea, ordena las tareas por estrés y muestra la tarea crítica líder.
- **Diagnóstico de multiplicadores NIOSH:** presenta HM, VM, DM, AM, FM y CM, resalta el menor como cuello de botella y propone una orientación preventiva asociada.
- **Seguimiento longitudinal:** ciclo `Antes → Acción → Después`, con evaluación base, acción correctiva, responsable, estado e implementación, reevaluación vinculada, comparación cuantitativa y variación del riesgo.
- **Portabilidad de casos:** importación y exportación JSON de datos. Para transferir también los archivos originales y preparados de evidencia, se ofrece el paquete ZIP de caso completo.
- **Caso Demo logístico en 1 clic:** «Logística Andina S.A. — Estiba manual de cajas de insumos en carro de picking», sector «Depósito y Expedición», con resultados RULA, REBA y NIOSH CLI antes/después. Sus datos e identificaciones son ficticios y el escenario es demostrativo.
- **Informe técnico HTML:** encabezado institucional, evidencias disponibles, resultados y comparaciones antes/después, bloque de firma y sello profesional y botón «Imprimir / Guardar como PDF».

## Referencias técnicas

La arquitectura toma como antecedentes la lógica de selección y uso de normas de **ISO/TR 12295:2014** y la optimización de carga musculoesquelética de **ISO/TS 20646:2014**. El catálogo normativo del proyecto incluye **ISO 11228-1:2021**, **ISO 11228-2:2007 + Amd 1:2022**, **ISO 11228-3:2026** e **ISO 11226:2000**.

Para levantamiento manual, el motor toma como referencia la **Ecuación NIOSH Revisada** y su manual de aplicaciones, **DHHS (NIOSH) Publication No. 94-110**, que describe también el método compuesto CLI.

## Verificación

La suite automatizada de unidad e integración registra **269 pruebas aprobadas, 0 fallidas** en la última ejecución verificada (13/12/2026). Se puede ejecutar con:

```bash
node --test
```

## Auditoría y cambios propuestos

> Cambio hecho por Ivan con Claude — 13/12/2026.

Se realizó una auditoría de código (responsive, organización, API de Gemini, seguridad, rendimiento, diseño y camino a PWA / Play Store). Se agregó un semáforo de riesgo (verde, ámbar, rojo) en los resultados de RULA, REBA y NIOSH, resultados más legibles (identificadores técnicos plegados, fechas dd/mm/aaaa) el botón del informe técnico destacado, un solo color para los botones principales, modo oscuro / claro, una barra de etapas para moverse por la evaluación y nombres de secciones más claros. El detalle, con ventajas y desventajas de cada cambio y una planilla para decidir cuáles aplicar, está en [`docs/AUDITORIA-2026-12-13.md`](docs/AUDITORIA-2026-12-13.md).

También se corrigió el paso de fotos (HEIC, fotos grandes, Android) entre el análisis preliminar y la evaluación técnica, y se agregó al visor de postura un maniquí 3D con la postura recomendada y las acciones correctivas. Para revisar:

- [`docs/REVISION-TEXTOS-2026-12-13.md`](docs/REVISION-TEXTOS-2026-12-13.md): propuesta de textos más cortos y mejoras de UX/UI (sin aplicar).
- [`docs/PROMPT-GEMINI-REVISION.md`](docs/PROMPT-GEMINI-REVISION.md): texto para pedirle a Gemini una revisión de todos los cambios.

Para levantar la app en local:

```bash
node --env-file=.env.local tools/serve-local.mjs
```

y abrir `http://127.0.0.1:8000/app/`. El archivo `.env.local` (excluido de Git) debe contener `GEMINI_API_KEY` para usar el análisis con IA; sin él, todo lo demás funciona.

## Estado y alcance

Prototipo funcional en evolución. Es una herramienta de soporte a la decisión técnica; no debe presentarse como software de certificación ni dictamen pericial automático. La validez de cada evaluación depende de la selección del método, la calidad de los datos y evidencias, y la verificación e interpretación del profesional competente.

## Propiedad intelectual y autoría

© 2026 Fabiana Mosqueda — Todos los derechos reservados. Desarrollo tecnológico propio protegido por Ley 11.723 de Propiedad Intelectual. Prohibida su reproducción, distribución o uso comercial sin autorización expresa de la autora.
# Seguridad de la interfaz

La interfaz escapa los datos dinámicos antes de insertarlos en HTML y valida este contrato con `tests/innerhtml.test.mjs`. Vercel envía `Content-Security-Policy-Report-Only`: se mantiene en modo de observación porque la aplicación incluye scripts inline, carga el normalizador HEIC desde `esm.sh` y ejecuta MediaPipe/WASM. La política debe revisarse con reportes reales antes de pasar a modo de bloqueo; este encabezado no bloquea actualmente las violaciones.
