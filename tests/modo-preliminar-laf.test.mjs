import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  analizarFotografiaModoPreliminar,
  extraerMensajeErrorLegible,
  mensajeServicioIA,
  continuarConFotoEnEvaluacionTecnica,
  procesarRespuestaModoPreliminar,
  tieneContenidoBorradorTecnico,
  resguardarBorradorActivoAntesDeConvertir,
  construirContextoDesdeHallazgoPreliminar,
  construirPromptModoPreliminar,
  transferirHallazgoAEvaluacionTecnica,
  verificarBorradorConvertidoLeido,
  ejecutarConversionTransaccionalHallazgo,
  generarFichaAnalisisPreliminarHTML
} from "../app/modoPreliminarLAF.js";
import { calcularREBA } from "../app/modules/reba.js";
import { calcularRULA } from "../app/modules/rula.js";
import { transformarEntradaObservacionalRULA } from "../app/rulaDatos.js";
import { calcularNIOSH } from "../app/modules/niosh.js";
import { generarInformeTecnicoHTML } from "../app/informeTecnico.js";
import {validGeminiRequest} from '../api/gemini.js';

function crearRepositorioCasosMemoria(){return {borrador:null,casos:new Map()}}

test("los prompts de IA auditan el EPP biológico y mantienen riesgos eléctricos y edilicios", async () => {
  const preliminary=construirPromptModoPreliminar();
  assert.match(preliminary,/clase 6\.2/);
  assert.match(preliminary,/protección ocular\/facial/);
  assert.match(preliminary,/camisolín impermeable/);
  assert.match(preliminary,/ALERTA PRIORITARIA DE HIGIENE Y SEGURIDAD/);
  assert.match(preliminary,/NO_DETERMINABLE/);
  const html=readFileSync(new URL("../app/index.html",import.meta.url),"utf8");
  assert.match(html,/AUDITORÍA OBLIGATORIA DE EPP/);
  assert.match(html,/Tablero eléctrico \/ Riesgo eléctrico/);
  assert.match(html,/condiciones edilicias claramente observables/);
});

test('el 404 de IA muestra el mensaje solicitado sin filtrar detalles del servidor', async()=>{
  await assert.rejects(analizarFotografiaModoPreliminar({base64Data:'AA==',fetchImpl:async()=>({ok:false,status:404,text:async()=>'<html>stack secreto</html>',headers:{get:()=> 'text/html'}})}),error=>{
    assert.match(error.message,/Servicio de IA no disponible \(404: servicio no disponible\)\./);
    assert.doesNotMatch(error.message,/stack secreto|<html/i);
    return true;
  });
});

test('una respuesta HTML inesperada de IA se convierte en un mensaje simple', async()=>{
  await assert.rejects(analizarFotografiaModoPreliminar({base64Data:'AA==',fetchImpl:async()=>({ok:true,status:200,text:async()=>'<html>servidor interno</html>',headers:{get:()=> 'text/html'}})}),error=>{
    assert.match(error.message,/200: respuesta no JSON/i);
    assert.doesNotMatch(error.message,/servidor interno|<html/i);
    return true;
  });
});

test('el estado 403 muestra motivo legible derivado solo del código seguro',()=>{
  assert.equal(mensajeServicioIA(403,'ORIGIN_NOT_ALLOWED'),'Servicio de IA no disponible (403: origen no permitido).');
});

test('continuar manualmente transfiere el archivo original a Evaluación técnica antes de cambiar de modo',async()=>{
  const archivo={name:'foto-operaria.jpg',arrayBuffer:async()=>new ArrayBuffer(0)};let recibido=null,modoTecnico=false;
  const evidencia=await continuarConFotoEnEvaluacionTecnica({archivo,nombreArchivo:archivo.name,bridge:{async cargarFotoDesdeModoPreliminar(file,descripcion){recibido={file,descripcion};return {id:'ev-manual',archivoNombre:file.name}}},alAbrirTecnica:()=>{modoTecnico=true}});
  assert.equal(recibido.file,archivo);assert.match(recibido.descripcion,/foto-operaria\.jpg/);
  assert.equal(evidencia.id,'ev-manual');assert.equal(modoTecnico,true);
});

test('continuar manualmente reconstruye un File si el original ya no está disponible',async()=>{
  const generated={name:'recuperada.jpg',arrayBuffer:async()=>new ArrayBuffer(0)};let conversionArguments=null,used=null;
  await continuarConFotoEnEvaluacionTecnica({dataUrl:'data:image/jpeg;base64,AA==',nombreArchivo:generated.name,convertirDataUrlAFile:(...args)=>{conversionArguments=args;return generated},bridge:{async cargarFotoDesdeModoPreliminar(file){used=file;return {id:'ev-recovered'}}}});
  assert.deepEqual(conversionArguments,['data:image/jpeg;base64,AA==','recuperada.jpg']);assert.equal(used,generated);
});

