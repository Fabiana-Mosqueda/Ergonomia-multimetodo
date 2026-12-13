# Revisión de textos y UX/UI — Ergonomía Multimétodo

> **Cambio hecho por Ivan con Claude — 13/12/2026.**
> **Esto es solo una propuesta para que la dueña la revise. No se cambió ningún texto de la app.**
> Si se aprueba, se aplica en un PR aparte, con pruebas, y se puede elegir fila por fila.

## Cómo se hizo

- Se recorrió la app en un teléfono de 390 px de ancho en tres estados: la pantalla inicial (Análisis preliminar), la Evaluación técnica vacía y la Evaluación técnica con el caso demo. También se leyeron en el código los textos que aparecen después del análisis con IA y en el visor 3D.
- Se encontraron **unos 205 textos visibles distintos**. **23 superan los 120 caracteres**, que es el largo a partir del cual en un teléfono ocupan 3 líneas o más.
- Con el caso demo, la página mide **~15.900 px de alto** en el teléfono, unas 19 pantallas. Gran parte de ese alto es texto explicativo que se repite.

### Criterios usados

1. **Una idea por texto.** Si hay dos ideas, una sobra o va a «Más información».
2. **Lo que hay que hacer primero, lo técnico después.** Ejemplo: «Cargá una foto» antes de «landmarks 2D».
3. **No repetir la advertencia legal en cada sección.** La frase «la IA no decide, decide el profesional» aparece **unas 8 veces** con palabras distintas. Alcanza con decirla una vez de forma visible y después usar una etiqueta corta.
4. **Palabras del usuario, no del programador:** sin «IndexedDB», «snapshots», «landmarks», «JSON», «borrador activo» ni «motor».
5. **Botones de 1 a 3 palabras**, con un verbo al principio.
6. **Mayúsculas solo para etiquetas cortas.** Un párrafo en MAYÚSCULAS se lee peor.

---

## 1. Encabezado y pantalla inicial

| # | Dónde | Texto actual | Propuesta | Por qué |
|---|---|---|---|---|
| 1.1 | Subtítulo | La IA propone · el algoritmo calcula · el profesional valida | *(mantener)* | Está bien: es corto y explica la idea de la app. Sirve como la **única** advertencia visible (criterio 3). |
| 1.2 | Botón modo 1 | ⚡ Análisis preliminar — Recorrida rápida: cargá una fotografía y obtené alertas y recomendaciones preliminares para conversar con el cliente. (139 caracteres) | ⚡ **Análisis rápido** — Una foto → alertas y recomendaciones para hablar con el cliente. | El texto de un botón tiene que leerse de un vistazo. «Preliminar» aparece 3 veces en esta zona. |
| 1.3 | Botón modo 2 | 📐 Evaluación técnica — Recorrido profesional completo: evidencias, datos confirmados, RULA/REBA/NIOSH, medidas, seguimiento e informe técnico. (141) | 📐 **Evaluación técnica** — RULA, REBA, NIOSH, seguimiento e informe. | La lista larga no ayuda a elegir. Lo que distingue a este modo son los métodos y el informe. |
| 1.4 | Título modo 1 | Modo 1 — Recorrida / Análisis Preliminar | Análisis rápido | «Modo 1», «Recorrida» y «Análisis preliminar» son tres nombres para lo mismo. Conviene usar un solo nombre en toda la app. |
| 1.5 | Ayuda modo 1 | Tomá o cargá una fotografía para identificar alertas visuales y oportunidades de mejora sin completar formularios técnicos. (123) | Sacá o subí una foto del puesto. No hace falta completar formularios. | Dice lo mismo en la mitad de largo. |
| 1.6 | Botón | 🔍 Analizar fotografía (Orientación preliminar) | 🔍 Analizar foto | El paréntesis ya lo aclara el título de la sección. |
| 1.7 | Mensaje al terminar | ✔ Orientación preliminar generada correctamente. | ✔ Listo. | El resultado ya está a la vista, así que no hace falta describirlo. |

## 2. Resultado del análisis rápido (tarjetas de hallazgos)

