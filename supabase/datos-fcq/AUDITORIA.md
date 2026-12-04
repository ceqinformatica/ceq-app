# Auditoría de datos académicos (4/12/2026)

## Qué se encontró

1. **"Laboratorio" de más en el plan 2018.** La malla 2018 solo tiene las columnas `T+RP` y `Lab.`; ahí `Lab.` incluye prácticas que no son de laboratorio (resolución de problemas). El plan 2026 separa T, RP y P. Cuando una materia está en los dos planes con la misma carga total y en el 2026 no tiene P, se quitó el laboratorio en el 2018 (ejemplo: Termodinámica II, 3 h T + 2 h RP).
2. **Firma mínima 0 %.** Cuando el estudiante tiene aplicado el recuperatorio (Art. 46), el cálculo ponía el mínimo teórico en 0 y la pantalla lo mostraba como "Mínimo 0 %". Ahora se muestra el mínimo del reglamento y se explica la regla de PG ≥ 50 % (corregido en el código).
3. **Todo era fijo.** Mínimos de recuperación, PG, nota mínima del final, peso 40/60 y máximo de materias estaban en el código; ahora salen de la tabla `reglamento_ajustes` y se editan desde el panel.

## Materias del plan 2018 corregidas (11)

| Carrera | Materia | Antes | Evidencia (plan 2026) |
|---|---|---|---|
| F | Fisiopatología Humana | 2018: 3 h T+RP y 2 h Lab. | 2026: 3 h T, 2 h RP, sin práctica |
| F | Salud Pública | 2018: 2 h T+RP y 2 h Lab. | 2026: 2 h T, 2 h RP, sin práctica |
| F | Farmacia Clínica y Atención Farmacéutica | 2018: 2 h T+RP y 2 h Lab. | 2026: 2 h T, 2 h RP, sin práctica |
| B | Salud Pública y Epidemiología | 2018: 2 h T+RP y 2 h Lab. | 2026: 2 h T, 2 h RP, sin práctica |
| IQ | Cálculo Numérico | 2018: 2 h T+RP y 2 h Lab. | 2026: 2 h T, 2 h RP, sin práctica |
| IQ | Termodinámica II | 2018: 3 h T+RP y 2 h Lab. | 2026: 3 h T, 2 h RP, sin práctica |
| N | Metodología de la Investigación I | 2018: 2 h T+RP y 2 h Lab. | 2026: 2 h T, 2 h RP, sin práctica |
| N | Gastronomía Nutricional | 2018: 1 h T+RP y 2 h Lab. | 2026: 3 h T, 0 h RP, sin práctica |
| IA | Cálculo Numérico | 2018: 2 h T+RP y 2 h Lab. | 2026: 2 h T, 2 h RP, sin práctica |
| IA | Balances de Masa y Energía | 2018: 3 h T+RP y 2 h Lab. | 2026: 2 h T, 3 h RP, sin práctica |
| IA | Termodinámica II | 2018: 3 h T+RP y 2 h Lab. | 2026: 3 h T, 2 h RP, sin práctica |

## A revisar con la Secretaría o la cátedra (24)

Materias donde el plan 2018 y el 2026 no coinciden en tener práctica. No se tocaron: se pueden corregir una por una desde el panel (Carreras y planes).