test('el análisis preliminar reintenta una sola vez ante 503/504 y conserva el error final',async()=>{
  let calls=0,retries=0;
  await assert.rejects(analizarFotografiaModoPreliminar({base64Data:'AA==',onRetry:()=>retries++,fetchImpl:async()=>({ok:false,status:++calls===1?503:504,text:async()=>JSON.stringify({error:{code:'GEMINI_TIMEOUT',message:'detalle interno'}}),headers:{get:()=> 'application/json'}})}),error=>{
    assert.match(error.message,/504: tiempo de espera agotado/);
    assert.doesNotMatch(error.message,/detalle interno/);
    return true;
  });
  assert.equal(calls,2);assert.equal(retries,1);
});
async function guardarBorradorActivo(repo,state){repo.borrador=structuredClone(state);return true}
async function cargarBorradorActivo(repo){return repo.borrador&&structuredClone(repo.borrador)}
async function guardarCasoConfirmado(repo,state){repo.casos.set(state.id,structuredClone(state));return {id:state.id}}
async function cargarCasoConfirmado(repo,id){return repo.casos.has(id)&&structuredClone(repo.casos.get(id))}

test("El editor técnico expone el bridge LAF con acceso real a estado, IndexedDB y recuperación antes del módulo preliminar", () => {
  const html = readFileSync(new URL("../app/index.html", import.meta.url), "utf8");
  const posicionBridge = html.indexOf("window.__LAF_BRIDGE_TECNICO__={");
  const posicionModuloPreliminar = html.indexOf('id="scriptModoPreliminarLAF"');
  assert.ok(posicionBridge >= 0, "El bridge debe asignarse en el editor técnico");
  assert.ok(posicionModuloPreliminar > posicionBridge, "El bridge debe existir antes de inicializar la UI preliminar");
  for (const contrato of ["obtenerCopiaEstadoActual", "resguardarEstadoActualEnCasos", "verificarCasoResguardadoEnCasos", "aplicarEstadoConvertidoYPersistirEnBorrador", "leerBorradorDesdeIndexedDB"]) {
    assert.ok(html.includes(contrato), "Falta método del bridge: " + contrato);
  }
  assert.match(html, /persistenciaCaso\.saveCase\(state\)/);
  assert.match(html, /persistenciaCaso\.saveDraft\(state\)/);
  assert.match(html, /persistenciaCaso\.loadDraft\(state\)/);
  assert.match(html, /persistenciaCaso\.openCase\(state\.id\)/);
});

test("Caso A y Caso B — Recorrida comercial y Gabinete de incendio sin manguera: genera alerta prudente, recomendación y solicitud de verificación", async () => {
  const mockFetch = async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify({
      candidates: [{
        content: {
          parts: [{
            text: JSON.stringify({
              sintesisCliente: "Se advierte un gabinete contra incendios abierto sin manguera visible en su interior.",
              hallazgos: [{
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
                informacionFaltaVerificar: ["Estado real del equipo en el sector", "Motivo de ausencia aparente de la manguera"],
                confianzaLimitacionVisual: "La imagen permite detectar una posible ausencia de la manguera, pero no conocer el estado completo del sistema."
              }]
            })
          }]
        }
      }]
    })
  });

  const analisis = await analizarFotografiaModoPreliminar({
    mimeType: "image/jpeg",
    base64Data: "BASE64_FOTO_GABINETE",
    fetchImpl: mockFetch
  });

  assert.equal(analisis.hallazgos.length, 1);
  const h = analisis.hallazgos[0];
  assert.ok(h.titulo.includes("POSIBLE FALTANTE DE ELEMENTO DE PROTECCIÓN CONTRA INCENDIOS"));
  assert.ok(h.nivelAtencionPreliminar.includes("Preliminar"));
  assert.equal(h.esMatrizRiesgoFormal, false);
  assert.equal(h.puntuacionMetodo, null);
});

test("Caso B.2 — Compatibilidad con respuesta estructurada de api/gemini.js ({ observaciones, factores, seguridad })", () => {
  const respuestaProxyLocal = {
    resumen: "Inspección de gabinete de incendio en pasillo hospitalario.",
    observaciones: [{ texto: "Gabinete de incendio abierto sin manguera visible en su interior." }],
    seguridad: [{
      categoria: "Protección contra incendios",
      descripcion: "Gabinete abierto sin manguera en la cuna soporte.",
      recomendacion: "Verificar disponibilidad inmediata de la manguera y restituir condición operativa."
    }],
    factores: []
  };

  const procesado = procesarRespuestaModoPreliminar(respuestaProxyLocal);
  assert.ok(procesado.hallazgos.length >= 1);
  assert.equal(procesado.hallazgos[0].esAlertaPrioritaria, true);
  assert.ok(procesado.hallazgos[0].titulo.includes("PROTECCIÓN CONTRA INCENDIOS"));
});

