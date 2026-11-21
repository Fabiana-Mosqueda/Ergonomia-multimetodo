# Convenciones de fronteras angulares

Los cortes siguientes describen la lógica implementada. Los puntos marcados como ambiguos conservan el resultado actual del código; no afirman una interpretación definitiva de la fuente primaria.

| Método | Segmento | Corte (°) | Convención actual |
|---|---|---:|---|
| RULA | Brazo en flexión | 20, 45, 90 | Ambiguos; el código actual produce 1 en 20°, 3 en 45° y 3 en 90°. El valor a 45° es alto; a 20° y 90° es bajo. |
| RULA | Brazo en extensión | 20 | Inequívoco en la implementación actual. |
| RULA | Antebrazo | 60, 100 | Inequívocos; los límites se incluyen en el rango de puntuación 1. |
| RULA | Muñeca | 15 | Ambiguo; el código actual asigna el valor bajo en 15°. |
| RULA | Cuello | 10, 20 | Ambiguos; el código actual asigna el valor bajo en cada límite exacto. |
| RULA | Tronco | 20, 60 | Ambiguos; el código actual asigna el valor bajo en cada límite exacto. |
| REBA | Brazo | 20, 45 | Ambiguos; el código actual usa el valor alto en el límite. |
| REBA | Tronco | 20 | Ambiguo; el código actual usa el valor alto en el límite. |

Las advertencias de cercanía se generan para una estimación 2D situada a 5° o menos del corte y se muestran junto al resultado y en el informe. No cambian la puntuación.

RULA usa `abduccion` como campo observacional para “abducción o rotación” del brazo; el cambio de rótulo no modifica el cálculo.
