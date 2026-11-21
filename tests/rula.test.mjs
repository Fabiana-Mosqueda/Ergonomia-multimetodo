import test from 'node:test';
import assert from 'node:assert/strict';
import {calcularRULA} from '../app/modules/rula.js';
import {REQUISITOS_RULA_OBSERVACION,transformarEntradaObservacionalRULA} from '../app/rulaDatos.js';
import {FEATURE_FLAGS} from '../app/modules/featureFlags.js';

// Referencia independiente: matriz C de RULA Smart Form(6).xls,
// planilla académica facilitada por una profesora de la UTN.
// Esta transcripción no equivale a una verificación de la Figura 6 original.
const MATRIZ_C_ESPERADA = [
  [1, 2, 3, 3, 4, 5, 5],
  [2, 2, 3, 4, 4, 5, 5],
  [3, 3, 3, 4, 4, 5, 6],
  [3, 3, 3, 4, 5, 6, 6],
  [4, 4, 4, 5, 6, 7, 7],
  [4, 4, 5, 6, 6, 7, 7],
  [5, 5, 6, 6, 7, 7, 7],
  [5, 5, 6, 7, 7, 7, 7]
];

// Posturas explícitas que producen cada subtotal mediante las tablas A y B
// del módulo. Las pruebas comprueban esos subtotales antes de consultar C.
const POSTURA_A = {
  1: {ua: 1, la: 1, w: 1, wt: 1},
  2: {ua: 1, la: 1, w: 1, wt: 2},
  3: {ua: 1, la: 1, w: 3, wt: 2},
  4: {ua: 1, la: 3, w: 4, wt: 1},
  5: {ua: 2, la: 3, w: 4, wt: 1},
  6: {ua: 4, la: 3, w: 4, wt: 1},
  7: {ua: 5, la: 1, w: 4, wt: 2},
  8: {ua: 6, la: 2, w: 1, wt: 1},
  9: {ua: 6, la: 3, w: 1, wt: 1}
};
const POSTURA_B = {
  1: {neck: 1, trunk: 1, legs: 1},
  2: {neck: 2, trunk: 1, legs: 1},
  3: {neck: 1, trunk: 1, legs: 2},
  4: {neck: 2, trunk: 3, legs: 1},
  5: {neck: 1, trunk: 4, legs: 1},
  6: {neck: 1, trunk: 5, legs: 1},
  7: {neck: 1, trunk: 6, legs: 1},
  8: {neck: 6, trunk: 1, legs: 1},
  9: {neck: 6, trunk: 4, legs: 2}
};

function componentes(modificador) {
  assert.ok(Number.isInteger(modificador) && modificador >= 0 && modificador <= 4);
  return modificador === 4
    ? {musc: 1, force: 3}
    : {musc: 0, force: modificador};
}

function entradaConTotales(scoreC, scoreD, modificadorC = Math.max(0, scoreC - 9), modificadorD = Math.max(0, scoreD - 9)) {
  const a = POSTURA_A[Math.min(scoreC - modificadorC, 9)];
  const b = POSTURA_B[Math.min(scoreD - modificadorD, 9)];
  assert.ok(a, `No hay postura A para Score C=${scoreC} con modificador ${modificadorC}`);
  assert.ok(b, `No hay postura B para Score D=${scoreD} con modificador ${modificadorD}`);
  return {
    izq: {...a, ...componentes(modificadorC)},
    der: {...a, ...componentes(modificadorC)},
    unico: {...b, ...componentes(modificadorD)}
  };
}

function entradaConModificadorCompartido(scoreC, scoreD, modificador) {
  return entradaConTotales(scoreC, scoreD, modificador, modificador);
}

