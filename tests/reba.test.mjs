import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { calcularREBA, consultarTablaC, nivelAccionREBA } from "../app/modules/reba.js";

// Reference matrices transcribed from Hignett & McAtamney (2000):
// Table 1 p. 204, Table 2 p. 204, Table 3 p. 205 (printed pagination).
const TABLE_A_REFERENCIA = [
  [1,2,3,4,1,2,3,4,3,3,5,6],
  [2,3,4,5,3,4,5,6,4,5,6,7],
  [2,4,5,6,4,5,6,7,5,6,7,8],
  [3,5,6,7,5,6,7,8,6,7,8,9],
  [4,6,7,8,6,7,8,9,7,8,9,9]
];

const TABLE_B_REFERENCIA = [
  [1,2,2,1,2,3],
  [1,2,3,2,3,4],
  [3,4,5,4,5,5],
  [4,5,5,5,6,7],
  [6,7,8,7,8,8],
  [7,8,8,8,9,9]
];

const TABLE_C_REFERENCIA = [
  [1,1,1,2,3,3,4,5,6,7,7,7],
  [1,2,2,3,4,4,5,6,6,7,7,8],
  [2,3,3,3,4,5,6,7,7,8,8,8],
  [3,4,4,4,5,6,7,8,8,9,9,9],
  [4,4,4,5,6,7,8,8,9,9,9,9],
  [6,6,6,7,8,8,9,9,10,10,10,10],
  [7,7,7,8,9,9,9,10,10,11,11,11],
  [8,8,8,9,10,10,10,10,10,11,11,11],
  [9,9,9,10,10,10,11,11,11,12,12,12],
  [10,10,10,11,11,11,11,12,12,12,12,12],
  [11,11,11,11,11,12,12,12,12,12,12,12],
  [12,12,12,12,12,12,12,12,12,12,12,12]
];

function entradaBase(overrides = {}) {
  return {
    neckAngulo: 0, neckSentido: "FLEXION", neckRotacion: false, neckLateral: false,
    trunkAngulo: 0, trunkSentido: "FLEXION", trunkRotacion: false, trunkLateral: false,
    legsApoyo: "BILATERAL_SIMETRICO", legsFlexion: "NINGUNA",
    upperArmAngulo: 0, upperArmSentido: "FLEXION", upperArmHombroElevado: false,
    upperArmAbduccion: false, upperArmApoyo: false, lowerArmAngulo: 90,
    wristAngulo: 0, wristDesviacion: "NINGUNA", cargaKg: 0, cargaBrusca: false,
    acoplamiento: "BUENO",
    actividad: {},
    ...overrides
  };
}

function entradaParaTablaA(trunk, neck, legs) {
  const entrada = entradaBase();
  if (trunk === 2) entrada.trunkAngulo = 10;
  if (trunk === 3) entrada.trunkAngulo = 30;
  if (trunk >= 4) entrada.trunkAngulo = 70;
  if (trunk === 5) entrada.trunkLateral = true;

  if (neck >= 2) entrada.neckAngulo = 21;
  if (neck === 3) entrada.neckRotacion = true;

  if (legs === 2) entrada.legsApoyo = "UNILATERAL_O_INESTABLE";
  if (legs === 3) { entrada.legsApoyo = "BILATERAL_SIMETRICO"; entrada.legsFlexion = "MAYOR_60"; }
  if (legs === 4) {
    entrada.legsApoyo = "UNILATERAL_O_INESTABLE";
    entrada.legsFlexion = "MAYOR_60";
  }
  return entrada;
}

function entradaParaTablaB(upper, lower, wrist) {
  const entrada = entradaBase();
  if (upper >= 2) entrada.upperArmAngulo = 30;
  if (upper >= 3) entrada.upperArmAngulo = 60;
  if (upper >= 4) entrada.upperArmAngulo = 100;
  if (upper >= 5) entrada.upperArmHombroElevado = true;
  if (upper === 6) entrada.upperArmAbduccion = true;

  entrada.lowerArmAngulo = lower === 1 ? 90 : 0;
  if (wrist >= 2) entrada.wristAngulo = 16;
  if (wrist === 3) entrada.wristDesviacion = "RADIAL";
  return entrada;
}