| Carrera | Materia | Plan 2018 | Plan 2026 |
|---|---|---|---|
| F | Radiofarmacia | 2018: 2 T+RP / 2 Lab. | 2026: 3 T / 0 RP / 0 P (carga distinta) |
| F | Farmacoeconomía | 2018: 2 T+RP / 2 Lab. | 2026: 3 T / 0 RP / 0 P (carga distinta) |
| F | Gerenciamiento de Plantas Farmacéuticas | 2018: 2 T+RP / 2 Lab. | 2026: 3 T / 0 RP / 0 P (carga distinta) |
| B | Bioinformática | 2018: 2 T+RP / 2 Lab. | 2026: 3 T / 0 RP / 0 P (carga distinta) |
| B | Banco de Sangre y Hemovigilancia | 2018: 2 T+RP / 2 Lab. | 2026: 2 T / 1 RP / 0 P (carga distinta) |
| IQ | Computación y Algoritmia para Ingeniería | 2018: 3 T+RP / 3 Lab. | 2026: 2 T / 3 RP / 0 P (carga distinta) |
| IQ | Bioquímica | 2018: 2 T+RP / 2 Lab. | 2026: 2 T / 0 RP / 0 P (carga distinta) |
| IQ | Diseño Técnico | 2018: 0 T+RP / 3 Lab. | 2026: 2 T / 0 RP / 0 P (carga distinta) |
| IQ | Operaciones Unitarias III | 2018: 3 T+RP / 3 Lab. | 2026: 3 T / 2 RP / 0 P (carga distinta) |
| IQ | Instrumentación y Control de Procesos | 2018: 4 T+RP / 1 Lab. | 2026: 2 T / 2 RP / 0 P (carga distinta) |
| IQ | Simulación y Optimización de Procesos | 2018: 3 T+RP / 3 Lab. | 2026: 2 T / 2 RP / 0 P (carga distinta) |
| QI | Gestión y Control de Procesos | 2018: 4 T+RP / 0 Lab. | 2026: 2 T / 0 RP / 2 P |
| QI | Gestión de Calidad | 2018: 4 T+RP / 0 Lab. | 2026: 2 T / 0 RP / 2 P |
| QI | Química Analítica Aplicada al Peritaje | 2018: 3 T+RP / 0 Lab. | 2026: 2 T / 0 RP / 2 P (carga distinta) |
| CTA | Gestión de Calidad | 2018: 4 T+RP / 0 Lab. | 2026: 2 T / 0 RP / 2 P |
| CTA | Introducción a la Ingeniería de Alimentos | 2018: 4 T+RP / 2 Lab. | 2026: 2 T / 2 RP / 0 P (carga distinta) |
| CTA | Envases y Embalajes | 2018: 3 T+RP / 0 Lab. | 2026: 2 T / 0 RP / 1 P |
| N | Alimentación y Cultura | 2018: 2 T+RP / 2 Lab. | 2026: 2 T / 0 RP / 0 P (carga distinta) |
| N | Metodología de la Investigación II | 2018: 3 T+RP / 2 Lab. | 2026: 2 T / 2 RP / 0 P (carga distinta) |
| N | Trabajo de Grado | 2018: 3 T+RP / 25 Lab. | 2026: 2 T / 0 RP / 0 P (carga distinta) |
| IA | Computación y Algoritmia para Ingeniería | 2018: 3 T+RP / 3 Lab. | 2026: 2 T / 3 RP / 0 P (carga distinta) |
| IA | Instrumentación y Control de Procesos | 2018: 4 T+RP / 1 Lab. | 2026: 2 T / 2 RP / 0 P (carga distinta) |
| IA | Procesos en la Industria Alimentaria II | 2018: 6 T+RP / 1 Lab. | 2026: 4 T / 2 RP / 0 P (carga distinta) |
| IA | Tecnología Cervecera | 2018: 2 T+RP / 2 Lab. | 2026: 3 T / 0 RP / 0 P (carga distinta) |

## Lo que no se pudo verificar

- Los códigos de asignatura no figuran en las resoluciones (`codigo` queda vacío).
- Las reglas de firma por materia (Art. 44 permite excepciones por cátedra) no están publicadas: todas usan la regla general (teoría 50 %, práctica 60 %, asistencia 60 % / 100 %).
- Materias que existen solo en uno de los dos planes no se pueden contrastar entre sí.
- Las `dudas` de cada JSON (lecturas dudosas de los escaneos) siguen vigentes; ver README.md.