| # | Dónde | Texto actual | Propuesta | Por qué |
|---|---|---|---|---|
| 2.1 | Etiqueta superior | ORIENTACIÓN PRELIMINAR (NO EQUIVALE A MATRIZ DE RIESGO NI EVALUACIÓN TÉCNICA) | Orientativo · no es una evaluación técnica | Un texto largo en MAYÚSCULAS es difícil de leer y parece un grito. |
| 2.2 | Debajo del título | Disciplina: … · ID: hz-… | Disciplina: … *(el ID va oculto o en «Ver detalle»)* | El ID no le sirve al usuario. |
| 2.3 | Distintivo | ✔ Convertido y verificado en IndexedDB | ✔ Ya convertido | «IndexedDB» es un término técnico. |
| 2.4 | Rótulo | Riesgo potencial (inferencia preliminar): | Posible riesgo: | El aviso de que es orientativo ya está arriba. |
| 2.5 | Rótulo | ⚠ Recomendaciones preliminares (revisar): | ⚠ Recomendaciones (revisar): | El color amarillo ya indica «precaución». |
| 2.6 | Rótulo | Requiere verificación profesional en el lugar: | Verificar en el lugar: | Más corto y con la misma acción. |
| 2.7 | Pie de la tarjeta | Confianza / limitación de la interpretación visual: … | Limitaciones: … *(plegado)* | Es información secundaria. Puede ir plegada para que la tarjeta sea más corta. |
| 2.8 | Botones | 💾 Guardar hallazgo preliminar · ✖ Descartar hallazgo · 📐 Convertir en Evaluación Técnica → | 💾 Guardar · ✖ Descartar · 📐 **Evaluar técnicamente →** | El botón principal debe ser el más visible y los otros dos, cortos. |
| 2.9 | Mensaje de error | El hallazgo NO fue marcado como convertido y todos tus datos fueron preservados. Podés reintentar de forma segura. | No se convirtió. Tus datos están a salvo; podés reintentar. | Las MAYÚSCULAS dan miedo y el texto es largo. |
| 2.10 | Botón | 🗑 Descartar resultado e imagen | 🗑 Empezar de nuevo | Dice lo que el usuario quiere hacer. |

## 3. Sección 1 — Caso y tarea

| # | Dónde | Texto actual | Propuesta | Por qué |
|---|---|---|---|---|
| 3.1 | Botón | ⚡ Cargar caso demo (Auditoría completa) | Ver ejemplo | Para un usuario nuevo, «auditoría completa» no queda claro. |
| 3.2 | Botón | 📂 Importar caso JSON | Abrir archivo de caso | «JSON» es un término técnico. |
| 3.3 | Párrafo | Los casos guardados quedan en IndexedDB de este navegador. Para recuperarlos si se borra el perfil o se cambia de equipo, descargá el paquete completo y guardalo fuera del navegador; no hay sincronización automática. (216) | Los casos se guardan solo en este navegador. **Descargá el .zip para tener una copia.** | Es la advertencia más importante de la app (los datos se pueden perder), y hoy queda escondida en un párrafo técnico. Conviene destacarla. |
| 3.4 | Desplegable | ZIP de transferencia completa (incluye las fotografías) | Abrir copia .zip (con fotos) | Usa el mismo verbo que el resto de la app. |
| 3.5 | Ayuda | Elegí el ZIP existente. Primero se mostrará el caso y sus evidencias para que confirmes que es el correcto; esa revisión no guarda nada. (136) | Elegí el .zip. Vas a ver el caso antes de guardarlo. | Dice lo mismo en menos palabras. |
| 3.6 | Botón | Importar este caso sin reemplazar el borrador | Guardar como caso nuevo | Dice lo que pasa de forma positiva. |
| 3.7 | Desplegable | Recuperar caso desde JSON y volver a asociar sus fotografías | Abrir caso sin fotos (.json) y agregarlas | Más claro para quien no conoce el formato. |
| 3.8 | Ayuda | Seleccioná el JSON exportado y las fotos originales indicadas por sus nombres en el caso. La importación conserva el análisis y los registros; no crea mediciones ni puntuaciones. (178) | Elegí el archivo .json y las fotos con el mismo nombre. | La segunda frase es para el programador, no para el usuario. |
| 3.9 | Nota | La importación JSON crea un borrador. Los paquetes ZIP validados se guardan como caso y no reemplazan el borrador activo. (121) | *(eliminar)* | Repite lo de 3.5 y 3.8. |
| 3.10 | Estado | Almacenamiento local listo. Los cambios se guardarán automáticamente. / Borrador guardado automáticamente en este navegador. | ✔ Guardado | Un indicador corto que se actualiza es suficiente, igual que en Google Docs. |
| 3.11 | Mensaje del demo | Caso demo completo cargado: REBA, RULA, CLI compuesto antes (1.47) y LI después (0.59), con acción implementada y comparación visible. Borrador local guardado. (159) | Ejemplo cargado. Bajá para ver los resultados. | Los números ya aparecen más abajo. |
| 3.12 | Organización | Hay tres formas de importar (JSON, ZIP y JSON con fotos) y cuatro botones de guardar o exportar en la misma sección. | Un botón **«Abrir…»** que acepte .zip o .json, y un botón **«Descargar copia»**. Lo demás iría en un menú «Más». | Son demasiadas opciones al principio. La mayoría de los usuarios solo crea casos nuevos. |