test("Tabla A tiene 5 filas x 12 celdas y coincide en las 60 combinaciones con la Tabla 1", () => {
  assert.equal(TABLE_A_REFERENCIA.length, 5);
  for (const row of TABLE_A_REFERENCIA) assert.equal(row.length, 12);

  for (let trunk = 1; trunk <= 5; trunk += 1) {
    for (let neck = 1; neck <= 3; neck += 1) {
      for (let legs = 1; legs <= 4; legs += 1) {
        const result = calcularREBA(entradaParaTablaA(trunk, neck, legs));
        const index = (neck - 1) * 4 + (legs - 1);
        assert.equal(
          result.detalle.scoreApost,
          TABLE_A_REFERENCIA[trunk - 1][index],
          "Tabla A tronco=" + trunk + ", cuello=" + neck + ", piernas=" + legs
        );
      }
    }
  }
});

test("el subtotal del ejemplo publicado de Tabla A es 8", () => {
  const entrada = entradaBase({
    trunkAngulo: 70, trunkLateral: true,
    neckAngulo: 10, neckSentido: "EXTENSION",
    legsApoyo: "BILATERAL_SIMETRICO", legsFlexion: "MAYOR_60"
  });
  const result = calcularREBA(entrada);
  assert.equal(result.detalle.trunk, 5);
  assert.equal(result.detalle.neck, 2);
  assert.equal(result.detalle.legs, 3);
  assert.equal(result.detalle.scoreApost, 8);
});

test("Tabla B tiene 6 filas x 6 celdas y coincide en las 36 combinaciones con la Tabla 2", () => {
  assert.equal(TABLE_B_REFERENCIA.length, 6);
  for (const row of TABLE_B_REFERENCIA) assert.equal(row.length, 6);

  for (let upper = 1; upper <= 6; upper += 1) {
    for (let lower = 1; lower <= 2; lower += 1) {
      for (let wrist = 1; wrist <= 3; wrist += 1) {
        const result = calcularREBA(entradaParaTablaB(upper, lower, wrist));
        const index = (lower - 1) * 3 + (wrist - 1);
        assert.equal(
          result.detalle.scoreBpost,
          TABLE_B_REFERENCIA[upper - 1][index],
          "Tabla B brazo=" + upper + ", antebrazo=" + lower + ", muñeca=" + wrist
        );
      }
    }
  }
});

test("Tabla C tiene 12 x 12 celdas y coincide con la Tabla 3 del artículo", () => {
  assert.equal(TABLE_C_REFERENCIA.length, 12);
  for (const row of TABLE_C_REFERENCIA) assert.equal(row.length, 12);
  for (let scoreA = 1; scoreA <= 12; scoreA += 1) {
    for (let scoreB = 1; scoreB <= 12; scoreB += 1) {
      assert.equal(
        consultarTablaC(scoreA, scoreB),
        TABLE_C_REFERENCIA[scoreA - 1][scoreB - 1],
        "Tabla C A=" + scoreA + ", B=" + scoreB
      );
    }
  }
});

test("Tabla C para A=10 y B=11 o B=12 devuelve 12", () => {
  assert.equal(consultarTablaC(10, 11), 12);
  assert.equal(consultarTablaC(10, 12), 12);
});

test("Tabla C acepta los límites y rechaza índices inválidos", () => {
  assert.equal(consultarTablaC(1, 1), 1);
  assert.equal(consultarTablaC(12, 12), 12);
  for (const scoreA of [0, 13, -1, 1.5, NaN, "10"]) {
    assert.throws(() => consultarTablaC(scoreA, 1), /scoreA/);
  }
  for (const scoreB of [0, 13, -1, 1.5, NaN, "11"]) {
    assert.throws(() => consultarTablaC(10, scoreB), /scoreB/);
  }
});