const OBSERVACIONES_BASE = {
  'rula.ua.izq.angulo': 30, 'rula.ua.der.angulo': 30,
  'rula.ua.izq.sentido': 'FLEXION', 'rula.ua.der.sentido': 'FLEXION',
  'rula.ua.izq.hombroElevado': false, 'rula.ua.der.hombroElevado': false,
  'rula.ua.izq.abduccion': false, 'rula.ua.der.abduccion': false,
  'rula.ua.izq.apoyo': false, 'rula.ua.der.apoyo': false,
  'rula.antebrazo.izq.angulo': 80, 'rula.antebrazo.der.angulo': 80,
  'rula.antebrazo.izq.posicion': 'NEUTRA', 'rula.antebrazo.der.posicion': 'NEUTRA',
  'rula.muneca.izq.angulo': 0, 'rula.muneca.der.angulo': 0,
  'rula.muneca.izq.desviacion': 'NINGUNA', 'rula.muneca.der.desviacion': 'NINGUNA',
  'rula.giroMuneca.izq': 'MEDIA', 'rula.giroMuneca.der': 'MEDIA',
  'rula.cuello.angulo': 5, 'rula.cuello.sentido': 'FLEXION',
  'rula.cuello.rotacion': false, 'rula.cuello.lateral': false,
  'rula.tronco.angulo': 0, 'rula.tronco.sentido': 'FLEXION',
  'rula.tronco.rotacion': false, 'rula.tronco.lateral': false,
  'rula.piernas': 'DE_PIE_SIMETRICO',
  'rula.actividad.estatica': false, 'rula.actividad.repetitiva': false,
  'rula.fuerza': '<2KG_INTERMITENTE'
};

function observacionesRULA(overrides = {}) {
  return Object.fromEntries(Object.entries({...OBSERVACIONES_BASE, ...overrides}).map(([key, valor]) => [key, {valor}]));
}

function puntajesObservados(overrides) {
  return transformarEntradaObservacionalRULA(observacionesRULA(overrides)).entradaRULA;
}

function entradaBilateral(scoreAizq, scoreAder, scoreD) {
  const lado = score => ({...POSTURA_A[score], musc: 0, force: 0});
  return {
    izq: lado(scoreAizq),
    der: lado(scoreAder),
    unico: {...POSTURA_B[scoreD], musc: 0, force: 0}
  };
}

test('matriz C coincide en las 56 celdas de la referencia UTN aportada', () => {
  for (let scoreC = 1; scoreC <= 8; scoreC++) {
    for (let scoreD = 1; scoreD <= 7; scoreD++) {
      const resultado = calcularRULA(entradaConTotales(scoreC, scoreD, 0, 0));
      assert.equal(resultado.detalle.scoreC_izq, scoreC, `Score C izquierdo para C=${scoreC}, D=${scoreD}`);
      assert.equal(resultado.detalle.scoreC_der, scoreC, `Score C derecho para C=${scoreC}, D=${scoreD}`);
      assert.equal(resultado.detalle.scoreD, scoreD, `Score D para C=${scoreC}, D=${scoreD}`);
      assert.equal(resultado.valorPrincipal, MATRIZ_C_ESPERADA[scoreC - 1][scoreD - 1], `Matriz C=${scoreC}, D=${scoreD}`);
    }
  }
});

test('orientación de ejes: C=4,D=3 y C=3,D=4 son distintos', () => {
  const c4d3 = calcularRULA(entradaConTotales(4, 3, 0, 0));
  const c3d4 = calcularRULA(entradaConTotales(3, 4, 0, 0));
  assert.equal(c4d3.detalle.scoreC_izq, 4);
  assert.equal(c4d3.detalle.scoreD, 3);
  assert.equal(c4d3.valorPrincipal, 3);
  assert.equal(c3d4.detalle.scoreC_izq, 3);
  assert.equal(c3d4.detalle.scoreD, 4);
  assert.equal(c3d4.valorPrincipal, 4);
});

test('filas C≥8 y columnas D≥7 saturan la matriz 8×7 en entradas alcanzables', () => {
  for (let scoreC = 8; scoreC <= 13; scoreC++) {
    const modificador = Math.max(0, scoreC - 9);
    const resultado = calcularRULA(entradaConModificadorCompartido(scoreC, 7, modificador));
    assert.equal(resultado.detalle.scoreC_izq, scoreC);
    assert.equal(resultado.detalle.scoreD, 7);
    assert.equal(resultado.valorPrincipal, MATRIZ_C_ESPERADA[7][6], `Saturación de fila C=${scoreC}`);
  }

  for (let scoreD = 7; scoreD <= 13; scoreD++) {
    const modificador = Math.max(0, scoreD - 9);
    const resultado = calcularRULA(entradaConModificadorCompartido(8, scoreD, modificador));
    assert.equal(resultado.detalle.scoreC_izq, 8);
    assert.equal(resultado.detalle.scoreD, scoreD);
    assert.equal(resultado.valorPrincipal, MATRIZ_C_ESPERADA[7][6], `Saturación de columna D=${scoreD}`);
  }
});