test("Caso C — Evaluación técnica: RULA, REBA y NIOSH continúan funcionando con sus contratos reales", () => {
  const resReba = calcularREBA({
    neckAngulo: 20, neckSentido: "FLEXION", neckRotacion: false, neckLateral: false,
    trunkAngulo: 30, trunkSentido: "FLEXION", trunkRotacion: false, trunkLateral: false,
    legsApoyo: "BILATERAL_SIMETRICO", legsFlexion: "30_60",
    upperArmAngulo: 50, upperArmSentido: "FLEXION", upperArmHombroElevado: false, upperArmAbduccion: false, upperArmApoyo: false,
    lowerArmAngulo: 80, wristAngulo: 10, wristDesviacion: "NINGUNA",
    cargaKg: 2, cargaBrusca: false, acoplamiento: "BUENO",
    actividad: { estatica: true, repetitiva: false, cambiosRapidos: false }
  });
  assert.equal(typeof resReba.valorPrincipal, "number");
  assert.ok(resReba.valorPrincipal >= 1 && resReba.valorPrincipal <= 15);
  assert.equal(typeof resReba.nivelRiesgo, "string");
  assert.equal(typeof resReba.detalle.scoreA, "number");
  assert.equal(typeof resReba.detalle.scoreB, "number");
  assert.equal(typeof resReba.detalle.scoreC, "number");

  const obsRula = {
    "rula.ua.izq.angulo": { valor: 35 }, "rula.ua.der.angulo": { valor: 35 },
    "rula.ua.izq.sentido": { valor: "FLEXION" }, "rula.ua.der.sentido": { valor: "FLEXION" },
    "rula.ua.izq.hombroElevado": { valor: false }, "rula.ua.der.hombroElevado": { valor: false },
    "rula.ua.izq.abduccion": { valor: false }, "rula.ua.der.abduccion": { valor: false },
    "rula.ua.izq.apoyo": { valor: false }, "rula.ua.der.apoyo": { valor: false },
    "rula.antebrazo.izq.angulo": { valor: 75 }, "rula.antebrazo.der.angulo": { valor: 75 },
    "rula.antebrazo.izq.posicion": { valor: "NEUTRA" }, "rula.antebrazo.der.posicion": { valor: "NEUTRA" },
    "rula.muneca.izq.angulo": { valor: 5 }, "rula.muneca.der.angulo": { valor: 5 },
    "rula.muneca.izq.desviacion": { valor: "NINGUNA" }, "rula.muneca.der.desviacion": { valor: "NINGUNA" },
    "rula.giroMuneca.izq": { valor: "MEDIA" }, "rula.giroMuneca.der": { valor: "MEDIA" },
    "rula.cuello.angulo": { valor: 12 }, "rula.cuello.sentido": { valor: "FLEXION" },
    "rula.cuello.rotacion": { valor: false }, "rula.cuello.lateral": { valor: false },
    "rula.tronco.angulo": { valor: 15 }, "rula.tronco.sentido": { valor: "FLEXION" },
    "rula.tronco.rotacion": { valor: false }, "rula.tronco.lateral": { valor: false },
    "rula.piernas": { valor: "DE_PIE_SIMETRICO" },
    "rula.actividad.estatica": { valor: false }, "rula.actividad.repetitiva": { valor: false },
    "rula.fuerza": { valor: "<2KG_INTERMITENTE" }
  };
  const { entradaRULA } = transformarEntradaObservacionalRULA(obsRula);
  const resRula = calcularRULA(entradaRULA);
  assert.ok(resRula.valorPrincipal >= 1 && resRula.valorPrincipal <= 7);

  const resNiosh = calcularNIOSH({
    H: 30, V: 75, D: 25, A: 0, F: 1, load: 10,
    duration: "Corta (≤1h)", coupling: "Bueno",
    unaMano: false, sentadoArrodillado: false, cargaInestable: false
  });
  assert.equal(resNiosh.aplicable, true);
});

test("Caso D y E — Conversión a evaluación técnica e Informe técnico", () => {
  const estado = { evidencias: [{ id: "E1" }], observaciones: [], factores: [], datos: [], resultados: [] };
  const t = transferirHallazgoAEvaluacionTecnica(estado, {
    id: "h1",
    titulo: "Alerta Incendio",
    evidenciaObservada: "Gabinete sin manguera",
    riesgoPotencial: "Falta de medio de extinción"
  }, { evidenciaId: "E1" });
  assert.equal(t.ok, true);
  assert.equal(estado.datos.length, 0);
  assert.equal(estado.observaciones[0].confirmado, false);

  const html = generarInformeTecnicoHTML({
    caso: "Caso Test",
    tarea: "Tarea Test",
    evidencias: [{ id: "E1", descripcion: "Foto", dataUrl: "data:image/jpeg;base64,AAAA" }],
    resultados: []
  });
  assert.ok(html.includes("Caso Test"));
});

test("Caso F — Errores estructurados (objetos anidados, cuota 429, respuestas vacías) NUNCA devuelven [object Object]", async () => {
  // 1. Cuando payload.error es un objeto anidado (causa exacta del bug reportado en el navegador)
  const mockErrorObjeto = async () => ({
    ok: false,
    status: 502,
    text: async () => JSON.stringify({
      error: {
        code: 400,
        message: "Invalid image payload or unsupported model",
        status: "INVALID_ARGUMENT"
      }
    })
  });

  await assert.rejects(
    async () => {
      await analizarFotografiaModoPreliminar({
        mimeType: "image/jpeg",
        base64Data: "BASE64_TEST",
        fetchImpl: mockErrorObjeto
      });
    },
    (err) => {
      assert.ok(!err.message.includes("[object Object]"), "Prohibido mostrar [object Object]: " + err.message);
      assert.match(err.message,/Servicio de IA no disponible \(502: error no detallado\)\./);
      assert.ok(!err.message.includes("Invalid image payload or unsupported model"),'no debe exponer el mensaje recibido del proveedor');
      return true;
    }
  );

  // 2. Verificación directa de extraerMensajeErrorLegible con distintos objetos complejos
  const msg1 = extraerMensajeErrorLegible({ error: { message: "Quota exceeded", code: 429 } }, 429);
  assert.ok(!msg1.includes("[object Object]"));
  assert.ok(msg1.includes("Quota exceeded"));
  assert.ok(msg1.includes("429"));
});

