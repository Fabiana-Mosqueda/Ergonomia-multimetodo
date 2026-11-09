# Demo y enfoque para concurso — Ergo Multimétodo

## Qué se está demostrando

Ergo Multimétodo no se presenta como otra calculadora de RULA/REBA/NIOSH.

La propuesta es una capa de integración para ordenar el análisis del trabajo real y mantener trazabilidad:

**CASO → TAREA → CONTEXTO → EVIDENCIA → OBSERVACIÓN → FACTORES 886 → VALIDACIÓN PROFESIONAL → DATOS REQUERIDOS → DATOS CONFIRMADOS → MOTOR DE APLICABILIDAD → MÉTODO → RESULTADO → MEJORA → SEGUIMIENTO**

Principio rector:

> **La IA propone; el algoritmo calcula; el profesional valida, interpreta y decide.**

## Demostración mínima

### 1. Crear caso y tarea
Registrar un trabajo real y su contexto.

### 2. Cargar evidencia
La tarea puede tener varias evidencias. La evidencia no se considera automáticamente una medición.

### 3. Asistencia IA
La IA propone, sin decidir:
- observaciones;
- estado de la observación: observado / estimado / no determinable;
- factores 886 potencialmente presentes;
- métodos potencialmente pertinentes.

### 4. Validación profesional
El profesional puede confirmar, modificar o rechazar las propuestas.

### 5. Exposición
Registrar frecuencia, duración, período y fuente de la información sin convertir automáticamente esos datos en una puntuación.

### 6. Datos confirmados
Solo los datos confirmados pueden alimentar un cálculo.

### 7. Motor de aplicabilidad
El sistema muestra métodos potencialmente pertinentes, datos faltantes y exclusiones. La elección final queda en manos del profesional.

### 8. Método
RULA, REBA y NIOSH funcionan como módulos independientes y sus resultados no se mezclan en una escala común.

### 9. Resultado trazable
El resultado debe conservar una fotografía de los valores realmente utilizados, junto con método, versión, fecha y contexto.

## Caso demostrativo sugerido

Una tarea de limpieza con trabajo sobre una superficie ubicada por encima del nivel de los hombros.

La IA puede proponer, por ejemplo:
- miembro superior elevado: **OBSERVADO**;
- movimientos repetitivos: **ESTIMADO**;
- duración de la postura: **NO DETERMINABLE**.

También puede proponer factores 886 D, E y F.

El profesional decide cuáles confirma.

El sistema puede entonces mostrar RULA y/o REBA como potencialmente pertinentes, solicitar los datos que falten y evitar calcular hasta que estén confirmados.

## Qué no debe afirmarse en la demo

- La IA no mide ángulos con validez instrumental.
- Una fotografía no demuestra peso, fuerza, frecuencia, duración ni capacidad funcional.
- Una manifestación del trabajador no se convierte directamente en un dato de cálculo.
- RULA/REBA no diagnostican enfermedades.
- Un resultado ergonómico no establece por sí solo causalidad médico-laboral.
- El sistema no reemplaza al profesional.

## Diferencial que se quiere mostrar

El valor de Ergo está en conectar piezas que normalmente quedan separadas:

**trabajo real + evidencia + 886 + exposición + datos + aplicabilidad + métodos + trazabilidad + mejora.**

La novedad se presenta como una hipótesis de integración que debe contrastarse con el mercado, no como una afirmación absoluta de inexistencia de competidores.

## Estado del MVP

- Arquitectura multimétodo implementada.
- Res. SRT 886/2015 integrada como marco argentino.
- Evidencia múltiple por tarea.
- Propuestas de IA separadas de confirmaciones profesionales.
- Motor inicial de aplicabilidad.
- Módulos independientes de RULA, REBA y NIOSH.
- Snapshots de resultados.
- Backend de Gemini con clave en variable de entorno del servidor.
- Despliegue web en Vercel.

## Próximo bloque técnico

1. Auditar las matrices RULA/REBA/NIOSH contra sus fuentes primarias.
2. Mantener la procedencia de las planillas académicas de UTN como material de referencia, sin confundirlas con la fuente primaria del método.
3. Migrar cualquier entrada de puntuación intermedia hacia variables observables/medibles.
4. Completar el caso demostrativo.
5. Generar un informe/presentación de concurso a partir del flujo real de la aplicación.