test('los resultados permanecen entre 1 y 7 para scores válidos alcanzables', () => {
  for (let scoreC = 1; scoreC <= 13; scoreC++) {
    for (let scoreD = 1; scoreD <= 13; scoreD++) {
      const resultado = calcularRULA(entradaConTotales(scoreC, scoreD));
      assert.equal(resultado.detalle.scoreC_izq, scoreC);
      assert.equal(resultado.detalle.scoreD, scoreD);
      assert.ok(Number.isInteger(resultado.valorPrincipal));
      assert.ok(resultado.valorPrincipal >= 1 && resultado.valorPrincipal <= 7);
    }
  }
});

test('los scores finales 1–7 conservan su nivel de acción público', () => {
  const casos = [
    {scoreC: 1, scoreD: 1, final: 1, nivel: 1},
    {scoreC: 1, scoreD: 2, final: 2, nivel: 1},
    {scoreC: 1, scoreD: 4, final: 3, nivel: 2},
    {scoreC: 1, scoreD: 5, final: 4, nivel: 2},
    {scoreC: 1, scoreD: 6, final: 5, nivel: 3},
    {scoreC: 3, scoreD: 7, final: 6, nivel: 3},
    {scoreC: 5, scoreD: 6, final: 7, nivel: 4}
  ];
  for (const caso of casos) {
    const resultado = calcularRULA(entradaConTotales(caso.scoreC, caso.scoreD, 0, 0));
    assert.equal(resultado.valorPrincipal, caso.final, `Score final C=${caso.scoreC}, D=${caso.scoreD}`);
    assert.equal(resultado.nivelAccion, caso.nivel, `Nivel de acción para score ${caso.final}`);
  }
});

test('fronteras respaldadas: brazo superior en extensión y antebrazo', () => {
  for (const [angulo, esperado] of [[19.9, 1], [20, 1], [20.1, 2]]) {
    assert.equal(puntajesObservados({'rula.ua.izq.sentido': 'EXTENSION', 'rula.ua.izq.angulo': angulo}).izq.ua, esperado, `Brazo extendido ${angulo}°`);
  }
  for (const [angulo, esperado] of [[59.9, 2], [60, 1], [100, 1], [100.1, 2]]) {
    assert.equal(puntajesObservados({'rula.antebrazo.izq.angulo': angulo}).izq.la, esperado, `Antebrazo ${angulo}°`);
  }
});

test('fronteras interiores no solapadas: brazo en flexión, muñeca, cuello y tronco', () => {
  const brazo = [[19.9, 1], [20.1, 2], [44.9, 2], [45.1, 3], [89.9, 3], [90.1, 4]];
  for (const [angulo, esperado] of brazo) {
    assert.equal(puntajesObservados({'rula.ua.izq.angulo': angulo}).izq.ua, esperado, `Brazo flexionado ${angulo}°`);
  }

  for (const [angulo, esperado] of [[0, 1], [0.1, 2], [14.9, 2], [15.1, 3]]) {
    assert.equal(puntajesObservados({'rula.muneca.izq.angulo': angulo}).izq.w, esperado, `Muñeca ${angulo}°`);
  }
  for (const [angulo, esperado] of [[9.9, 1], [10.1, 2], [19.9, 2], [20.1, 3]]) {
    assert.equal(puntajesObservados({'rula.cuello.angulo': angulo}).unico.neck, esperado, `Cuello ${angulo}°`);
  }
  for (const [angulo, esperado] of [[0, 1], [10, 2], [19.9, 2], [20.1, 3], [59.9, 3], [60.1, 4]]) {
    assert.equal(puntajesObservados({'rula.tronco.angulo': angulo}).unico.trunk, esperado, `Tronco ${angulo}°`);
  }
});

test('los cortes exactos RULA conservan el comportamiento actual documentado', () => {
  // Límites ambiguos: se documenta el resultado del código actual, sin reinterpretar el método.
  for (const [angulo, esperado] of [[20,1],[45,3],[90,3]]) assert.equal(puntajesObservados({'rula.ua.izq.angulo':angulo}).izq.ua,esperado);
  assert.equal(puntajesObservados({'rula.muneca.izq.angulo':15}).izq.w,2);
  assert.equal(puntajesObservados({'rula.cuello.angulo':10}).unico.neck,1);
  assert.equal(puntajesObservados({'rula.cuello.angulo':20}).unico.neck,2);
  assert.equal(puntajesObservados({'rula.tronco.angulo':20}).unico.trunk,2);
  assert.equal(puntajesObservados({'rula.tronco.angulo':60}).unico.trunk,3);
  // EXTENSION conserva el valor base que ya asignaba la implementación.
  assert.equal(puntajesObservados({'rula.tronco.sentido':'EXTENSION'}).unico.trunk,1);
});