test("Caso G — Validación estricta del payload enviado a /api/gemini: solo envía contents y generationConfig (sin campos prohibidos)", async () => {
  let cuerpoRecibido = null;
  const mockFetch = async (_url, options) => {
    cuerpoRecibido = JSON.parse(options.body);
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                sintesisCliente: "Prueba de esquema limpio",
                hallazgos: [{
                  titulo: "ALERTA PRELIMINAR — VERIFICACIÓN DE GABINETE",
                  disciplina: "Protección contra incendios",
                  nivelAtencionPreliminar: "ATENCIÓN INMEDIATA (Preliminar)",
                  evidenciaObservada: "Gabinete abierto.",
                  riesgoPotencial: "Falta de disponibilidad.",
                  recomendacionesPreliminares: ["Verificar en el lugar."],
                  accionInmediataSugerida: "Avisar a mantenimiento."
                }]
              })
            }]
          }
        }]
      })
    };
  };

  await analizarFotografiaModoPreliminar({
    mimeType: "image/jpeg",
    base64Data: "AQID",
    nombreArchivo: "gabinete-coronaria.jpeg",
    contextoBreve: "Unidad Coronaria",
    fetchImpl: mockFetch
  });

  assert.ok(cuerpoRecibido && typeof cuerpoRecibido === "object");
  assert.equal(validGeminiRequest(cuerpoRecibido),true,'el cuerpo que armó el modo preliminar debe pasar la lista blanca del endpoint');
  const clavesNivelSuperior = Object.keys(cuerpoRecibido);
  assert.deepEqual(clavesNivelSuperior.sort(), ["contents", "generationConfig"], "No debe enviar modoPreliminar, caso, tarea, contexto ni evidencias como claves de primer nivel");

  for (const prohibida of ["modoPreliminar", "caso", "tarea", "contexto", "evidencias"]) {
    assert.equal( Object.prototype.hasOwnProperty.call(cuerpoRecibido, prohibida), false, "Clave prohibida detectada: " + prohibida);
  }

  const partes = cuerpoRecibido.contents[0].parts;
  assert.equal(partes.length, 2);
  assert.ok(partes[0].text.includes("Unidad Coronaria"), "El contexto opcional debe ir dentro del prompt de texto");
  assert.equal(partes[1].inline_data.mime_type, "image/jpeg");
  assert.equal(partes[1].inline_data.data, "AQID");
});