test("Figura 1: límites angulares y modificadores", () => {
  const score = (overrides) => calcularREBA(entradaBase(overrides)).detalle;

  assert.equal(score({ neckAngulo: 20 }).neck, 1);
  assert.equal(score({ neckAngulo: 20.1 }).neck, 2);
  assert.equal(score({ neckAngulo: 20, neckRotacion: true, neckLateral: true }).neck, 2);

  assert.equal(score({ trunkAngulo: 0 }).trunk, 1);
  assert.equal(score({ trunkAngulo: 19.9 }).trunk, 2);
  assert.equal(score({ trunkAngulo: 20 }).trunk, 3);
  assert.equal(score({ trunkAngulo: 60 }).trunk, 3);
  assert.equal(score({ trunkAngulo: 60.1 }).trunk, 4);
  assert.equal(score({ trunkAngulo: 20, trunkSentido: "EXTENSION" }).trunk, 2);
  assert.equal(score({ trunkAngulo: 20.1, trunkSentido: "EXTENSION" }).trunk, 3);
  assert.equal(score({ trunkAngulo: 10, trunkRotacion: true, trunkLateral: true }).trunk, 3);

  assert.equal(score({ upperArmAngulo: 19.9 }).upperArm, 1);
  assert.equal(score({ upperArmAngulo: 20 }).upperArm, 2);
  assert.equal(score({ upperArmAngulo: 44.9 }).upperArm, 2);
  assert.equal(score({ upperArmAngulo: 45 }).upperArm, 3);
  assert.equal(score({ upperArmAngulo: 90 }).upperArm, 3);
  assert.equal(score({ upperArmAngulo: 90.1 }).upperArm, 4);
  assert.equal(score({ upperArmAngulo: 20, upperArmSentido: "EXTENSION" }).upperArm, 1);
  assert.equal(score({ upperArmAngulo: 20.1, upperArmSentido: "EXTENSION" }).upperArm, 2);
  assert.equal(score({ upperArmAngulo: 60, upperArmAbduccion: true, upperArmApoyo: true }).upperArm, 3);
  assert.equal(score({ upperArmAngulo: 60, upperArmHombroElevado: true, upperArmAbduccion: true }).upperArm, 5);

  assert.equal(score({ lowerArmAngulo: 59.9 }).lowerArm, 2);
  assert.equal(score({ lowerArmAngulo: 60 }).lowerArm, 1);
  assert.equal(score({ lowerArmAngulo: 100 }).lowerArm, 1);
  assert.equal(score({ lowerArmAngulo: 100.1 }).lowerArm, 2);

  assert.equal(score({ wristAngulo: 15 }).wrist, 1);
  assert.equal(score({ wristAngulo: 15.1 }).wrist, 2);
  assert.equal(score({ wristAngulo: 15, wristDesviacion: "RADIAL" }).wrist, 2);
});

test("los modificadores de carga, acoplamiento y actividad conservan sus rangos", () => {
  assert.equal(calcularREBA(entradaBase({ cargaKg: 5 })).detalle.force, 1);
  assert.equal(calcularREBA(entradaBase({ cargaKg: 10 })).detalle.force, 1);
  assert.equal(calcularREBA(entradaBase({ cargaKg: 10.1 })).detalle.force, 2);
  assert.equal(calcularREBA(entradaBase({ cargaKg: 10.1, cargaBrusca: true })).detalle.force, 3);

  const couplingScores = { BUENO: 0, REGULAR: 1, POBRE: 2, INACEPTABLE: 3 };
  for (const [acoplamiento, expected] of Object.entries(couplingScores)) {
    assert.equal(calcularREBA(entradaBase({ acoplamiento })).detalle.coupling, expected);
  }

  assert.equal(calcularREBA(entradaBase({
    actividad: { estatica: true, repetitiva: true, cambiosRapidos: true }
  })).detalle.activity, 3);
});

test("rechaza ángulos negativos, mayores de 180°, no numéricos o vacíos en cada segmento", () => {
  const fields = ["neckAngulo", "trunkAngulo", "upperArmAngulo", "lowerArmAngulo", "wristAngulo"];
  const invalidValues = [-0.1, 180.1, "no-numérico", "", "   ", null, undefined, NaN, Infinity, true];
  for (const field of fields) {
    for (const value of invalidValues) {
      const entrada = entradaBase({ [field]: value });
      assert.throws(
        () => calcularREBA(entrada),
        /Ángulo/,
        field + " debe rechazar " + String(value)
      );
    }
  }
});