## 4. Sección 2 — Evidencia y puntos anatómicos

| # | Dónde | Texto actual | Propuesta | Por qué |
|---|---|---|---|---|
| 4.1 | Ayuda | Una tarea puede tener varias evidencias. La evidencia no es una medición. | Podés agregar varias fotos o archivos. | «No es una medición» se vuelve a decir en 4.3, 6.1 y 8.1. |
| 4.2 | Botón | 🗑️ Eliminar evidencia seleccionada | 🗑️ Eliminar | El contexto ya indica qué se elimina. |
| 4.3 | Ayuda de detección | Seleccioná una fotografía ya cargada. La detección ocurre en este navegador. Los landmarks y ángulos geométricos 2D se asocian a la evidencia y se guardan en el borrador como estimaciones; no son mediciones, no se confirman automáticamente y no producen puntuaciones. (267, el más largo) | Elegí una foto y tocá **Detectar**. La foto no sale de tu equipo. Los ángulos son estimados: revisalos antes de usarlos. | Es el texto más largo de la app. Tiene tres mensajes útiles (qué hacer, privacidad y que los ángulos son estimados) y el resto es técnico. |
| 4.4 | Botón | Detectar puntos anatómicos | Detectar postura | Es más claro para quien no es del área. |
| 4.5 | Estado | La detección se ejecuta únicamente al solicitarla. / Seleccioná Detectar para ejecutar el modelo. | *(eliminar; el botón ya lo indica)* | Repite lo que dice el botón. |
| 4.6 | Ayuda de IA | La IA analiza las evidencias y propone observaciones, factores y métodos potencialmente pertinentes. No mide ni decide. (119) | La IA sugiere qué observar y qué métodos usar. | «No decide» ya figura en el subtítulo (1.1). |
| 4.7 | Ayuda de IA | Conexión segura: la clave de Gemini permanece en el servidor y nunca se guarda ni se expone en este navegador. (110) | *(eliminar o pasar a «Ayuda»)* | Es un dato para el programador. Al usuario lo puede asustar más de lo que lo tranquiliza. |
| 4.8 | Nota | No hace falta elegir todavía RULA, REBA ni NIOSH. Primero vemos qué muestra la tarea. | *(mantener)* | Es claro y quita presión al usuario. |
| 4.9 | Informe preliminar | Cargaste 1 evidencia(s). Ejecutá la asistencia de IA para generar propuestas visuales. | 1 foto cargada. Tocá **Analizar con IA**. | Evita el «(s)» y el texto pasivo. |
| 4.10 | Sin fotos | No hay fotografías disponibles. Agregá una imagen como evidencia. | Todavía no hay fotos. | El botón para agregarlas ya está arriba. |

## 5. Visor 3D de postura (nuevo)

| # | Dónde | Texto actual | Propuesta | Por qué |
|---|---|---|---|---|
| 5.1 | Consejo | 💡 Consejo de captura: 1 foto de perfil basta para RULA/REBA (el visor completa el lado oculto por simetría); para mayor precisión 3D podés sumar una 2.ª foto de frente o a 45°. | 💡 Con una foto de perfil alcanza. Para más precisión, sumá otra de frente. | El detalle técnico de la simetría no hace falta para sacar la foto. |
| 5.2 | Ayuda del visor | Arrastrá con mouse o dedo para rotar 360°. Las partes semitransparentes y los puntos huecos están reconstruidos por simetría anatómica. Puntos y partes en «Actual»: verde = en rango, ámbar = revisar, rojo = alto. En «Comparar»: verde = en rango, naranja = a corregir, azul = dónde debe ir. | «Arrastrá para girar.» + **leyenda de colores con puntitos** (● verde en rango ● naranja corregir ● azul cómo debería ir) que cambia según el modo. Lo de la simetría va en «ⓘ». | Una leyenda visual se entiende de un vistazo y un párrafo no. Hoy hay **dos juegos de colores** (ámbar/rojo en «Actual» y naranja/azul en «Comparar»), lo que confunde. Conviene revisar si «Actual» puede usar los mismos tres colores. |
| 5.3 | Pie de acciones | Metas orientativas basadas en los rangos de RULA/REBA; la postura recomendada es una referencia y requiere validación profesional. | Postura de referencia según RULA/REBA. La valida el profesional. | Más corto. |
| 5.4 | Botón | 3D Isométrica | Vista 3D | «Isométrica» es un término de dibujo técnico. |