test("Caso L (Regresión) — Caso A con fotos de limpieza de vidrios y pose NO contamina la evaluación técnica al convertir el Hallazgo B (gabinete de incendio)", () => {
  // 1. Estado del borrador activo que tenía cargado el Caso A de prueba anterior
  const borradorActivoConCasoA = {
    id: "caso-a-vidrios",
    caso: "Caso A — Limpieza de vidrios",
    tarea: "Limpieza manual de paños vidriados",
    contexto: "Contexto del caso A",
    evidencias: [
      { id: "E1", descripcion: "E1 modelo limpiando", nombre: "WhatsApp Image 2026-10-20 at 10.40.01.jpeg", dataUrl: "data:image/jpeg;base64,FOTO_VIDRIOS_1" },
      { id: "E2", descripcion: "E2 modelo limpiando", nombre: "WhatsApp Image 2026-10-20 at 10.36.52.jpeg", dataUrl: "data:image/jpeg;base64,FOTO_VIDRIOS_2" }
    ],
    estimacionesPosturales: [
      { id: "pose-1", evidenciaId: "E1", etiqueta: "Prueba local de pose — solo visualización", tronco: 18.5, brazo_der: 112.0 }
    ],
    observaciones: [
      { id: "obs-a-1", evidenciaId: "E1", texto: "Brazo elevado limpiando vidrio", decision: "CONFIRMADO" }
    ],
    factores: [
      { id: "fac-a-1", evidenciaId: "E1", zona: "Hombro", peligro: "Elevación de miembro superior" }
    ],
    datos: [
      { key: "rula.ua.der.angulo", valor: 112, evidenciaId: "E1" }
    ],
    resultados: [
      { id: "eval-a-1", metodo: "RULA", evidenciaId: "E1", resultado: { valorPrincipal: 6 } }
    ]
  };

  // Resguardar copia inmutable del Caso A (simulando su conservación en el almacén 'cases' de IndexedDB)
  const casoAGuardadoEnIndexedDB = JSON.parse(JSON.stringify(borradorActivoConCasoA));

  // 2. Hallazgo B generado en Análisis Preliminar (Gabinete de incendio sin manguera)
  const hallazgoB = {
    id: "hallazgo-pre-1793712392677-0",
    titulo: "ALERTA PRELIMINAR — POSIBLE FALTANTE DE ELEMENTO DE PROTECCIÓN CONTRA INCENDIOS",
    disciplina: "Protección contra incendios",
    nivelAtencionPreliminar: "ATENCIÓN INMEDIATA (Preliminar)",
    evidenciaObservada: "El gabinete de incendio metálico de color rojo se encuentra abierto y sin la manguera conectada o guardada en su soporte interior.",
    riesgoPotencial: "La ausencia de la manguera en el gabinete puede comprometer la respuesta rápida ante un principio de incendio.",
    recomendacionesPreliminares: [
      "Verificar presencialmente si la manguera fue retirada temporalmente por mantenimiento.",
      "Gestionar la reposición inmediata del elemento faltante."
    ],
    accionInmediataSugerida: "Solicitar una verificación inmediata por parte del responsable de mantenimiento o seguridad contra incendios de la planta.",
    informacionFaltaVerificar: ["Existencia física y estado actual de la manguera y la lanza"]
  };

  // 3. Convertir Hallazgo B a Evaluación Técnica sobre el estado activo
  const resConversion = transferirHallazgoAEvaluacionTecnica(borradorActivoConCasoA, hallazgoB, {
    evidenciaId: "E1",
    evidenciaDescripcion: "Gabinete de incendio Unidad Coronaria",
    nombreArchivo: "gabinete-incendio.jpeg",
    dataUrl: "data:image/jpeg;base64,FOTO_GABINETE_B",
    referenciaSector: "Unidad Coronaria",
    aislarDeBorradorAnterior: true
  });

  // 4. Verificaciones sobre el nuevo Caso B convertido:
  assert.equal(resConversion.ok, true);
  assert.equal(borradorActivoConCasoA.evidencias.length, 1, "El caso B solo debe tener la evidencia del hallazgo B");
  assert.equal(borradorActivoConCasoA.evidencias[0].nombre, "gabinete-incendio.jpeg");
  assert.ok(!JSON.stringify(borradorActivoConCasoA.evidencias).includes("modelo limpiando"), "Prohibido mostrar fotos de limpieza de vidrios del Caso A");
  assert.equal(borradorActivoConCasoA.estimacionesPosturales.length, 0, "Prohibido conservar 'Prueba local de pose — solo visualización' del Caso A");
  assert.equal(borradorActivoConCasoA.datos.length, 0, "No debe heredar datos confirmados de A ni autoconfirmar nuevos");
  assert.equal(borradorActivoConCasoA.resultados.length, 0, "No debe heredar evaluaciones calculadas de A");
  assert.equal(borradorActivoConCasoA.observaciones.length, 1);
  assert.ok(borradorActivoConCasoA.observaciones[0].texto.includes("gabinete de incendio"));
  assert.equal(borradorActivoConCasoA.observaciones[0].confirmado, false);

  // 5. Verificar que el Caso A resguardado permanece intacto con sus 2 fotos y su pose
  assert.equal(casoAGuardadoEnIndexedDB.evidencias.length, 2);
  assert.equal(casoAGuardadoEnIndexedDB.estimacionesPosturales.length, 1);
});

test("Caso M (Regresión) — Conversión desde hallazgo guardado puebla caso, tarea, contexto, evidencia, observaciones, factores y se refleja en generarInformeTecnicoHTML sin fotos viejas", () => {
  const guardado = {
    id: "hallazgo-pre-1793712392677-0",
    referencia: "Unidad Coronaria",
    fotoDataUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/",
    hallazgo: {
      id: "hallazgo-pre-1793712392677-0",
      titulo: "ALERTA PRELIMINAR — POSIBLE FALTANTE DE ELEMENTO DE PROTECCIÓN CONTRA INCENDIOS",
      disciplina: "Protección contra incendios",
      nivelAtencionPreliminar: "ATENCIÓN INMEDIATA (Preliminar)",
      evidenciaObservada: "El gabinete de incendio metálico de color rojo se encuentra abierto y sin la manguera conectada.",
      riesgoPotencial: "La ausencia de la manguera puede comprometer la respuesta rápida ante un principio de incendio.",
      recomendacionesPreliminares: ["Verificar presencialmente si la manguera fue retirada por mantenimiento."],
      accionInmediataSugerida: "Solicitar una verificación inmediata por parte del responsable de mantenimiento.",
      informacionFaltaVerificar: ["Existencia física y estado actual de la manguera y la lanza"]
    }
  };

  const stateActivo = {
    caso: "Caso Viejo",
    evidencias: [{ id: "E1", descripcion: "E1 modelo limpiando", dataUrl: "data:image/jpeg;base64,VIEJA" }],
    estimacionesPosturales: [{ id: "pose-1", evidenciaId: "E1", etiqueta: "Prueba local de pose — solo visualización" }],
    observaciones: [{ id: "obs-vieja", texto: "Limpiando vidrios" }]
  };

  transferirHallazgoAEvaluacionTecnica(stateActivo, guardado.hallazgo, {
    evidenciaId: "E1",
    evidenciaDescripcion: guardado.referencia + " — " + guardado.hallazgo.titulo,
    dataUrl: guardado.fotoDataUrl,
    nombreArchivo: "gabinete.jpg",
    referenciaSector: guardado.referencia,
    aislarDeBorradorAnterior: true
  });

  const htmlInforme = generarInformeTecnicoHTML(stateActivo);
  assert.ok(htmlInforme.includes("Unidad Coronaria"));
  assert.ok(htmlInforme.includes("POSIBLE FALTANTE DE ELEMENTO DE PROTECCIÓN CONTRA INCENDIOS"));
  assert.ok(htmlInforme.includes("gabinete de incendio metálico de color rojo"));
  assert.ok(htmlInforme.includes("data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/"));
  assert.ok(!htmlInforme.includes("modelo limpiando"));
});