test('la auditoría PDF de tablas RULA queda deshabilitada mientras falta autorización de fuente',()=>{
  assert.equal(FEATURE_FLAGS.RULA_TABLES_PDF_AUDIT,false);
});

test('ajustes de postura, uso muscular, fuerza y piernas se asignan a sus grupos', () => {
  const brazoBase = puntajesObservados({'rula.ua.izq.angulo': 30}).izq.ua;
  assert.equal(brazoBase, 2);
  assert.equal(puntajesObservados({'rula.ua.izq.angulo': 30, 'rula.ua.izq.hombroElevado': true}).izq.ua, 3);
  assert.equal(puntajesObservados({'rula.ua.izq.angulo': 30, 'rula.ua.izq.abduccion': true}).izq.ua, 3);
  assert.equal(puntajesObservados({'rula.ua.izq.angulo': 30, 'rula.ua.izq.apoyo': true}).izq.ua, 1);
  assert.equal(puntajesObservados({'rula.antebrazo.izq.posicion': 'A_UN_LADO'}).izq.la, 2);
  assert.equal(puntajesObservados({'rula.antebrazo.izq.posicion': 'CRUZA_LINEA_MEDIA'}).izq.la, 2);
  assert.equal(puntajesObservados({'rula.muneca.izq.angulo': 5, 'rula.muneca.izq.desviacion': 'RADIAL'}).izq.w, 3);
  assert.equal(puntajesObservados({'rula.muneca.izq.angulo': 5, 'rula.muneca.izq.desviacion': 'CUBITAL'}).izq.w, 3);
  assert.equal(puntajesObservados({'rula.giroMuneca.izq': 'EXTREMA'}).izq.wt, 2);
  assert.equal(puntajesObservados({'rula.cuello.rotacion': true, 'rula.cuello.lateral': true}).unico.neck, 3);
  assert.equal(puntajesObservados({'rula.tronco.angulo': 30, 'rula.tronco.rotacion': true, 'rula.tronco.lateral': true}).unico.trunk, 5);
  assert.equal(puntajesObservados({'rula.piernas': 'SENTADO_APOYADO'}).unico.legs, 1);
  assert.equal(puntajesObservados({'rula.piernas': 'DE_PIE_SIMETRICO'}).unico.legs, 1);
  assert.equal(puntajesObservados({'rula.piernas': 'SIN_APOYO_O_ASIMETRICO'}).unico.legs, 2);
});

test('actividad y categorías válidas de fuerza producen los modificadores definidos', () => {
  assert.equal(puntajesObservados({'rula.actividad.estatica': true}).unico.musc, 1);
  assert.equal(puntajesObservados({'rula.actividad.repetitiva': true}).izq.musc, 1);
  const fuerzas = [
    ['<2KG_INTERMITENTE', 0],
    ['2_10KG_INTERMITENTE', 1],
    ['2_10KG_ESTATICA_REPETITIVA', 2],
    ['>10KG_INTERMITENTE', 2],
    ['>10KG_ESTATICA_REPETITIVA', 3],
    ['GOLPE_O_FUERZA_BRUSCA', 3]
  ];
  for (const [fuerza, esperado] of fuerzas) {
    const scores = puntajesObservados({'rula.fuerza': fuerza});
    assert.equal(scores.izq.force, esperado, fuerza);
    assert.equal(scores.der.force, esperado, fuerza);
    assert.equal(scores.unico.force, esperado, fuerza);
  }
});

test('los campos obligatorios incompletos y la categoría de fuerza inválida se rechazan', () => {
  const entrada = entradaConTotales(1, 1, 0, 0);
  delete entrada.izq.w;
  assert.throws(() => calcularRULA(entrada), /Entrada RULA inválida:.*izq\.w/);

  const observaciones = observacionesRULA();
  delete observaciones['rula.ua.izq.angulo'];
  assert.throws(() => transformarEntradaObservacionalRULA(observaciones), /Dato RULA faltante.*rula\.ua\.izq\.angulo/);
  assert.throws(() => puntajesObservados({'rula.fuerza': 'CATEGORIA_DESCONOCIDA'}), /Categoría RULA inválida.*rula\.fuerza/);
});

