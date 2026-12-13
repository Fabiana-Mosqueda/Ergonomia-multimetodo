/**
 * Módulo de Modo 1 — Recorrida / Análisis Preliminar LAF
 * y transición trazable hacia Modo 2 — Evaluación Técnica.
 */

export const NIVELES_ATENCION_PRELIMINAR = [
  "ATENCIÓN INMEDIATA (Preliminar)",
  "ATENCIÓN PRIORITARIA (Preliminar)",
  "ATENCIÓN MODERADA (Preliminar)",
  "OBSERVACIÓN PREVENTIVA (Preliminar)"
];

function escaparHTML(str = "") {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Convierte cualquier estructura de error (objeto anidado de Gemini, error del proxy, string o código HTTP)
 * en un texto claro y legible por el usuario, garantizando que NUNCA devuelva "[object Object]".
 */
export function extraerMensajeErrorLegible(payload = null, status = 0) {
  if (status === 404) return mensajeServicioIA(status, "");
  if (typeof payload === "string" && /^\s*</.test(payload)) {
    return "El servicio de IA devolvió una respuesta inesperada. Probá más tarde.";
  }
  const partes = [];

  function extraerTextoDeValor(val) {
    if (!val) return "";
    if (typeof val === "string") {
      const limpio = val.trim();
      return limpio === "[object Object]" ? "" : limpio;
    }
    if (typeof val === "number" || typeof val === "boolean") {
      return String(val);
    }
    if (Array.isArray(val)) {
      return val.map(extraerTextoDeValor).filter(Boolean).join("; ");
    }
    if (typeof val === "object") {
      const camposPrioritarios = [
        val.message,
        val.mensaje,
        val.error,
        val.detalle,
        val.details,
        val.statusText,
        val.status,
        val.code ? ("Código " + val.code) : ""
      ];
      const extraidos = camposPrioritarios.map(extraerTextoDeValor).filter(Boolean);
      if (extraidos.length > 0) return Array.from(new Set(extraidos)).join(" — ");
      try {
        const json = JSON.stringify(val);
        return json && json !== "{}" ? json : "";
      } catch (_) {
        return "";
      }
    }
    return "";
  }

  const textoPayload = extraerTextoDeValor(payload);
  if (textoPayload) partes.push(textoPayload);

  if (status === 429) {
    partes.push("Límite de cuota temporal alcanzado en Gemini (HTTP 429). Esperá unos segundos y volvé a intentar.");
  } else if (status === 413) {
    partes.push("La imagen enviada supera el tamaño máximo permitido por el servidor (HTTP 413).");
  } else if (status === 404) {
    partes.push("Recurso o modelo de IA no encontrado en el servidor (HTTP 404).");
  } else if (status === 502 || status === 503 || status === 504) {
    partes.push("El proveedor de IA devolvió un error de pasarela o tiempo de espera (HTTP " + status + ").");
  } else if (status >= 400 && partes.length === 0) {
    partes.push("Error HTTP " + status + " devuelto por el servidor.");
  }

  const mensajeFinal = Array.from(new Set(partes.filter(Boolean))).join(" | ");
  return mensajeFinal || ("Error de comunicación con el servicio visual" + (status ? " (HTTP " + status + ")" : ""));
}

export function mensajeServicioIA(status, code, respuestaNoJSON = false) {
  const labels = {
    ORIGIN_NOT_ALLOWED: "origen no permitido",
    INVALID_REQUEST: "solicitud inválida",
    RATE_LIMIT: "límite temporal alcanzado",
    GEMINI_QUOTA: "cuota de IA agotada",
    GEMINI_TIMEOUT: "tiempo de espera agotado",
    GEMINI_MODEL_NOT_ALLOWED: "modelo no permitido",
    GEMINI_MODEL_CONFIG: "configuración de modelo inválida",
    GEMINI_PROVIDER_ERROR: "proveedor de IA no disponible"
  };
  const label = status === 404 ? "servicio no disponible" : respuestaNoJSON ? "respuesta no JSON" : labels[String(code || "")] || "error no detallado";
  return "Servicio de IA no disponible (" + status + ": " + label + ").";
}

export function construirPromptModoPreliminar({ contextoBreve = "" } = {}) {
  return [
    "Actuá como especialista senior en Higiene, Seguridad y Ergonomía asistiendo a una profesional durante una recorrida en planta o establecimiento.",
    "Analizá la fotografía y generá hallazgos preliminares accionables, prudentes y útiles para conversar con un cliente.",
    "REGLAS ESTRICTAS:",
    "1. Distinguí claramente: (a) evidenciaObservada (lo que realmente se ve en la imagen), (b) riesgoPotencial (inferencia de lo que podría ocurrir y por qué importa), (c) recomendacionesPreliminares (lista de acciones concretas), (d) accionInmediataSugerida, (e) informacionFaltaVerificar (qué requiere verificación profesional presencial) y (f) confianzaLimitacionVisual (límites de lo que permite sostener una sola imagen).",
    "2. Si se observa un gabinete de incendio abierto en cuyo interior no se distingue la manguera, generá una alerta prioritaria clara (ej. 'ALERTA PRELIMINAR — POSIBLE FALTANTE DE ELEMENTO DE PROTECCIÓN CONTRA INCENDIOS'), recomendando verificar presencialmente si fue retirada o almacenada en otro sector, confirmar integridad/accesibilidad/identificación y solicitar verificación inmediata al responsable de protección contra incendios.",
    "2.a. Diferenciá señalética real del entorno: gabinete/tablero mural con pictograma triangular amarillo y rayo = 'Tablero eléctrico / Riesgo eléctrico'. Indicá si el gabinete parece cerrado, si la señalización es visible y si el acceso está libre. Nunca lo confundas con gabinete o manguera contra incendios; solo clasificá incendio si se ve claramente manguera/boquilla, extintor o señalética de incendio. Si el pictograma no puede leerse, dejalo como NO_DETERMINABLE y pedí verificación presencial.",
    "2.b. AUDITORÍA OBLIGATORIA DE EPP: evaluá siempre el EPP visible frente al riesgo específico de la tarea. Si se observa manipulación de contenedores/bolsas identificados como residuos patogénicos o biológicos clase 6.2, verificá protección ocular/facial, delantal o camisolín impermeable, guantes de largo/tipo adecuados y calzado apropiado ante exposición biológica y caída de objetos. Cuando la falta o insuficiencia sea claramente visible, generá un hallazgo con el prefijo 'ALERTA PRIORITARIA DE HIGIENE Y SEGURIDAD — EPP INSUFICIENTE', nombrá el EPP faltante y sugerí corrección/verificación. Lo que no sea visible no se declara ausente: marcá NO_DETERMINABLE y solicitá comprobación presencial. No infieras clase 6.2 de una bolsa roja sin rótulo o contexto explícito.",
    "2.c. Conservá la detección de condiciones edilicias visibles (piso deteriorado/resbaladizo, filtraciones, humedad, iluminación, obstrucciones, desniveles o deterioro), describiendo solo lo evidenciado y solicitando verificación presencial cuando corresponda, sin afirmar incumplimientos legales desde una foto.",
    "3. NO afirmes que la instalación incumple una norma o ley específica solo a partir de la fotografía ni inventes artículos legales, mediciones angulares, pesos, frecuencias ni puntuaciones RULA, REBA o NIOSH.",
    "4. El campo nivelAtencionPreliminar debe indicar explícitamente que es preliminar (no una matriz de riesgo formal).",
    contextoBreve ? ("Referencia breve aportada por la profesional: " + contextoBreve) : "",
    "",
    "Respondé ÚNICAMENTE con un objeto JSON válido con este formato exacto:",
    JSON.stringify({
      sintesisCliente: "Resumen breve y claro de 1 a 2 oraciones para comentar verbalmente con el cliente.",
      hallazgos: [
        {
          titulo: "ALERTA PRELIMINAR — POSIBLE FALTANTE DE ELEMENTO DE PROTECCIÓN CONTRA INCENDIOS",
          disciplina: "Protección contra incendios",
          nivelAtencionPreliminar: "ATENCIÓN INMEDIATA (Preliminar)",
          esAlertaPrioritaria: true,
          evidenciaObservada: "El gabinete de incendio se encuentra abierto y no se distingue una manguera en su interior.",
          riesgoPotencial: "La ausencia del elemento podría comprometer la disponibilidad del sistema de protección contra incendios ante una emergencia.",
          recomendacionesPreliminares: [
            "Verificar presencialmente que la manguera no se encuentre retirada, almacenada en otro lugar o fuera del campo visual.",
            "Confirmar la integridad y disponibilidad de los componentes del sistema.",
            "Verificar la identificación, accesibilidad y condición operativa del equipo.",
            "Si se confirma el faltante, gestionar su reposición y verificar el sistema conforme a los procedimientos aplicables."
          ],
          accionInmediataSugerida: "Solicitar una verificación inmediata por parte del responsable de protección contra incendios.",
          informacionFaltaVerificar: [
            "Existencia física y estado de la manguera y lanza",
            "Motivo de apertura del gabinete o eventual retiro por mantenimiento",
            "Presión de agua y estado de la válvula",
            "Registros de inspección vigente"
          ],
          confianzaLimitacionVisual: "La fotografía permite advertir la ausencia aparente de la manguera en la cuna del gabinete, pero no permite determinar el estado funcional de la red húmeda ni si el elemento se encuentra temporalmente en mantenimiento."
        }
      ]
    }, null, 2)
  ].filter(Boolean).join("\n");
}

export function normalizarHallazgoPreliminar(item = {}, idx = 0) {
  const recList = Array.isArray(item.recomendacionesPreliminares)
    ? item.recomendacionesPreliminares.map(r => String(r || "").trim()).filter(Boolean)
    : (typeof item.recomendacion === "string" && item.recomendacion.trim()
      ? [item.recomendacion.trim()]
      : (typeof item.recomendacionesPreliminares === "string" && item.recomendacionesPreliminares.trim()
        ? item.recomendacionesPreliminares.split(/\r?\n|•|- /).map(s => s.trim()).filter(Boolean)
        : []));

  const faltaList = Array.isArray(item.informacionFaltaVerificar)
    ? item.informacionFaltaVerificar.map(v => String(v || "").trim()).filter(Boolean)
    : (typeof item.informacionFaltaVerificar === "string" && item.informacionFaltaVerificar.trim()
      ? item.informacionFaltaVerificar.split(/\r?\n|;/).map(s => s.trim()).filter(Boolean)
      : []);

  const nivelRaw = String(item.nivelAtencionPreliminar || item.prioridad || "ATENCIÓN PRIORITARIA (Preliminar)").trim();
  const nivelConEtiqueta = /preliminar/i.test(nivelRaw) ? nivelRaw : (nivelRaw + " (Preliminar)");
  const esPrioritaria = Boolean(item.esAlertaPrioritaria) || /inmediata|prioritaria|alta|cr[ií]tica|alerta/i.test(nivelConEtiqueta + " " + (item.titulo || ""));

  return {
    id: item.id || ("hallazgo-pre-" + Date.now() + "-" + idx),
    titulo: String(item.titulo || item.peligro || item.categoria || "Hallazgo preliminar observado en recorrida").trim(),
    disciplina: String(item.disciplina || item.zona || item.categoria || "Seguridad, Higiene y Ergonomía").trim(),
    nivelAtencionPreliminar: nivelConEtiqueta,
    esAlertaPrioritaria: esPrioritaria,
    evidenciaObservada: String(item.evidenciaObservada || item.hallazgoObservado || item.descripcion || item.texto || "").trim(),
    riesgoPotencial: String(item.riesgoPotencial || item.efecto || item.importancia || "").trim() || "Condición que requiere verificación para descartar riesgos operativos o preventivos.",
    recomendacionesPreliminares: recList.length ? recList : ["Verificar presencialmente la condición observada y definir acciones preventivas específicas."],
    recomendacion: (recList.length ? recList : ["Verificar presencialmente la condición observada."]).join(" "),
    accionInmediataSugerida: String(item.accionInmediataSugerida || item.accionSugerida || recList[0] || "Solicitar verificación presencial en el sector.").trim(),
    informacionFaltaVerificar: faltaList.length ? faltaList : ["Verificación presencial en el puesto o sector", "Condición operativa real del equipamiento"],
    confianzaLimitacionVisual: String(
      item.confianzaLimitacionVisual ||
      item.justificacion ||
      "Orientación preliminar basada únicamente en inspección visual de una fotografía; requiere verificación presencial."
    ).trim(),
    esMatrizRiesgoFormal: false,
    puntuacionMetodo: null,
    datosConfirmados: []
  };
}

/**
 * Soporta tanto el formato directo de hallazgos preliminares como el formato estructurado que devuelve api/gemini.js
 * ({ observaciones, factores, seguridad, resumen, candidatos, candidates }).
 */
export function procesarRespuestaModoPreliminar(entrada = "") {
  if (!entrada) {
    throw new Error("El servicio de asistencia visual devolvió una respuesta vacía.");
  }

  let parsed = null;
  if (typeof entrada === "object") {
    // Si es un sobre de Gemini API con candidates[0].content.parts
    if (Array.isArray(entrada.candidates)) {
      const candidate = Array.isArray(entrada.candidates) ? entrada.candidates[0] : null;
      const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
      const textoInterno = parts.map(p => p?.text || "").join("\n");
      if (!textoInterno.trim()) {
        const finishReason = candidate?.finishReason || entrada.promptFeedback?.blockReason || "";
        throw new Error(
          "El modelo de IA no devolvió contenido analizable" +
          (finishReason ? " (motivo: " + finishReason + ")" : "") +
          ". No se generaron recomendaciones."
        );
      }
      return procesarRespuestaModoPreliminar(textoInterno);
    }
    parsed = entrada;
  } else if (typeof entrada === "string") {
    const limpio = entrada.trim();
    if (!limpio) {
      throw new Error("El servicio de asistencia visual devolvió un texto vacío.");
    }
    try {
      parsed = JSON.parse(limpio);
    } catch (_) {
      const matchJson = limpio.match(/\{[\s\S]*\}/);
      if (matchJson) {
        try { parsed = JSON.parse(matchJson[0]); } catch (_) {}
      }
    }
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("La respuesta del servicio visual no tiene un formato JSON válido.");
  }

  // Caso 1: Formato directo { hallazgos: [...] }
  if (Array.isArray(parsed.hallazgos) && parsed.hallazgos.length > 0) {
    const hallazgos = parsed.hallazgos
      .filter(x => x && typeof x === "object" && (x.evidenciaObservada || x.hallazgoObservado || x.titulo))
      .map((x, i) => normalizarHallazgoPreliminar(x, i));
    if (hallazgos.length > 0) {
      hallazgos.sort((a, b) => Number(b.esAlertaPrioritaria) - Number(a.esAlertaPrioritaria));
      return {
        sintesisCliente: String(parsed.sintesisCliente || parsed.resumen || "").trim(),
        hallazgos,
        fechaAnalisis: new Date().toISOString()
      };
    }
  }

  // Caso 2: Formato estructurado del endpoint api/gemini.js del proyecto ({ seguridad: [...], factores: [...], observaciones: [...] })
  const combinados = [];
  const obsTextoBase = Array.isArray(parsed.observaciones)
    ? parsed.observaciones.map(o => String(o?.texto || o?.descripcion || "")).filter(Boolean).join(" ")
    : "";

  if (Array.isArray(parsed.seguridad)) {
    for (const seg of parsed.seguridad) {
      if (!seg || typeof seg !== "object") continue;
      const desc = String(seg.descripcion || seg.hallazgo || seg.obs || "").trim();
      const cat = String(seg.categoria || seg.tipo || "Condición de Seguridad e Higiene").trim();
      const esIncendio = /incendio|manguera|gabinete|hidrante|bie|extintor|evacuaci/i.test(cat + " " + desc + " " + obsTextoBase);
      combinados.push(normalizarHallazgoPreliminar({
        titulo: esIncendio
          ? "ALERTA PRELIMINAR — POSIBLE FALTANTE O CONDICIÓN EN PROTECCIÓN CONTRA INCENDIOS"
          : ("HALLAZGO PRELIMINAR — " + cat.toUpperCase()),
        disciplina: esIncendio ? "Protección contra incendios" : cat,
        nivelAtencionPreliminar: esIncendio ? "ATENCIÓN INMEDIATA (Preliminar)" : "ATENCIÓN PRIORITARIA (Preliminar)",
        esAlertaPrioritaria: esIncendio || Boolean(seg.prioritaria),
        evidenciaObservada: desc || obsTextoBase || "Condición observada en la fotografía.",
        riesgoPotencial: String(seg.riesgo || seg.efecto || (esIncendio
          ? "La posible ausencia o indisponibilidad de componentes en el gabinete podría comprometer la respuesta inicial ante una emergencia ígnea."
          : "La condición observada podría generar riesgos operativos o de seguridad si no se verifica presencialmente.")).trim(),
        recomendacionesPreliminares: Array.isArray(seg.recomendaciones)
          ? seg.recomendaciones
          : [
              String(seg.recomendacion || (esIncendio
                ? "Verificar presencialmente que la manguera y componentes no se encuentren retirados o fuera de servicio, y gestionar su reposición inmediata si corresponde."
                : "Verificar presencialmente la condición observada en el sector y aplicar las medidas preventivas pertinentes.")).trim(),
              "Confirmar accesibilidad, señalización y estado de mantenimiento del sector o equipo."
            ],
        accionInmediataSugerida: String(seg.accionInmediata || (esIncendio
          ? "Solicitar una verificación inmediata por parte del responsable de protección contra incendios."
          : "Realizar verificación presencial con el responsable del sector.")).trim(),
        informacionFaltaVerificar: Array.isArray(seg.verificaciones) ? seg.verificaciones : [
          "Verificación presencial del estado real y disponibilidad de los elementos",
          "Confirmación de registros de inspección o mantenimiento en curso"
        ],
        confianzaLimitacionVisual: "La fotografía permite detectar la condición aparente, pero requiere verificación presencial para confirmar el estado operativo completo."
      }, combinados.length));
    }
  }

  if (Array.isArray(parsed.factores)) {
    for (const fac of parsed.factores) {
      if (!fac || typeof fac !== "object") continue;
      combinados.push(normalizarHallazgoPreliminar({
        titulo: "OPORTUNIDAD DE MEJORA ERGONÓMICA — " + String(fac.zona || "Puesto / Tarea").toUpperCase(),
        disciplina: "Ergonomía (" + String(fac.zona || "General") + ")",
        nivelAtencionPreliminar: "ATENCIÓN MODERADA (Preliminar)",
        esAlertaPrioritaria: false,
        evidenciaObservada: String(fac.peligro || obsTextoBase || "Exigencia biomecánica observada en la imagen.").trim(),
        riesgoPotencial: String(fac.efecto || "Fatiga o sobrecarga biomecánica potencial asociada a la condición observada.").trim(),
        recomendacionesPreliminares: [
          String(fac.recomendacion || "Revisar alturas de trabajo, alcances, posturas adoptadas y disponibilidad de ayudas mecánicas en el puesto.").trim(),
          "Evaluar la organización de la tarea y los elementos de apoyo."
        ],
        accionInmediataSugerida: "Relevar en terreno la frecuencia, duración y exigencia real de la tarea con el trabajador.",
        informacionFaltaVerificar: [
          "Frecuencia, duración y tiempos reales de exposición",
          "Pesos manipulados y fuerzas aplicadas",
          "Ángulos y posturas confirmadas en el ciclo de trabajo"
        ],
        confianzaLimitacionVisual: String(fac.justificacion || "Estimación preliminar a partir de una imagen estática; no reemplaza mediciones ni confirma variables de RULA, REBA o NIOSH.").trim()
      }, combinados.length));
    }
  }

  if (combinados.length === 0 && Array.isArray(parsed.observaciones) && parsed.observaciones.length > 0) {
    for (const obs of parsed.observaciones) {
      const txt = String(obs?.texto || obs?.descripcion || "").trim();
      if (!txt) continue;
      const esIncendio = /incendio|manguera|gabinete|hidrante|bie|extintor/i.test(txt);
      combinados.push(normalizarHallazgoPreliminar({
        titulo: esIncendio
          ? "ALERTA PRELIMINAR — POSIBLE FALTANTE DE ELEMENTO DE PROTECCIÓN CONTRA INCENDIOS"
          : "OBSERVACIÓN PRELIMINAR DE RECORRIDA",
        disciplina: esIncendio ? "Protección contra incendios" : "Seguridad, Higiene y Ergonomía",
        nivelAtencionPreliminar: esIncendio ? "ATENCIÓN INMEDIATA (Preliminar)" : "ATENCIÓN MODERADA (Preliminar)",
        esAlertaPrioritaria: esIncendio,
        evidenciaObservada: txt,
        riesgoPotencial: esIncendio
          ? "La ausencia o indisponibilidad del elemento podría comprometer la respuesta inicial ante una emergencia."
          : "Condición preliminar detectada visualmente que amerita verificación en terreno.",
        recomendacionesPreliminares: esIncendio
          ? [
              "Verificar presencialmente que la manguera no se encuentre retirada, almacenada en otro lugar o fuera del campo visual.",
              "Confirmar la integridad y disponibilidad de los componentes del sistema.",
              "Verificar la identificación, accesibilidad y condición operativa del equipo.",
              "Si se confirma el faltante, gestionar su reposición y verificar el sistema conforme a los procedimientos aplicables."
            ]
          : ["Verificar presencialmente la condición observada y determinar las medidas preventivas aplicables."],
        accionInmediataSugerida: esIncendio
          ? "Solicitar una verificación inmediata por parte del responsable de protección contra incendios."
          : "Verificar la condición en el sector junto al responsable del área."
      }, combinados.length));
    }
  }

  if (combinados.length === 0) {
    throw new Error("El análisis visual no produjo hallazgos verificables para la imagen proporcionada.");
  }

  combinados.sort((a, b) => Number(b.esAlertaPrioritaria) - Number(a.esAlertaPrioritaria));
  return {
    sintesisCliente: String(parsed.sintesisCliente || parsed.resumen || "").trim(),
    hallazgos: combinados,
    fechaAnalisis: new Date().toISOString()
  };
}

/**
 * Envía la fotografía al endpoint local /api/gemini enviando tanto el payload compatible con api/gemini.js
 * (contents multimodal con contexto integrado en el prompt) y control de timeout (55s)
 * y extracción limpia de errores (jamás "[object Object]").
 */
export async function analizarFotografiaModoPreliminar({
  mimeType = "image/jpeg",
  base64Data = "",
  dataUrl = "",
  nombreArchivo = "fotografia-recorrida.jpg",
  contextoBreve = "",
  timeoutMs = 55000,
  externalSignal = null,
  fetchImpl = globalThis.fetch
} = {}) {
  const b64Limpio = base64Data
    ? String(base64Data).replace(/^data:[^;]+;base64,/, "").trim()
    : (dataUrl && String(dataUrl).includes(",") ? String(dataUrl).split(",")[1].trim() : "");

  if (!b64Limpio) {
    throw new Error("Seleccioná o capturá una fotografía válida antes de solicitar el análisis preliminar.");
  }
  if (typeof fetchImpl !== "function") {
    throw new Error("No hay cliente HTTP disponible para conectar con el servidor local de IA.");
  }

  const contextoIntegrado = [
    contextoBreve ? ("Sector / Nota del usuario: " + String(contextoBreve).trim()) : "",
    nombreArchivo ? ("Archivo de evidencia visual: " + String(nombreArchivo).trim()) : ""
  ].filter(Boolean).join(" | ");

  const prompt = construirPromptModoPreliminar({ contextoBreve: contextoIntegrado });

  const payloadGemini = {
    contents: [
      {
        parts: [
          { text: prompt },
          {
            inline_data: {
              mime_type: mimeType || "image/jpeg",
              data: b64Limpio
            }
          }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: "application/json"
    }
  };

  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  let abortadoPorTimeout = false;
  const timer = controller
    ? setTimeout(() => {
        abortadoPorTimeout = true;
        try { controller.abort(new Error("TIMEOUT_LIMITE")); } catch (_) {}
      }, timeoutMs)
    : null;

  if (externalSignal && controller) {
    if (externalSignal.aborted) {
      if (timer) clearTimeout(timer);
      throw new Error("Solicitud cancelada antes de iniciar.");
    }
    externalSignal.addEventListener("abort", () => {
      try { controller.abort(new Error("CANCELADA_POR_USUARIO")); } catch (_) {}
    }, { once: true });
  }

  let response;
  try {
    response = await fetchImpl("/api/gemini", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller ? controller.signal : undefined,
      body: JSON.stringify(payloadGemini)
    });
  } catch (errRed) {
    if (timer) clearTimeout(timer);
    if (externalSignal?.aborted && !abortadoPorTimeout) {
      throw new Error("El análisis en curso fue cancelado.");
    }
    const esTimeout = abortadoPorTimeout || errRed?.name === "AbortError" || /TIMEOUT_LIMITE|tiempo de espera|abort/i.test(String(errRed?.message || ""));
    if (esTimeout) {
      throw new Error("El análisis visual superó el tiempo máximo de espera (" + Math.round(timeoutMs / 1000) + " segundos). Podés volver a intentarlo sin volver a cargar la fotografía.");
    }
    throw new Error("No se pudo conectar con el servidor local de asistencia visual (/api/gemini): " + extraerMensajeErrorLegible(errRed));
  } finally {
    if (timer) clearTimeout(timer);
  }

  let payload = null;
  let textoCrudo = "";
  try {
    textoCrudo = typeof response.text === "function" ? await response.text() : "";
    payload = textoCrudo ? JSON.parse(textoCrudo) : null;
  } catch (_) {
    payload = null;
  }

  const contentType = String(response.headers?.get?.("content-type") || "").toLowerCase();
  const respuestaNoJSON = /^\s*</.test(textoCrudo) || Boolean(contentType && !contentType.includes("application/json"));

  if (!response.ok) {
    throw new Error(mensajeServicioIA(response.status, payload?.error?.code, respuestaNoJSON));
  }

  if (typeof payload !== "object" || payload === null || respuestaNoJSON) {
    throw new Error(mensajeServicioIA(response.status || 200, "", true));
  }

  if (!payload && !textoCrudo) {
    throw new Error("El servidor de análisis visual devolvió una respuesta vacía. No se generaron recomendaciones automáticas.");
  }

  return procesarRespuestaModoPreliminar(payload || textoCrudo);
}

/**
 * Determina si un estado o borrador técnico contiene cualquier información
 * que deba ser resguardada antes de limpiar o reemplazar el borrador activo
 * (independientemente de si tiene fotografías o no).
 */
export function tieneContenidoBorradorTecnico(state = {}) {
  if (!state || typeof state !== "object") return false;
  if (String(state.caso || "").trim().length > 0) return true;
  if (String(state.tarea || "").trim().length > 0) return true;
  if (String(state.contexto || "").trim().length > 0) return true;

  const colecciones = [
    "evidencias",
    "observaciones",
    "factores",
    "seguridad",
    "mediciones",
    "estimacionesPosturales",
    "poses",
    "datos",
    "resultados",
    "evaluaciones",
    "accionesCorrectivas"
  ];
  for (const col of colecciones) {
    if (Array.isArray(state[col]) && state[col].length > 0) {
      return true;
    }
  }
  if (state.datos && typeof state.datos === "object" && !Array.isArray(state.datos) && Object.keys(state.datos).length > 0) {
    return true;
  }
  return false;
}

/**
 * Resguarda el borrador técnico activo completo en IndexedDB (o en el repositorio provisto)
 * antes de iniciar una conversión, tenga o no fotografías.
 * Si el resguardo falla o no puede verificarse, lanza un error para cancelar la conversión.
 */
export async function resguardarBorradorActivoAntesDeConvertir({
  stateActual = null,
  guardarCasoFn = null,
  verificarCasoFn = null
} = {}) {
  if (!tieneContenidoBorradorTecnico(stateActual)) {
    return { resguardado: false, motivo: "BORRADOR_VACIO" };
  }
  if (typeof guardarCasoFn !== "function") {
    throw new Error("No se pudo resguardar el borrador técnico activo: función de guardado en IndexedDB no disponible. Conversión cancelada para proteger tus datos.");
  }

  const copiaResguardo = JSON.parse(JSON.stringify(stateActual));
  // JSON no copia archivos (Blob/File): se reasocian los originales para que el
  // resguardo conserve las fotos. Si una evidencia ya no tenía su archivo (por
  // ejemplo, de un intento anterior fallido), se resguarda igual, sin archivo y
  // con una nota, en lugar de bloquear la conversión.
  const evidenciasOriginales = Array.isArray(stateActual?.evidencias) ? stateActual.evidencias : [];
  if (Array.isArray(copiaResguardo.evidencias)) {
    copiaResguardo.evidencias = copiaResguardo.evidencias.map((ev, i) => {
      const original = evidenciasOriginales.find(o => o && ev && o.id === ev.id) || evidenciasOriginales[i] || {};
      const copia = { ...ev };
      const esBlob = (x) => typeof Blob !== "undefined" && x instanceof Blob;
      if (esBlob(original.archivoOriginal)) copia.archivoOriginal = original.archivoOriginal;
      else delete copia.archivoOriginal;
      if (esBlob(original.archivoPreparado) && esBlob(original.archivoOriginal)) copia.archivoPreparado = original.archivoPreparado;
      else delete copia.archivoPreparado;
      if (!esBlob(copia.archivoOriginal)) {
        const nombre = copia.archivoNombre || copia.nombre || copia.id;
        for (const k of ["archivoNombre", "archivoSize", "mime", "previewUrl", "dataUrl"]) delete copia[k];
        copia.tipo = "Otra";
        copia.archivoNoDisponibleEnResguardo = true;
        copia.descripcion = String(copia.descripcion || "") + " [Archivo «" + nombre + "» no disponible al resguardar]";
      }
      return copia;
    });
  }
  if (!String(copiaResguardo.id || "").trim()) {
    copiaResguardo.id = "caso-resguardado-" + Date.now();
  }
  if (!String(copiaResguardo.caso || "").trim()) {
    copiaResguardo.caso = "Borrador técnico resguardado automáticamente (" + new Date().toLocaleDateString("es-AR") + ")";
  }
  copiaResguardo.fechaResguardoAutomatico = new Date().toISOString();

  let resultadoGuardado;
  try {
    resultadoGuardado = await guardarCasoFn(copiaResguardo);
  } catch (err) {
    throw new Error("Falló el resguardo del borrador técnico anterior. Se canceló la conversión para proteger los datos: " + (err?.message || String(err)));
  }

  const idVerificacion = (resultadoGuardado && resultadoGuardado.id) ? resultadoGuardado.id : copiaResguardo.id;

  if (typeof verificarCasoFn === "function") {
    const verificado = await verificarCasoFn(idVerificacion);
    if (!verificado || typeof verificado !== "object") {
      throw new Error("No se pudo verificar en IndexedDB el resguardo del borrador técnico anterior. Se canceló la conversión para evitar pérdida de datos.");
    }
  }

  return {
    resguardado: true,
    casoResguardadoId: idVerificacion,
    nombreCasoResguardado: copiaResguardo.caso,
    copiaResguardo
  };
}

/**
 * Construye el texto de contexto técnico a partir del hallazgo preliminar,
 * dejando explícito que son datos preliminares sujetos a verificación profesional.
 */
export function construirContextoDesdeHallazgoPreliminar(hallazgo = {}, { sector = "" } = {}) {
  const h = normalizarHallazgoPreliminar(hallazgo);
  const sectorLimpio = String(sector || hallazgo.sector || hallazgo.referencia || "").trim();
  const recomendacionesLista = Array.isArray(h.recomendacionesPreliminares) && h.recomendacionesPreliminares.length > 0
    ? h.recomendacionesPreliminares.map((r, i) => (i + 1) + ") " + r).join(" ")
    : h.recomendacion;
  const verificacionesLista = Array.isArray(h.informacionFaltaVerificar) && h.informacionFaltaVerificar.length > 0
    ? h.informacionFaltaVerificar.join("; ")
    : "";

  return [
    "[DATOS PRELIMINARES DE RECORRIDA — SUJETOS A VALIDACIÓN PROFESIONAL]",
    "• ID Hallazgo de origen: " + h.id,
    "• Disciplina: " + h.disciplina + (sectorLimpio ? (" | Sector: " + sectorLimpio) : ""),
    "• Nivel de atención preliminar: " + h.nivelAtencionPreliminar,
    "• Descripción observada: " + h.evidenciaObservada,
    "• Riesgo potencial: " + h.riesgoPotencial,
    "• Recomendaciones preliminares: " + recomendacionesLista,
    "• Acción sugerida: " + h.accionInmediataSugerida,
    verificacionesLista ? ("• Verificaciones pendientes en terreno: " + verificacionesLista) : "",
    "• Limitación de la interpretación visual: " + h.confianzaLimitacionVisual
  ].filter(Boolean).join("\n");
}

/**
 * Convierte un hallazgo preliminar en un estado de Evaluación Técnica:
 * - Nombre del caso (state.caso): exactamente el título del hallazgo.
 * - Tarea (state.tarea): vacía (""), salvo que el usuario la haya indicado expresamente.
 * - Contexto: disciplina, sector, descripción observada, riesgo potencial, recomendaciones, acción sugerida, verificaciones pendientes e ID de origen.
 * - Fotografía original: evidencia E1, sin duplicados.
 * - Observaciones y factores: propuestas preliminares pendientes de validación profesional (confirmado: false).
 * - No inventa mediciones, tiempos, frecuencias ni ejecuta RULA, REBA o NIOSH.
 */
export function transferirHallazgoAEvaluacionTecnica(
  state = {},
  hallazgoInput = {},
  {
    evidenciaId = "E1",
    evidenciaDescripcion = "",
    dataUrl = "",
    mimeType = "image/jpeg",
    nombreArchivo = "evidencia-recorrida.jpg",
    referenciaSector = "",
    tareaExplicita = "",
    aislarDeBorradorAnterior = true,
    forzarActualizacionExistente = false,
    conservarDatosTecnicosExistentes = true
  } = {}
) {
  if (!state || typeof state !== "object") {
    throw new Error("Estado del caso inválido para la transferencia.");
  }

  const h = normalizarHallazgoPreliminar(hallazgoInput);
  const sectorTexto = String(referenciaSector || hallazgoInput?.sector || hallazgoInput?.referencia || "").trim();
  const fotoFinal = String(dataUrl || hallazgoInput?.fotoDataUrl || "").trim();
  const tieneFoto = Boolean(fotoFinal);

  // Verificar si este mismo hallazgo ya fue convertido previamente
  const yaEstabaEnCaso =
    state.hallazgoOrigenId === h.id ||
    (Array.isArray(state.hallazgosPreliminaresOrigen) && state.hallazgosPreliminaresOrigen.some(x => x && x.id === h.id)) ||
    (Array.isArray(state.observaciones) && state.observaciones.some(o => o && o.hallazgoOrigenId === h.id));

  if (yaEstabaEnCaso && !forzarActualizacionExistente) {
    return {
      ok: false,
      yaConvertido: true,
      accionRequerida: "ABRIR_EXISTENTE_O_CONFIRMAR_ACTUALIZACION",
      hallazgoOrigenId: h.id,
      casoExistenteId: state.id || ("caso-laf-" + h.id),
      nombreCasoExistente: state.caso || h.titulo,
      advertencia: "El hallazgo preliminar (" + h.id + ") ya cuenta con un caso técnico asociado. Podés abrir ese caso directamente sin duplicar evidencias ni observaciones."
    };
  }

  // Regla estricta: Nombre del caso = título del hallazgo; Tarea = vacía salvo indicación expresa
  const nombreCaso = h.titulo;
  const contextoPreliminar = construirContextoDesdeHallazgoPreliminar(h, { sector: sectorTexto });
  const descEvidencia = String(
    evidenciaDescripcion ||
    (sectorTexto ? (sectorTexto + " — " + h.titulo) : ("Evidencia origen: " + h.titulo))
  ).trim();

  // Si es actualización autorizada de un caso existente y conservarDatosTecnicosExistentes === true,
  // preservar tarea, datos confirmados, mediciones y resultados que la profesional ya haya cargado.
  const preservarAvances = yaEstabaEnCaso && forzarActualizacionExistente && conservarDatosTecnicosExistentes;
  const tareaPrevia = preservarAvances ? String(state.tarea || "").trim() : "";
  const datosPrevios = preservarAvances && Array.isArray(state.datos) ? [...state.datos] : [];
  const resultadosPrevios = preservarAvances && Array.isArray(state.resultados) ? [...state.resultados] : [];
  const evaluacionesPrevias = preservarAvances && Array.isArray(state.evaluaciones) ? [...state.evaluaciones] : [];
  const medicionesPrevias = preservarAvances && Array.isArray(state.mediciones) ? [...state.mediciones] : [];

  if (aislarDeBorradorAnterior && !preservarAvances) {
    state.id = "caso-laf-" + h.id;
    state.hallazgoOrigenId = h.id;
    state.disciplina = h.disciplina;
    state.sector = sectorTexto;
    state.caso = nombreCaso;
    state.tarea = String(tareaExplicita || "").trim();
    state.contexto = contextoPreliminar;
    state.evidencias = [];
    state.observaciones = [];
    state.factores = [];
    state.seguridad = [];
    state.estimacionesPosturales = [];
    state.poses = [];
    state.mediciones = [];
    state.datos = [];
    state.resultados = [];
    state.evaluaciones = [];
    state.accionesCorrectivas = [];
    state.hallazgosPreliminaresOrigen = [];
  } else {
    state.id = state.id || ("caso-laf-" + h.id);
    state.hallazgoOrigenId = h.id;
    state.disciplina = h.disciplina;
    state.sector = sectorTexto || state.sector || "";
    state.caso = nombreCaso;
    state.tarea = String(tareaExplicita || tareaPrevia || "").trim();
    state.contexto = contextoPreliminar;
    if (!Array.isArray(state.evidencias)) state.evidencias = [];
    if (!Array.isArray(state.observaciones)) state.observaciones = [];
    if (!Array.isArray(state.factores)) state.factores = [];
    if (!Array.isArray(state.seguridad)) state.seguridad = [];
    if (!Array.isArray(state.accionesCorrectivas)) state.accionesCorrectivas = [];
    state.datos = datosPrevios;
    state.resultados = resultadosPrevios;
    state.evaluaciones = evaluacionesPrevias;
    state.mediciones = medicionesPrevias;
    if (!Array.isArray(state.hallazgosPreliminaresOrigen)) state.hallazgosPreliminaresOrigen = [];
  }

  // Asociar fotografía original como evidencia E1 sin duplicar jamás
  let evidenciaAsociadaId = "";
  if (tieneFoto) {
    const idxEvExistente = state.evidencias.findIndex(
      e => e && (e.hallazgoOrigenId === h.id || e.id === evidenciaId || (e.dataUrl && e.dataUrl === fotoFinal) || String(e.archivoNombre||e.nombre||e.name||'').trim().toLocaleLowerCase() === String(nombreArchivo||'').trim().toLocaleLowerCase())
    );
    const objEvidencia = {
      id: evidenciaId || "E1",
      codigo: evidenciaId || "E1",
      hallazgoOrigenId: h.id,
      tipo: "Fotografía",
      type: "Fotografía",
      nombre: nombreArchivo,
      name: nombreArchivo,
      archivo: nombreArchivo,
      mimeType: mimeType || "image/jpeg",
      descripcion: descEvidencia,
      description: descEvidencia,
      dataUrl: fotoFinal,
      previewUrl: fotoFinal
    };
    if (idxEvExistente >= 0) {
      evidenciaAsociadaId = state.evidencias[idxEvExistente].id || "E1";
      state.evidencias[idxEvExistente] = { ...state.evidencias[idxEvExistente], ...objEvidencia, id: evidenciaAsociadaId };
    } else {
      evidenciaAsociadaId = objEvidencia.id;
      state.evidencias.push(objEvidencia);
    }
  }

  const recsTexto = (h.recomendacionesPreliminares || []).join(" ");

  // Observación preliminar pendiente de validación profesional (nunca confirmada automáticamente)
  const obsId = "obs-origen-pre-" + h.id;
  const idxObs = state.observaciones.findIndex(o => o && (o.id === obsId || o.hallazgoOrigenId === h.id));
  const nuevaObs = {
    id: obsId,
    evidenciaId: evidenciaAsociadaId,
    tipo: "HIPOTESIS",
    origen: "MODO_PRELIMINAR_LAF",
    hallazgoOrigenId: h.id,
    decision: "PENDIENTE",
    estado: "PENDIENTE_VALIDACION",
    confirmado: false,
    descripcion: "[Propuesta preliminar — " + h.disciplina + "] " + h.evidenciaObservada,
    texto: "[Propuesta preliminar — " + h.disciplina + "] " + h.evidenciaObservada +
      " | Riesgo potencial: " + h.riesgoPotencial +
      " | Recomendaciones preliminares: " + recsTexto +
      " | Verificar en terreno: " + (h.informacionFaltaVerificar || []).join("; ")
  };
  if (idxObs >= 0) state.observaciones[idxObs] = nuevaObs;
  else state.observaciones.push(nuevaObs);

  // Factor preliminar pendiente de validación profesional (nunca confirmado automáticamente)
  const facId = "fac-origen-pre-" + h.id;
  const idxFac = state.factores.findIndex(f => f && (f.id === facId || f.hallazgoOrigenId === h.id));
  const nuevoFac = {
    id: facId,
    evidenciaId: evidenciaAsociadaId,
    zona: sectorTexto ? (h.disciplina + " (" + sectorTexto + ")") : h.disciplina,
    peligro: h.titulo,
    efecto: h.riesgoPotencial,
    descripcion: h.evidenciaObservada,
    recomendacion: recsTexto,
    recomendacionPreliminar: recsTexto,
    accionInmediataSugerida: h.accionInmediataSugerida,
    verificacionPendiente: (h.informacionFaltaVerificar || []).join("; "),
    justificacion: "Propuesta preliminar originada en hallazgo " + h.id + ". Pendiente de validación profesional.",
    nivelAtencionPreliminar: h.nivelAtencionPreliminar,
    origen: "MODO_PRELIMINAR_LAF",
    hallazgoOrigenId: h.id,
    decision: "PENDIENTE",
    estado: "PENDIENTE_VALIDACION",
    confirmado: false
  };
  if (idxFac >= 0) state.factores[idxFac] = nuevoFac;
  else state.factores.push(nuevoFac);

  // Condición preliminar de seguridad/higiene pendiente de validación
  const segId = "seg-origen-pre-" + h.id;
  const idxSeg = state.seguridad.findIndex(s => s && (s.id === segId || s.hallazgoOrigenId === h.id));
  const nuevaSeg = {
    id: segId,
    evidenciaId: evidenciaAsociadaId,
    hallazgoOrigenId: h.id,
    categoria: h.disciplina,
    sector: sectorTexto,
    tipo: h.nivelAtencionPreliminar,
    peligro: h.titulo,
    descripcion: h.evidenciaObservada + " — Riesgo potencial: " + h.riesgoPotencial,
    recomendacion: recsTexto + (h.accionInmediataSugerida ? (" | Acción sugerida: " + h.accionInmediataSugerida) : ""),
    origen: "MODO_PRELIMINAR_LAF",
    decision: "PENDIENTE",
    confirmado: false
  };
  if (idxSeg >= 0) state.seguridad[idxSeg] = nuevaSeg;
  else state.seguridad.push(nuevaSeg);

  // Medida preventiva preliminar sugerida
  const accId = "acc-origen-pre-" + h.id;
  if (recsTexto || h.accionInmediataSugerida) {
    const idxAcc = state.accionesCorrectivas.findIndex(a => a && (a.id === accId || a.hallazgoOrigenId === h.id));
    const nuevaAcc = {
      id: accId,
      evidenciaId: evidenciaAsociadaId,
      hallazgoOrigenId: h.id,
      metodo: h.disciplina,
      descripcion: "[Preliminar] " + (h.accionInmediataSugerida ? (h.accionInmediataSugerida + " — ") : "") + recsTexto,
      medida: "[Preliminar] " + (h.accionInmediataSugerida ? (h.accionInmediataSugerida + " — ") : "") + recsTexto,
      responsable: "A definir tras verificación en el sector",
      fechaRegistro: new Date().toISOString().slice(0, 10),
      estado: "PROPUESTA_PRELIMINAR",
      observaciones: "Origen: " + h.id + (sectorTexto ? (" (" + sectorTexto + ")") : "")
    };
    if (idxAcc >= 0) state.accionesCorrectivas[idxAcc] = nuevaAcc;
    else state.accionesCorrectivas.push(nuevaAcc);
  }

  const idxOrig = state.hallazgosPreliminaresOrigen.findIndex(x => x && x.id === h.id);
  const metaOrigen = {
    ...h,
    sector: sectorTexto,
    evidenciaId: evidenciaAsociadaId,
    tieneFotografia: tieneFoto,
    fechaTransferencia: new Date().toISOString()
  };
  if (idxOrig >= 0) state.hallazgosPreliminaresOrigen[idxOrig] = metaOrigen;
  else state.hallazgosPreliminaresOrigen.push(metaOrigen);

  return {
    ok: true,
    yaConvertido: yaEstabaEnCaso,
    casoNuevoId: state.id,
    nombreCaso: state.caso,
    tareaInicial: state.tarea,
    evidenciaId: evidenciaAsociadaId,
    tieneFotografia: tieneFoto,
    hallazgoOrigenId: h.id,
    observacionCreadaId: obsId,
    factorCreadoId: facId,
    seguridadCreadaId: segId,
    accionCreadaId: accId,
    evidenciasTotalesEnCaso: state.evidencias.length,
    datosConfirmadosModificados: false,
    calculosEjecutados: 0
  };
}

/**
 * Verifica que el borrador leído nuevamente desde IndexedDB contenga efectivamente
 * todos los datos esperados de la conversión antes de marcar el hallazgo como convertido.
 */
export function verificarBorradorConvertidoLeido(borradorLeido = null, { hallazgoId = "", tituloEsperado = "", esperabaFoto = false } = {}) {
  if (!borradorLeido || typeof borradorLeido !== "object") {
    return { valido: false, motivo: "No se pudo recuperar el borrador convertido desde IndexedDB." };
  }
  if (tituloEsperado && String(borradorLeido.caso || "").trim() !== String(tituloEsperado).trim()) {
    return { valido: false, motivo: "El nombre del caso en IndexedDB no coincide con el título del hallazgo convertido." };
  }
  if (hallazgoId && !String(borradorLeido.contexto || "").includes(hallazgoId)) {
    return { valido: false, motivo: "El contexto guardado en IndexedDB no contiene el identificador de trazabilidad del hallazgo (" + hallazgoId + ")." };
  }
  if (!Array.isArray(borradorLeido.observaciones) || borradorLeido.observaciones.length === 0) {
    return { valido: false, motivo: "El borrador guardado en IndexedDB no contiene la observación preliminar." };
  }
  if (borradorLeido.observaciones.some(o => o && o.hallazgoOrigenId === hallazgoId && o.confirmado === true)) {
    return { valido: false, motivo: "Error de integridad: la observación preliminar quedó marcada como confirmada automáticamente." };
  }
  if (esperabaFoto && (!Array.isArray(borradorLeido.evidencias) || borradorLeido.evidencias.length === 0)) {
    return { valido: false, motivo: "La fotografía original no quedó asociada en las evidencias del borrador en IndexedDB." };
  }
  return { valido: true, motivo: "OK" };
}

/**
 * Ejecuta el flujo transaccional completo de conversión respetando el orden estricto:
 * 1. Verificar y resguardar borrador técnico activo en IndexedDB (con o sin fotos).
 * 2. Preparar e hidratar el estado técnico convertido.
 * 3. Guardar el nuevo borrador en IndexedDB.
 * 4. Leer nuevamente el borrador desde IndexedDB y verificar que contiene los datos esperados.
 * 5. Recién después invocar registrarConversionExitosaFn (localStorage / marca de convertido).
 */
export async function ejecutarConversionTransaccionalHallazgo({
  stateActual = {},
  hallazgo = {},
  opcionesTransferencia = {},
  guardarCasoResguardoFn = null,
  verificarCasoResguardoFn = null,
  hidratarFormularioFn = null,
  guardarBorradorFn = null,
  leerBorradorFn = null,
  registrarConversionExitosaFn = null
} = {}) {
  const h = normalizarHallazgoPreliminar(hallazgo);

  // Paso 0: Si ya es exactamente el mismo hallazgo convertido y no se pidió forzar actualización, advertir sin tocar nada
  const yaConvertidoEnEstado =
    stateActual &&
    (stateActual.hallazgoOrigenId === h.id ||
      (Array.isArray(stateActual.hallazgosPreliminaresOrigen) && stateActual.hallazgosPreliminaresOrigen.some(x => x && x.id === h.id)));

  if (yaConvertidoEnEstado && !opcionesTransferencia.forzarActualizacionExistente) {
    return {
      ok: false,
      yaConvertido: true,
      hallazgoOrigenId: h.id,
      casoExistenteId: stateActual.id || ("caso-laf-" + h.id),
      advertencia: "El hallazgo preliminar (" + h.id + ") ya fue convertido en el caso técnico actual."
    };
  }

  // Paso 1: Si existe un borrador técnico activo de otro caso (tenga o no fotografías), resguardarlo en IndexedDB
  let infoResguardo = { resguardado: false };
  if (!yaConvertidoEnEstado && tieneContenidoBorradorTecnico(stateActual)) {
    infoResguardo = await resguardarBorradorActivoAntesDeConvertir({
      stateActual,
      guardarCasoFn: guardarCasoResguardoFn,
      verificarCasoFn: verificarCasoResguardoFn
    });
  }

  // Paso 2: Preparar la conversión sobre un objeto de trabajo (para no destruir stateActual si falla la persistencia)
  const estadoTrabajo = yaConvertidoEnEstado
    ? JSON.parse(JSON.stringify(stateActual))
    : {};

  const resTransfer = transferirHallazgoAEvaluacionTecnica(estadoTrabajo, h, {
    ...opcionesTransferencia,
    aislarDeBorradorAnterior: !yaConvertidoEnEstado
  });

  if (!resTransfer.ok) {
    return resTransfer;
  }

  // Paso 3: Hidratar controles y asociar fotografía si se proveyó callback de UI
  if (typeof hidratarFormularioFn === "function") {
    await hidratarFormularioFn(estadoTrabajo, resTransfer);
  }

  // Paso 4: Guardar el borrador convertido en IndexedDB
  if (typeof guardarBorradorFn !== "function") {
    throw new Error("No está disponible la función para guardar el borrador en IndexedDB.");
  }
  await guardarBorradorFn(estadoTrabajo);

  // Paso 5: Leer nuevamente el borrador desde IndexedDB y verificar integridad de los datos
  if (typeof leerBorradorFn !== "function") {
    throw new Error("No está disponible la función para verificar la lectura del borrador desde IndexedDB.");
  }
  const borradorLeido = await leerBorradorFn();
  const verif = verificarBorradorConvertidoLeido(borradorLeido, {
    hallazgoId: h.id,
    tituloEsperado: h.titulo,
    esperabaFoto: resTransfer.tieneFotografia
  });

  if (!verif.valido) {
    throw new Error("Verificación post-guardado fallida: " + verif.motivo + " No se marcó el hallazgo como convertido.");
  }

  // Sincronizar stateActual en memoria recién tras confirmar la persistencia
  for (const k of Object.keys(stateActual)) {
    delete stateActual[k];
  }
  Object.assign(stateActual, JSON.parse(JSON.stringify(borradorLeido)));

  // Paso 6: Recién ahora registrar la conversión en localStorage y marcar el hallazgo como convertido
  if (typeof registrarConversionExitosaFn === "function") {
    await registrarConversionExitosaFn({
      hallazgoId: h.id,
      casoId: stateActual.id,
      nombreCaso: stateActual.caso,
      estadoVerificado: stateActual
    });
  }

  return {
    ...resTransfer,
    resguardoPrevio: infoResguardo,
    verificadoEnIndexedDB: true
  };
}

export function generarFichaAnalisisPreliminarHTML({
  referenciaSector = "",
  fotoDataUrl = "",
  resultado = { sintesisCliente: "", hallazgos: [] }
} = {}) {
  const bloques = (resultado.hallazgos || []).map(h => {
    const itemsRec = (h.recomendacionesPreliminares || []).map(r => `<li>${escaparHTML(r)}</li>`).join("");
    const itemsVerif = (h.informacionFaltaVerificar || []).map(v => `<li>${escaparHTML(v)}</li>`).join("");
    return `
      <article class="card ${h.esAlertaPrioritaria ? "alerta" : ""}">
        <div class="card-head">
          <strong>${escaparHTML(h.titulo)}</strong>
          <span class="tag">${escaparHTML(h.nivelAtencionPreliminar)}</span>
        </div>
        <p><strong>Hallazgo observado:</strong> ${escaparHTML(h.evidenciaObservada)}</p>
        <p><strong>Riesgo potencial (inferencia):</strong> ${escaparHTML(h.riesgoPotencial)}</p>
        <div class="rec-box">
          <strong>Recomendaciones preliminares:</strong>
          <ul>${itemsRec}</ul>
        </div>
        <p><strong>Acción sugerida:</strong> ${escaparHTML(h.accionInmediataSugerida)}</p>
        ${itemsVerif ? `<div><strong>Información que requiere verificación profesional:</strong><ul>${itemsVerif}</ul></div>` : ""}
        <p class="limitacion"><strong>Alcance / limitación de la interpretación visual:</strong> ${escaparHTML(h.confianzaLimitacionVisual)}</p>
      </article>
    `;
  }).join("\n");

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>Orientación Preliminar de Recorrida — LAF</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 24px; line-height: 1.5; }
    .contenedor { max-width: 920px; margin: 0 auto; background: #fff; padding: 26px; border-radius: 14px; box-shadow: 0 4px 18px rgba(15,23,42,0.08); }
    .aviso { background: #fffbeb; border: 1px solid #fde68a; border-left: 5px solid #d97706; padding: 10px 14px; border-radius: 8px; font-size: 13px; margin-bottom: 16px; }
    .grid { display: grid; grid-template-columns: 280px 1fr; gap: 18px; align-items: start; }
    @media (max-width: 720px) { .grid { grid-template-columns: 1fr; } }
    .foto { width: 100%; max-height: 360px; object-fit: contain; border-radius: 10px; border: 1px solid #cbd5e1; background: #0f172a; }
    .card { border: 1px solid #cbd5e1; border-left: 6px solid #0284c7; border-radius: 10px; padding: 14px; margin-bottom: 14px; }
    .card.alerta { border-left-color: #dc2626; background: #fff5f5; }
    .card-head { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
    .tag { background: #fee2e2; color: #991b1b; font-size: 12px; font-weight: 700; padding: 2px 8px; border-radius: 6px; }
    .rec-box { background: #fefce8; border: 1px solid #facc15; border-left: 4px solid #eab308; padding: 10px 12px; border-radius: 8px; margin: 8px 0; }
    .rec-box ul { margin: 4px 0 0 18px; padding: 0; }
    .limitacion { font-size: 12.5px; color: #475569; border-top: 1px dashed #cbd5e1; padding-top: 6px; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="contenedor">
    <h1 style="margin:0 0 4px 0;font-size:20px">ORIENTACIÓN PRELIMINAR DE RECORRIDA — LAF</h1>
    <div style="font-size:13px;color:#475569;margin-bottom:12px">${escaparHTML(referenciaSector || "Relevamiento visual inicial")}</div>
    <div class="aviso">
      <strong>Nota técnica:</strong> El nivel de atención y las recomendaciones expuestas tienen carácter estrictamente preliminar a partir de una observación visual. No constituyen una matriz de riesgo formal ni reemplazan la evaluación técnica presencial.
    </div>
    <div class="grid">
      <div>${fotoDataUrl ? `<img src="${fotoDataUrl}" alt="Evidencia observada" class="foto">` : ""}</div>
      <div>${bloques}</div>
    </div>
  </div>
</body>
</html>`;
}