test("Caso N — Conversión desde resultado recién generado y desde historial guardado: nombre = título del hallazgo, tarea vacía, contexto completo y observaciones/factores PENDIENTES", () => {
  const hallazgo = {
    id: "hallazgo-pre-1793712392677-0",
    titulo: "ALERTA PRELIMINAR — POSIBLE FALTANTE DE ELEMENTO DE PROTECCIÓN CONTRA INCENDIOS",
    disciplina: "Protección contra incendios",
    nivelAtencionPreliminar: "ATENCIÓN INMEDIATA (Preliminar)",
    evidenciaObservada: "El gabinete de incendio metálico de color rojo se encuentra abierto y sin la manguera conectada.",
    riesgoPotencial: "La ausencia de la manguera puede comprometer la respuesta rápida ante un principio de incendio.",
    recomendacionesPreliminares: [
      "Verificar presencialmente si la manguera fue retirada temporalmente por mantenimiento.",
      "Gestionar la reposición inmediata del elemento faltante."
    ],
    accionInmediataSugerida: "Solicitar una verificación inmediata por parte del responsable de mantenimiento.",
    informacionFaltaVerificar: ["Existencia física y estado actual de la manguera y la lanza"],
    confianzaLimitacionVisual: "La imagen evidencia la ausencia aparente de la manguera, pero no permite conocer la presión de red."
  };

  const casoTecnico = {};
  const resultado = transferirHallazgoAEvaluacionTecnica(casoTecnico, hallazgo, {
    evidenciaId: "E1",
    dataUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/",
    nombreArchivo: "gabinete-coronaria.jpg",
    referenciaSector: "Unidad Coronaria"
  });

  assert.equal(resultado.ok, true);
  // Regla: Nombre del caso = título del hallazgo
  assert.equal(casoTecnico.caso, "ALERTA PRELIMINAR — POSIBLE FALTANTE DE ELEMENTO DE PROTECCIÓN CONTRA INCENDIOS");
  // Regla: Tarea vacía cuando no fue relevada
  assert.equal(casoTecnico.tarea, "");
  // Regla: Contexto con disciplina, sector, descripción observada, riesgo potencial, recomendaciones, acción sugerida, verificaciones e ID de origen
  assert.ok(casoTecnico.contexto.includes("hallazgo-pre-1793712392677-0"));
  assert.ok(casoTecnico.contexto.includes("Protección contra incendios"));
  assert.ok(casoTecnico.contexto.includes("Unidad Coronaria"));
  assert.ok(casoTecnico.contexto.includes("gabinete de incendio metálico de color rojo"));
  assert.ok(casoTecnico.contexto.includes("comprometer la respuesta rápida"));
  assert.ok(casoTecnico.contexto.includes("Verificar presencialmente si la manguera fue retirada"));
  assert.ok(casoTecnico.contexto.includes("Solicitar una verificación inmediata"));
  assert.ok(casoTecnico.contexto.includes("Existencia física y estado actual de la manguera"));

  // Regla: Fotografía original como evidencia E1 sin duplicados
  assert.equal(casoTecnico.evidencias.length, 1);
  assert.equal(casoTecnico.evidencias[0].id, "E1");
  assert.equal(casoTecnico.evidencias[0].dataUrl, "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/");

  // Regla: Observaciones y factores pendientes, nunca confirmados automáticamente, cero cálculos automáticos
  assert.equal(casoTecnico.observaciones.length, 1);
  assert.equal(casoTecnico.observaciones[0].confirmado, false);
  assert.equal(casoTecnico.observaciones[0].decision, "PENDIENTE");
  assert.equal(casoTecnico.observaciones[0].estado, "PENDIENTE_VALIDACION");
  assert.equal(casoTecnico.factores.length, 1);
  assert.equal(casoTecnico.factores[0].confirmado, false);
  assert.equal(casoTecnico.factores[0].decision, "PENDIENTE");
  assert.equal(casoTecnico.factores[0].estado, "PENDIENTE_VALIDACION");
  assert.equal(casoTecnico.datos.length, 0);
  assert.equal(casoTecnico.resultados.length, 0);
});