## 6. Secciones 3 a 8 (Evaluación técnica)

| # | Dónde | Texto actual | Propuesta | Por qué |
|---|---|---|---|---|
| 6.1 | Título 3 | 3. Exposición — solo si hace falta cuantificar | 3. Exposición *(opcional)* | «Opcional» se entiende sin pensar. Vale lo mismo para 4 y 7. |
| 6.2 | Ayuda 3 | La exposición describe cuánto, con qué frecuencia y durante qué período aparece una demanda. No es todavía un dato de cálculo RULA/REBA/NIOSH. (142) | Cuántas veces y cuánto tiempo se repite la tarea. | La segunda frase repite el criterio 3. |
| 6.3 | Título 4 | 4. Posturas — solo si se mide | 4. Posturas *(opcional)* | Ver 6.1. |
| 6.4 | Ayuda 4 | Una postura confirmada es una representación de la evidencia validada por el profesional. No calcula ningún método por sí sola. (127) | *(eliminar)* | Es una definición que no le pide nada al usuario. |
| 6.5 | Vacío 4 | Todavía no hay segmentos posturales confirmados. Al confirmar un ángulo asociado a una fotografía, aparecerá aquí. (114) | Todavía no hay ángulos confirmados. | Más corto. |
| 6.6 | Ayuda 5 | La observación puede ser observada, estimada o no determinable. Una manifestación del trabajador no se convierte directamente en un dato de cálculo. (148) | *(eliminar; las opciones ya están en el selector «Clasificación»)* | Repite las opciones del selector. |
| 6.7 | Botón 5 | ✔ Confirmar todas las observaciones y factores 886 propuestos | ✔ Confirmar todo | Más corto. Conviene que pida una confirmación («¿Confirmar N observaciones y M factores?»). |
| 6.8 | Desplegable 5 | ➕ Agregar observación manual, manifestación del trabajador o duda (opcional) | ➕ Agregar nota | Abajo ya hay tres campos con su nombre. |
| 6.9 | Ayuda 6 | La Planilla 1 identifica A–I. La confirmación, modificación o rechazo queda en manos del profesional. | Factores A a I de la Planilla 1 (Res. 886). | La segunda frase repite el criterio 3. |
| 6.10 | Sugerencias 6 | Sugerencias orientativas: NIOSH, RULA, REBA. La decisión sigue siendo profesional. / Las sugerencias de método son orientativas. | Métodos sugeridos: NIOSH, RULA, REBA. | Ver criterio 3. |
| 6.11 | Ayuda 7 | Se mantienen separadas de los factores ergonómicos y de sus cálculos. | *(eliminar)* | No le pide nada al usuario. |
| 6.12 | Ayuda 8 | Solo datos confirmados alimentan cálculos. La fuente puede ser observación, medición instrumental o documentación. (114) | Solo se usan los datos confirmados. | La fuente ya es un selector. |
| 6.13 | Etiqueta | (OBSERVACION_CONFIRMADA) | Observación confirmada | Se ve el nombre interno del código, en mayúsculas y sin tilde. |

## 7. Sección 9 — Método y resultado