test('los valores requeridos null y vacíos se rechazan, y las cadenas numéricas se convierten', () => {
  for (const valor of [null, '']) {
    const entrada = entradaConTotales(1, 1, 0, 0);
    entrada.izq.ua = valor;
    assert.throws(() => calcularRULA(entrada), /Entrada RULA inválida:.*izq\.ua/);

    const observaciones = observacionesRULA({'rula.ua.izq.angulo': valor});
    assert.throws(() => transformarEntradaObservacionalRULA(observaciones), /Dato RULA faltante.*rula\.ua\.izq\.angulo/);
  }

  const camposAngulares = [
    'rula.ua.izq.angulo', 'rula.ua.der.angulo',
    'rula.antebrazo.izq.angulo', 'rula.antebrazo.der.angulo',
    'rula.muneca.izq.angulo', 'rula.muneca.der.angulo',
    'rula.cuello.angulo', 'rula.tronco.angulo'
  ];
  const angulosNumericos = Object.fromEntries(camposAngulares.map(key => [key, 30]));
  const angulosComoTexto = Object.fromEntries(camposAngulares.map(key => [key, '30']));
  assert.deepEqual(
    puntajesObservados(angulosComoTexto),
    puntajesObservados(angulosNumericos),
    'Los controles numéricos HTML entregan texto y el transformador lo convierte antes de puntuar'
  );
});

test('las entradas RULA rechazan ángulos mayores de 180°',()=>{
  for(const req of REQUISITOS_RULA_OBSERVACION.filter(item=>item.type==='angle')){
    assert.throws(()=>transformarEntradaObservacionalRULA(observacionesRULA({[req.key]:180.1})),error=>error.message.includes(req.key)&&/180°/.test(error.message));
  }
});

test('extensiones de cuello y tronco a 0° se advierten sin lanzar desde el adaptador o el motor',()=>{
  const transformed=transformarEntradaObservacionalRULA(observacionesRULA({
    'rula.cuello.sentido':'EXTENSION','rula.cuello.angulo':0,
    'rula.tronco.sentido':'EXTENSION','rula.tronco.angulo':0,
  }));
  assert.ok(transformed.advertencias.some(item=>item.includes('cuello')&&item.includes('0°')));
  assert.ok(transformed.advertencias.some(item=>item.includes('tronco')&&item.includes('0°')));
  assert.ok(transformed.advertencias.some(item=>item.includes('RULA 1993 no define extensión de tronco')));
  const result=calcularRULA(transformed.entradaRULA,{advertencias:transformed.advertencias});
  assert.equal(result.advertencias.length,3);
  assert.equal(transformed.entradaRULA.unico.trunk,1);
});

test('el cálculo bilateral conserva scores por lado, usa Score D compartido y publica el máximo', () => {
  const entrada = entradaBilateral(1, 8, 3);
  const resultado = calcularRULA(entrada);
  assert.equal(resultado.detalle.scoreA_izq, 1);
  assert.equal(resultado.detalle.scoreA_der, 8);
  assert.equal(resultado.detalle.scoreB, 3);
  assert.equal(resultado.detalle.scoreC_izq, 1);
  assert.equal(resultado.detalle.scoreC_der, 8);
  assert.equal(resultado.detalle.scoreD, 3);
  assert.equal(resultado.detalle.scoreFinal_izq, MATRIZ_C_ESPERADA[0][2]);
  assert.equal(resultado.detalle.scoreFinal_der, MATRIZ_C_ESPERADA[7][2]);
  assert.equal(resultado.detalle.scoreFinalMax, 6);
  assert.equal(resultado.valorPrincipal, 6);
  assert.equal(resultado.nivelAccion, 3);

  const inversa = calcularRULA(entradaBilateral(8, 1, 3));
  assert.equal(inversa.detalle.scoreFinal_izq, 6);
  assert.equal(inversa.detalle.scoreFinal_der, 3);
  assert.equal(inversa.valorPrincipal, 6);
});

test('el transformador rechaza todos los ángulos no finitos, no numéricos, inesperados o negativos', () => {
  const angulos = REQUISITOS_RULA_OBSERVACION.filter(req => req.type === 'angle');
  const invalidos = [NaN, Infinity, -Infinity, 'NaN', 'Infinity', '-Infinity', 'texto', {}, true, -0.1];
  for (const req of angulos) {
    for (const valor of invalidos) {
      assert.throws(
        () => transformarEntradaObservacionalRULA(observacionesRULA({[req.key]: valor})),
        error => error.message.includes(req.key),
        `${req.key} debe rechazar ${String(valor)}`
      );
    }
  }
});