test("Caso O — Protección obligatoria del borrador técnico anterior INCLUSO SI NO CONTIENE FOTOGRAFÍAS (y cancelación si falla el resguardo)", async () => {
  const repo = crearRepositorioCasosMemoria();

  // Borrador técnico activo SIN fotografías, pero con observaciones, factores, mediciones y acciones correctivas
  const borradorSinFotos = {
    id: "borrador-sin-fotos-01",
    caso: "Relevamiento Administrativo Sector Farmacia",
    tarea: "Carga de lotes en estantería",
    contexto: "Turno tarde",
    evidencias: [], // Sin fotografías
    observaciones: [{ id: "obs-1", texto: "Estante superior a 185 cm", decision: "CONFIRMADO" }],
    factores: [{ id: "fac-1", zona: "Hombro", peligro: "Alcance por encima del hombro" }],
    mediciones: [{ id: "med-1", variable: "V", valor: 185, unidad: "cm" }],
    datos: [{ key: "niosh.V", valor: 185 }],
    resultados: [{ id: "res-1", metodo: "NIOSH", resultado: { aplicable: true, valorPrincipal: 1.4 } }],
    accionesCorrectivas: [{ id: "acc-1", descripcion: "Bajar nivel de estiba a 140 cm" }]
  };

  assert.equal(tieneContenidoBorradorTecnico(borradorSinFotos), true, "Debe detectar que el borrador sin fotos tiene contenido valioso");

  // 1. Verificar que si el resguardo falla, se cancela la conversión sin destruir borradorSinFotos
  let marcadoComoConvertido = false;
  await assert.rejects(
    async () => {
      await ejecutarConversionTransaccionalHallazgo({
        stateActual: borradorSinFotos,
        hallazgo: {
          id: "hallazgo-bie-99",
          titulo: "ALERTA GABINETE",
          disciplina: "Protección contra incendios",
          evidenciaObservada: "Gabinete abierto",
          riesgoPotencial: "Riesgo incendio",
          recomendacionesPreliminares: ["Verificar"]
        },
        guardarCasoResguardoFn: async () => {
          throw new Error("Disco lleno / Fallo IndexedDB simulado");
        },
        guardarBorradorFn: async (s) => guardarBorradorActivo(repo, s),
        leerBorradorFn: async () => cargarBorradorActivo(repo),
        registrarConversionExitosaFn: async () => { marcadoComoConvertido = true; }
      });
    },
    /Falló el resguardo del borrador técnico anterior/
  );

  // Confirmar que los datos del borrador sin fotos NO fueron destruidos y que el hallazgo NO se marcó como convertido
  assert.equal(marcadoComoConvertido, false);
  assert.equal(borradorSinFotos.caso, "Relevamiento Administrativo Sector Farmacia");
  assert.equal(borradorSinFotos.observaciones.length, 1);
  assert.equal(borradorSinFotos.mediciones.length, 1);
  assert.equal(borradorSinFotos.accionesCorrectivas.length, 1);

  // 2. Ahora ejecutar con el repositorio operativo y comprobar que el borrador sin fotos queda resguardado e íntegro en IndexedDB
  const txOk = await ejecutarConversionTransaccionalHallazgo({
    stateActual: borradorSinFotos,
    hallazgo: {
      id: "hallazgo-bie-99",
      titulo: "ALERTA GABINETE",
      disciplina: "Protección contra incendios",
      evidenciaObservada: "Gabinete abierto",
      riesgoPotencial: "Riesgo incendio",
      recomendacionesPreliminares: ["Verificar"]
    },
    opcionesTransferencia: {
      dataUrl: "data:image/jpeg;base64,FOTO_BIE",
      referenciaSector: "Unidad Coronaria"
    },
    guardarCasoResguardoFn: async (copia) => guardarCasoConfirmado(repo, copia, []),
    verificarCasoResguardoFn: async (id) => cargarCasoConfirmado(repo, id),
    guardarBorradorFn: async (s) => guardarBorradorActivo(repo, s),
    leerBorradorFn: async () => cargarBorradorActivo(repo),
    registrarConversionExitosaFn: async () => { marcadoComoConvertido = true; }
  });

  assert.equal(txOk.ok, true);
  assert.equal(txOk.resguardoPrevio.resguardado, true);
  assert.equal(marcadoComoConvertido, true);

  const casoAnteriorRecuperado = await cargarCasoConfirmado(repo, txOk.resguardoPrevio.casoResguardadoId);
  assert.ok(casoAnteriorRecuperado, "El borrador anterior sin fotos debe poder recuperarse desde IndexedDB");
  assert.equal(casoAnteriorRecuperado.caso, "Relevamiento Administrativo Sector Farmacia");
  assert.equal(casoAnteriorRecuperado.observaciones.length, 1);
  assert.equal(casoAnteriorRecuperado.accionesCorrectivas.length, 1);
});