| # | Dónde | Texto actual | Propuesta | Por qué |
|---|---|---|---|---|
| 7.1 | Ayuda | El motor no puntúa ni decide. Consulta reglas técnicas y muestra métodos potencialmente pertinentes, datos faltantes y exclusiones para revisión profesional. (157) | *(eliminar)* | Ver criterio 3. «Motor» es una palabra de programador. |
| 7.2 | Ayuda | El sistema muestra únicamente los datos que necesita cada método seleccionado. Un dato no confirmado no entra al cálculo. (121) | Marcá los métodos que vas a usar. | Dice lo que hay que hacer. |
| 7.3 | Cálculo directo | Se usan los ángulos 2D disponibles de la foto seleccionada. Elegí el lado y las condiciones que la imagen no puede determinar. Para permitir el cálculo en un paso, los ajustes no incluidos aquí se toman como neutros (cuello/tronco en flexión, sin rotación, desviación ni apoyo especial); revisá esa base antes de interpretar. Para REBA, la opción 2–10 kg se representa con 6 kg. (**378, el más largo de la app**) | Completá lo que la foto no muestra. **Lo que no completes se toma como neutro.** *(La lista de supuestos va en «Ver supuestos».)* | Lo importante es que los valores por defecto son neutros. Eso hoy se pierde en el medio del párrafo. |
| 7.4 | Casilla | Revisé las estimaciones 2D y los supuestos | Revisé los ángulos y los supuestos | Más claro. |
| 7.5 | NIOSH | Valores iniciales editables para caracterizar la tarea. Confirmá que correspondan a la maniobra observada; el cálculo no sustituye la verificación de aplicabilidad. (164) | Revisá que los valores coincidan con la tarea. | Más corto. |
| 7.6 | NIOSH | Completá todos los datos de la maniobra antes de calcular; no se asignan valores silenciosos. Para REBA, el intervalo 2–10 kg usa 6 kg si no ingresás el peso exacto. (165) | Completá todos los datos. *(Lo de REBA va en la sección de REBA, no en la de NIOSH.)* | Además, **está en el lugar equivocado**: habla de REBA dentro de NIOSH, y lo mismo ya se dice en 7.3. |
| 7.7 | NIOSH | Usá la tarea inicial y agregá las restantes cuando la jornada incluya más de un nivel de levantamiento. (103) | ¿Hay levantamientos a distintas alturas? Agregá una subtarea. | Una pregunta ayuda a decidir. |
| 7.8 | Botón | ➕ Agregar subtarea de levantamiento (Cálculo Compuesto CLI) | ➕ Agregar subtarea | Ver 7.7. |
| 7.9 | Estado | Hay resultados guardados (RULA — Rapid Upper Limb Assessment, REBA — Rapid Entire Body Assessment, Ecuación NIOSH revisada — levantamiento); aún no hay métodos marcados para nuevos cálculos. (190) | Resultados guardados: RULA, REBA, NIOSH. | Los nombres completos no hacen falta en un mensaje de estado. |
| 7.10 | Cuello de botella | Cuello de botella: HM = 0.83 (distancia horizontal H=30.00 cm). Acercar la carga al cuerpo / reducir H. | **Lo que más pesa:** la distancia (30 cm). → Acercá la carga al cuerpo. | Este texto es de los más útiles de la app. Conviene destacarlo como una acción, con el número redondeado. |
| 7.11 | Detalle | Dentro de los rangos de aplicabilidad ingresados · Evidencia 1 · 13/12/2026 19:23 | ✔ Aplicable · 13/12/2026 | Más corto. |

## 8. Sección 10 — Seguimiento

| # | Dónde | Texto actual | Propuesta | Por qué |
|---|---|---|---|---|
| 8.1 | Título | 10. Seguimiento longitudinal | 10. Seguimiento | «Longitudinal» es un término de investigación. |
| 8.2 | Ayuda | Cada cálculo se registra como una ejecución fechada independiente. Seleccioná una evaluación base al registrar una acción o al vincular una reevaluación. La comparación usa los snapshots guardados y no vuelve a calcular los métodos. (232) | Elegí una evaluación, registrá la acción y después vinculá la reevaluación para ver el antes y el después. | Hoy explica cómo está hecho el sistema. La propuesta dice cómo se usa. «Snapshots» está en inglés. |
| 8.3 | Etiquetas | Evaluación base para la acción/reevaluación · Acción correctiva relacionada con la reevaluación · Reevaluación (Después) | **Antes** · **Acción** · **Después** | Es más simple y coincide con el botón «Vincular Antes / Acción / Después». |
| 8.4 | Botón | Registrar acción para la evaluación base | Registrar acción | Más corto. |
| 8.5 | Comparación | Puntaje/LI: 1.47 → 0.59 · Mejora: el CLI/LI bajó 0.88 · riesgo Riesgo moderado — requiere rediseño → Riesgo bajo/aceptable | **1.47 → 0.59 ✔ Mejoró** (moderado → bajo) | Hoy «riesgo» aparece dos veces seguidas («riesgo Riesgo»). El semáforo ya muestra el color. |
| 8.6 | Detalle de la acción | Registrada: … · responsable: … · vencimiento: … · implementación: … (138) | Ver la sugerencia 9.4 | Formato de ficha. |
| 8.7 | Contadores | Diez líneas «Evidencias incorporadas 0», «Exposiciones caracterizadas 0», etc. | Mostrar solo los que son mayores que 0, en una fila de chips: «📷 1 · ✔ 2 obs. · 4 resultados» | Diez líneas en cero, al final de la página, no aportan información. |
| 8.8 | Botón | Exportar JSON de datos (sin archivos) | Descargar datos (sin fotos) | Evita la palabra «JSON». |

