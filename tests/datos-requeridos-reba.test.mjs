import test from 'node:test';
import assert from 'node:assert/strict';
import {datosConfirmadosPorMetodo, faltantesMetodo, marcadoresREBAAplicabilidad, marcadoresRULAAplicabilidad, detectarConflictosDatos, REQUISITOS_METODO} from '../app/datosRequeridos.js';

const dato=(variable,valor,unidad='kg',extra={})=>({id:variable,variable,valor,unidad,confirmado:true,metodo:null,origen:'MEDICION_INSTRUMENTAL',...extra});

test('reutiliza una única masa confirmada en kg para REBA sin copiar su registro',()=>{
  const original=dato('peso_carga',2);
  const mapa=datosConfirmadosPorMetodo([original],'REBA');
  assert.equal(mapa['reba.carga.kg'],original);
  assert.equal(mapa['reba.carga.kg'].metodo,null);
  assert.equal(faltantesMetodo([original],'REBA').includes('reba.carga.kg'),false);
});

test('prioriza el dato REBA propio y rechaza masa ambigua, inválida o con unidad distinta',()=>{
  const propio=dato('reba.carga.kg',3,'kg',{metodo:'REBA'});
  const ajeno=dato('niosh.peso_carga',2,'kg',{metodo:'NIOSH'});
  assert.equal(datosConfirmadosPorMetodo([propio,ajeno],'REBA')['reba.carga.kg'],propio);
  assert.equal(datosConfirmadosPorMetodo([ajeno,dato('peso_carga',4)],'REBA')['reba.carga.kg'],undefined);
  assert.equal(datosConfirmadosPorMetodo([dato('peso_carga',2,'lb')],'REBA')['reba.carga.kg'],undefined);
  assert.equal(datosConfirmadosPorMetodo([dato('peso_carga',0)],'REBA')['reba.carga.kg'],undefined);
  assert.equal(datosConfirmadosPorMetodo([dato('peso_carga',2,'kg',{confirmado:false})],'REBA')['reba.carga.kg'],undefined);
});

test('RULA devuelve solo los datos de la evidencia seleccionada y conserva el modo general',()=>{
  const clave=REQUISITOS_METODO.RULA[0].key;
  const e1={id:'r1',metodo:'RULA',variable:clave,valor:12,evidencias:['ev-1'],confirmado:true};
  const e2={id:'r2',metodo:'RULA',variable:clave,valor:38,evidencias:['ev-2'],confirmado:true};
  const general={id:'rg',metodo:'RULA',variable:clave,valor:5,evidencias:[],confirmado:true};
  assert.equal(datosConfirmadosPorMetodo([e1,e2,general],'RULA',{evidenciaId:'ev-1'})[clave],e1);
  assert.equal(datosConfirmadosPorMetodo([e1,e2,general],'RULA',{evidenciaId:'ev-2'})[clave],e2);
  assert.equal(datosConfirmadosPorMetodo([e1,e2,general],'RULA',{evidenciaId:''})[clave],general);
});

test('los campos RULA de otra evidencia aparecen como faltantes, no se mezclan',()=>{
  const clave=REQUISITOS_METODO.RULA[0].key;
  const e1={id:'r1',metodo:'RULA',variable:clave,valor:12,evidencias:['ev-1'],confirmado:true};
  assert.equal(faltantesMetodo([e1],'RULA',{evidenciaId:'ev-1'}).includes(clave),false);
  assert.equal(faltantesMetodo([e1],'RULA',{evidenciaId:'ev-2'}).includes(clave),true);
});

test('20 maniobras por turno no se convierte en actividad repetitiva ni frecuencia por minuto',()=>{
  const frecuencia={id:'f1',variable:'maniobras_por_turno',valor:20,unidad:'maniobras/turno',confirmado:true,metodo:null};
  const faltantes=faltantesMetodo([dato('peso_carga',2),frecuencia],'REBA');
  assert.ok(faltantes.includes('reba.actividad.repetitiva'));
  assert.ok(faltantes.includes('reba.actividad.estatica'));
});

test('el motor recibe cada grupo REBA como presente solo cuando todos sus datos están confirmados',()=>{
  const mapa=Object.fromEntries(REQUISITOS_METODO.REBA.map(r=>[r.key,{confirmado:true}]));
  assert.deepEqual(marcadoresREBAAplicabilidad(mapa),{
    postura_cuello:true,postura_tronco:true,postura_miembros_inferiores:true,
    postura_miembros_superiores:true,fuerza_carga:true,reba_acoplamiento:true,actividad:true
  });
  delete mapa['reba.tronco.angulo'];
  const parcial=marcadoresREBAAplicabilidad(mapa);
  assert.equal(parcial.postura_tronco,undefined);
  assert.equal(parcial.postura_cuello,true);
});

test('excluye manifestaciones y supuestos, y bloquea variables con valores confirmados en conflicto',()=>{
  const datos=[
    {metodo:'RULA',variable:'rula.tronco.angulo',valor:10,unidad:'°',origen:'OBSERVACION_CONFIRMADA',confirmado:true},
    {metodo:'RULA',variable:'rula.tronco.angulo',valor:20,unidad:'°',origen:'OBSERVACION_CONFIRMADA',confirmado:true},
    {metodo:'RULA',variable:'rula.cuello.angulo',valor:5,unidad:'°',origen:'SUPUESTO_NEUTRO',confirmado:true},
    {metodo:'RULA',variable:'rula.ua.izq.angulo',valor:30,unidad:'°',origen:'MANIFESTACION_A_VERIFICAR',confirmado:true},
  ];
  const conflictos=detectarConflictosDatos(datos,'RULA');
  assert.equal(conflictos.length,1);
  assert.equal(conflictos[0].variable,'rula.tronco.angulo');
  const confirmados=datosConfirmadosPorMetodo(datos,'RULA');
  assert.equal(confirmados['rula.tronco.angulo'],undefined);
  assert.equal(confirmados['rula.cuello.angulo'],undefined);
  assert.equal(confirmados['rula.ua.izq.angulo'],undefined);
  assert.ok(faltantesMetodo(datos,'RULA').includes('rula.tronco.angulo'));
  assert.equal(marcadoresRULAAplicabilidad(confirmados).postura_tronco,undefined);
});

test('los marcadores de aplicabilidad RULA son propios y solo se emiten con cada campo confirmado',()=>{
  const rula=Object.fromEntries(REQUISITOS_METODO.RULA.map(item=>[item.key,{confirmado:true,origen:'OBSERVACION_CONFIRMADA'}]));
  const markers=marcadoresRULAAplicabilidad(rula);
  assert.equal(markers.postura_cuello,true);
  assert.equal(markers.postura_tronco,true);
  assert.equal(markers.reba_acoplamiento,undefined);
  rula['rula.tronco.angulo'].confirmado=1;
  assert.equal(marcadoresRULAAplicabilidad(rula).postura_tronco,undefined);
});