test("Caso P — Fallo de persistencia del borrador convertido y posterior reintento exitoso: no marca como convertido en el fallo ni duplica evidencias al reintentar", async () => {
  const repo = crearRepositorioCasosMemoria();
  const stateMemoria = {};
  let registroLocalStorage = null;

  const hallazgo = {
    id: "hallazgo-retry-01",
    titulo: "ALERTA PRELIMINAR — POSIBLE FALTANTE DE ELEMENTO DE PROTECCIÓN CONTRA INCENDIOS",
    disciplina: "Protección contra incendios",
    evidenciaObservada: "Gabinete abierto sin manguera interior.",
    riesgoPotencial: "Falta de respuesta inicial.",
    recomendacionesPreliminares: ["Verificar disponibilidad en pañol."],
    accionInmediataSugerida: "Avisar al responsable de seguridad."
  };

  // Intento 1: Falla guardarBorradorFn
  await assert.rejects(
    async () => {
      await ejecutarConversionTransaccionalHallazgo({
        stateActual: stateMemoria,
        hallazgo,
        opcionesTransferencia: {
          dataUrl: "data:image/jpeg;base64,FOTO_UNICA",
          nombreArchivo: "gabinete.jpg",
          referenciaSector: "Unidad Coronaria"
        },
        guardarBorradorFn: async () => {
          throw new Error("Fallo de escritura en almacén drafts");
        },
        leerBorradorFn: async () => cargarBorradorActivo(repo),
        registrarConversionExitosaFn: async (meta) => { registroLocalStorage = meta; }
      });
    },
    /Fallo de escritura en almacén drafts/
  );

  assert.equal(registroLocalStorage, null, "PROHIBIDO marcar el hallazgo como convertido en localStorage si falló IndexedDB");

  // Intento 2 (Reintento): Ahora IndexedDB guarda y relee correctamente
  const reintento = await ejecutarConversionTransaccionalHallazgo({
    stateActual: stateMemoria,
    hallazgo,
    opcionesTransferencia: {
      dataUrl: "data:image/jpeg;base64,FOTO_UNICA",
      nombreArchivo: "gabinete.jpg",
      referenciaSector: "Unidad Coronaria"
    },
    guardarBorradorFn: async (s) => guardarBorradorActivo(repo, s),
    leerBorradorFn: async () => cargarBorradorActivo(repo),
    registrarConversionExitosaFn: async (meta) => { registroLocalStorage = meta; }
  });

  assert.equal(reintento.ok, true);
  assert.equal(reintento.verificadoEnIndexedDB, true);
  assert.ok(registroLocalStorage !== null, "Recién tras verificar lectura en IndexedDB se registra la conversión");
  assert.equal(stateMemoria.evidencias.length, 1, "No debe duplicar evidencias tras el reintento");
  assert.equal(stateMemoria.observaciones.length, 1, "No debe duplicar observaciones tras el reintento");
  assert.equal(stateMemoria.factores.length, 1, "No debe duplicar factores tras el reintento");
});

test("Caso Q — Conversión repetida y recuperación desde IndexedDB para generar el Informe Técnico completo", async () => {
  const repo = crearRepositorioCasosMemoria();
  const stateMemoria = {};

  const hallazgo = {
    id: "hallazgo-informe-01",
    titulo: "ALERTA PRELIMINAR — POSIBLE FALTANTE DE ELEMENTO DE PROTECCIÓN CONTRA INCENDIOS",
    disciplina: "Protección contra incendios",
    nivelAtencionPreliminar: "ATENCIÓN INMEDIATA (Preliminar)",
    evidenciaObservada: "El gabinete de incendio metálico de color rojo se encuentra abierto y sin la manguera conectada.",
    riesgoPotencial: "La ausencia de la manguera puede comprometer la respuesta rápida ante un principio de incendio.",
    recomendacionesPreliminares: ["Verificar presencialmente si la manguera fue retirada por mantenimiento."],
    accionInmediataSugerida: "Solicitar verificación inmediata al responsable de seguridad."
  };

  await ejecutarConversionTransaccionalHallazgo({
    stateActual: stateMemoria,
    hallazgo,
    opcionesTransferencia: {
      dataUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/",
      nombreArchivo: "gabinete.jpg",
      referenciaSector: "Unidad Coronaria"
    },
    guardarBorradorFn: async (s) => guardarBorradorActivo(repo, s),
    leerBorradorFn: async () => cargarBorradorActivo(repo)
  });

  // Intentar convertir repetidamente el mismo hallazgo sin autorización de sobrescritura
  const intentoDuplicado = await ejecutarConversionTransaccionalHallazgo({
    stateActual: stateMemoria,
    hallazgo,
    guardarBorradorFn: async (s) => guardarBorradorActivo(repo, s),
    leerBorradorFn: async () => cargarBorradorActivo(repo)
  });

  assert.equal(intentoDuplicado.ok, false);
  assert.equal(intentoDuplicado.yaConvertido, true);
  assert.equal(stateMemoria.evidencias.length, 1);

  // Recuperar desde IndexedDB (simulando recarga con F5) y generar el Informe Técnico
  const recuperadoDeIndexedDB = await cargarBorradorActivo(repo);
  assert.ok(recuperadoDeIndexedDB);
  assert.equal(recuperadoDeIndexedDB.caso, "ALERTA PRELIMINAR — POSIBLE FALTANTE DE ELEMENTO DE PROTECCIÓN CONTRA INCENDIOS");
  assert.equal(recuperadoDeIndexedDB.tarea, "");

  const htmlInforme = generarInformeTecnicoHTML(recuperadoDeIndexedDB);
  assert.ok(htmlInforme.includes("ALERTA PRELIMINAR — POSIBLE FALTANTE DE ELEMENTO DE PROTECCIÓN CONTRA INCENDIOS"));
  assert.ok(htmlInforme.includes("Unidad Coronaria"));
  assert.ok(htmlInforme.includes("gabinete de incendio metálico de color rojo"));
  assert.ok(htmlInforme.includes("data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/"));
});