---

## 9. Sugerencias de UX/UI generales (más allá de los textos)

1. **Un solo aviso de responsabilidad.** Hoy está repetido unas 8 veces con frases distintas. La propuesta es dejar el subtítulo (1.1) y, en cada resultado, una etiqueta corta «Orientativo» o «Confirmado». Esto solo ya acorta bastante la página en el teléfono.
2. **Un nombre por cosa.** Hoy conviven:
   - «Modo 1», «Recorrida», «Análisis preliminar», «Orientación preliminar» y «Hallazgo preliminar»;
   - «Fotografía», «foto», «evidencia» e «imagen»;
   - «Caso», «borrador» y «paquete».
   La propuesta es usar «Análisis rápido», «Foto» y «Caso», y que «Evidencia» quede solo cuando no es una foto.
3. **Ocultar lo técnico en «Ver detalle» o en ⓘ.** Los IDs, los nombres de archivo con su tamaño, los coeficientes (HM, VM…) y la lista de supuestos le sirven al profesional cuando revisa, pero no en la primera lectura. La app ya lo hace bien con «Ver detalle técnico»; habría que hacer lo mismo en el resto.
4. **Formato de ficha en lugar de frases con «·».** Por ejemplo: «Responsable: … / Vence: …» en dos columnas, en vez de una línea larga separada por puntos.
5. **Secciones opcionales plegadas por defecto.** Las secciones 3, 4 y 7 dicen «solo si…». Podrían aparecer plegadas con el rótulo «opcional» y abrirse con un toque. Esto acorta mucho la página.
6. **Que la barra de etapas muestre el avance.** Hoy es fija. Un ✔ en las secciones completas ayudaría a saber qué falta. Ya está anotado como D1 en la auditoría.
7. **Destacar la advertencia de las copias (3.3).** Es lo único que puede causar pérdida de datos. Hoy está en letra chica; podría ir como un aviso amarillo con el botón «Descargar copia» al lado.
8. **Los números, redondeados y con unidad.** Por ejemplo «30 cm» en lugar de «H=30.00 cm», y «0.83» en lugar de «HM = 0.83» en la vista resumida.
9. **Mismo idioma en toda la app.** Hoy aparecen términos en inglés: «landmarks», «snapshots», «Rapid Upper Limb Assessment».
10. **Mensajes vacíos que digan qué hacer.** Ejemplo: «Todavía no hay fotos → Agregar foto», en vez de explicar qué es lo que falta.
11. **Leyenda de colores del visor 3D.** Unificar en verde, naranja y azul (más rojo solo para «alto») y mostrarla como puntitos de colores, no en un párrafo (5.2).

## 10. Planilla para decidir

| Grupo | Filas | ¿Aplicar? |
|---|---|---|
| Pantalla inicial | 1.2 – 1.7 | ☐ Sí ☐ No ☐ Algunas: ____ |
| Tarjetas del análisis rápido | 2.1 – 2.10 | ☐ Sí ☐ No ☐ Algunas: ____ |
| Caso y tarea | 3.1 – 3.12 | ☐ Sí ☐ No ☐ Algunas: ____ |
| Evidencia | 4.1 – 4.10 | ☐ Sí ☐ No ☐ Algunas: ____ |
| Visor 3D | 5.1 – 5.4 | ☐ Sí ☐ No ☐ Algunas: ____ |
| Secciones 3 a 8 | 6.1 – 6.13 | ☐ Sí ☐ No ☐ Algunas: ____ |
| Método y resultado | 7.1 – 7.11 | ☐ Sí ☐ No ☐ Algunas: ____ |
| Seguimiento | 8.1 – 8.8 | ☐ Sí ☐ No ☐ Algunas: ____ |
| Sugerencias generales | 9.1 – 9.11 | ☐ Sí ☐ No ☐ Algunas: ____ |

> **Atención antes de aplicar:** algunos textos también salen en el **informe técnico descargable** y en la **ficha preliminar** (por ejemplo, «Recomendaciones preliminares» y los avisos legales). Si el informe tiene valor legal, conviene que una persona con conocimiento de la normativa (SRT 886/2015) decida qué avisos deben quedar textuales en el informe, aunque se acorten en la pantalla. Algunas pruebas automáticas también buscan textos exactos y habría que actualizarlas junto con el cambio.