test("las categorías desconocidas de dirección y piernas se rechazan", () => {
  assert.throws(() => calcularREBA(entradaBase({ neckSentido: "OTRO" })), /Sentido del cuello/);
  assert.throws(() => calcularREBA(entradaBase({ trunkSentido: "OTRO" })), /Sentido del tronco/);
  assert.throws(() => calcularREBA(entradaBase({ upperArmSentido: "OTRO" })), /Sentido del brazo superior/);
  assert.throws(() => calcularREBA(entradaBase({ legsApoyo: "OTRO" })), /Tipo de apoyo/);
  assert.throws(() => calcularREBA(entradaBase({ legsFlexion: "OTRO" })), /Flexión de piernas/);
  assert.throws(() => calcularREBA(entradaBase({ wristDesviacion: "OTRO" })), /Desviación de muñeca/);
});

test("el ejemplo integral de la fisioterapeuta produce el resultado publicado", () => {
  const entrada = entradaBase({
    neckAngulo: 10, neckSentido: "EXTENSION",
    trunkAngulo: 70, trunkLateral: true,
    legsApoyo: "BILATERAL_SIMETRICO", legsFlexion: "MAYOR_60",
    upperArmAngulo: 60, upperArmAbduccion: true, upperArmApoyo: true,
    lowerArmAngulo: 45, wristAngulo: 10,
    cargaKg: 0, acoplamiento: "REGULAR",
    actividad: { cambiosRapidos: true }
  });
  const result = calcularREBA(entrada);

  assert.deepEqual(result.detalle, {
    neck: 2, trunk: 5, legs: 3, upperArm: 3, lowerArm: 2, wrist: 1,
    scoreApost: 8, force: 0, scoreA: 8, scoreBpost: 4, coupling: 1,
    scoreB: 5, scoreC: 10, activity: 1, final: 11
  });
  assert.equal(result.valorPrincipal, 11);
  assert.equal(result.nivelRiesgo, "Muy alto");
  assert.equal(result.accion, "Es necesaria actuación inmediata");
});

test("TABLE_C inválida no bloquea importación y falla durante cálculo REBA", async () => {
  const moduleUrl = new URL("../app/modules/reba.js", import.meta.url);
  const source = await readFile(moduleUrl, "utf8");
  const validRow = "[10,10,10,11,11,11,11,12,12,12,12,12]";
  const invalidRow = "[10,10,10,11,11,11,11,12,12,12,12,13]";
  const invalidSource = source.replace(validRow, invalidRow);
  assert.notEqual(invalidSource, source, "debe encontrar fila A=10 de TABLE_C");

  const invalidModuleUrl = "data:text/javascript;base64," + Buffer.from(invalidSource).toString("base64");
  const invalidModule = await import(invalidModuleUrl);
  assert.throws(() => invalidModule.calcularREBA(entradaBase()), /TABLE_C/);
});

test('REBA asigna nivel de acción numérico para sus 15 puntajes',()=>{
  const esperado=[0,1,1,2,2,2,2,3,3,3,4,4,4,4,4];
  for(let score=1;score<=15;score++)assert.equal(nivelAccionREBA(score),esperado[score-1],`puntaje ${score}`);
  assert.throws(()=>nivelAccionREBA(0),/entre 1 y 15/);
});

test('extensión de cuello y tronco a 0° suma advertencias y conserva un resultado REBA',()=>{
  const result=calcularREBA(entradaBase({neckAngulo:0,neckSentido:'EXTENSION',trunkAngulo:0,trunkSentido:'EXTENSION'}));
  assert.ok(Number.isInteger(result.valorPrincipal));
  assert.equal(result.advertencias.length,2);
  assert.ok(result.advertencias.every(item=>item.includes('0°')));
});

test('el formulario REBA bloquea extensión de cuello o tronco a 0° antes de calcular',async()=>{
  const html=await readFile(new URL('../app/index.html',import.meta.url),'utf8');
  assert.match(html,/e\.neckSentido==='EXTENSION'&&e\.neckAngulo===0/);
  assert.match(html,/e\.trunkSentido==='EXTENSION'&&e\.trunkAngulo===0/);
});