test('cada campo observacional requerido distingue ausencia, null, vacío y tipos inválidos', () => {
  for (const req of REQUISITOS_RULA_OBSERVACION) {
    const ausente = observacionesRULA();
    delete ausente[req.key];
    assert.throws(() => transformarEntradaObservacionalRULA(ausente), error => error.message.includes(req.key));
    for (const valor of [null, '']) {
      assert.throws(
        () => transformarEntradaObservacionalRULA(observacionesRULA({[req.key]: valor})),
        error => error.message.includes(req.key),
        `${req.key} no debe tratar ${String(valor)} como dato confirmado`
      );
    }
    if (req.type !== 'angle') {
      assert.throws(
        () => transformarEntradaObservacionalRULA(observacionesRULA({[req.key]: {unexpected: true}})),
        error => error.message.includes(req.key),
        `${req.key} debe rechazar un tipo inesperado`
      );
    }
  }
});

test('los booleanos false son valores presentes y solo acepta booleanos o cadenas true/false', () => {
  const booleanos = REQUISITOS_RULA_OBSERVACION.filter(req => req.type === 'boolean');
  const falseNativo = Object.fromEntries(booleanos.map(req => [req.key, false]));
  const falseTexto = Object.fromEntries(booleanos.map(req => [req.key, 'false']));
  assert.deepEqual(puntajesObservados(falseTexto), puntajesObservados(falseNativo));

  for (const req of booleanos) {
    for (const valor of ['yes', 0, 1, {}]) {
      assert.throws(
        () => transformarEntradaObservacionalRULA(observacionesRULA({[req.key]: valor})),
        error => error.message.includes(req.key),
        `${req.key} debe rechazar el booleano no canónico ${String(valor)}`
      );
    }
  }
});

test('las categorías select admiten solo las opciones declaradas para cada campo', () => {
  for (const req of REQUISITOS_RULA_OBSERVACION.filter(item => item.type === 'select')) {
    for (const valor of ['CATEGORIA_DESCONOCIDA', 1, {}]) {
      assert.throws(
        () => transformarEntradaObservacionalRULA(observacionesRULA({[req.key]: valor})),
        error => error.message.includes(req.key),
        `${req.key} debe rechazar la categoría ${String(valor)}`
      );
    }
    for (const valor of req.options) {
      assert.doesNotThrow(() => transformarEntradaObservacionalRULA(observacionesRULA({[req.key]: valor})));
    }
  }
});

test('el motor valida los dominios completos de las tablas antes de calcular cualquiera de los lados', () => {
  const dominios = [
    ['izq.ua', 1, 6], ['izq.la', 1, 3], ['izq.w', 1, 4], ['izq.wt', 1, 2], ['izq.musc', 0, 1], ['izq.force', 0, 3],
    ['der.ua', 1, 6], ['der.la', 1, 3], ['der.w', 1, 4], ['der.wt', 1, 2], ['der.musc', 0, 1], ['der.force', 0, 3],
    ['unico.neck', 1, 6], ['unico.trunk', 1, 6], ['unico.legs', 1, 2], ['unico.musc', 0, 1], ['unico.force', 0, 3]
  ];
  for (const entrada of [null, [], 'entrada']) {
    assert.throws(() => calcularRULA(entrada), /Entrada RULA inválida: se esperaba un objeto/);
  }
  for (const [path, min, max] of dominios) {
    for (const valor of [NaN, Infinity, -Infinity, String(min), min - 1, max + 1, min + 0.5, false, {}]) {
      const entrada = entradaConTotales(1, 1, 0, 0);
      const [grupo, campo] = path.split('.');
      entrada[grupo][campo] = valor;
      assert.throws(() => calcularRULA(entrada), error => error.message.includes(path), `${path} debe rechazar ${String(valor)}`);
    }
    for (const valor of [null, '']) {
      const entrada = entradaConTotales(1, 1, 0, 0);
      const [grupo, campo] = path.split('.');
      entrada[grupo][campo] = valor;
      assert.throws(() => calcularRULA(entrada), error => error.message.includes(path));
    }
  }
  for (const path of ['izq.ua', 'der.ua']) {
    const entrada = entradaConTotales(1, 1, 0, 0);
    const [grupo, campo] = path.split('.');
    entrada[grupo][campo] = NaN;
    assert.throws(() => calcularRULA(entrada), error => error.message.includes(path));
  }
});
