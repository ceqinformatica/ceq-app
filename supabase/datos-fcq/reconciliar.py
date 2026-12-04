#!/usr/bin/env python3
"""Compara los planes 2018 y 2026 de cada carrera y genera:

  * supabase/migrations/20261204040000_catalogo_horas_y_laboratorios.sql
    (horas T / RP / P de cada materia y corrección de "tiene laboratorio")
  * supabase/datos-fcq/AUDITORIA.md (lo corregido y lo que hay que revisar)

Por qué: la malla 2018 (Res. CSU 0421-0426-00-2024) solo tiene dos columnas,
"T+RP" y "Lab.", y ahí la columna "Lab." incluye prácticas que NO son de
laboratorio (por ejemplo Termodinámica II: 3 h de teoría y 2 h de
resolución de problemas). El plan 2026 separa T, RP y P. Si una materia
está en los dos planes con la misma carga horaria total y en el 2026 no
tiene P, las horas "Lab." del 2018 son RP y la materia no tiene laboratorio.

Uso:  python3 supabase/datos-fcq/reconciliar.py
"""
import json
import pathlib
import unicodedata

import generar_seed as g

AQUI = pathlib.Path(__file__).resolve().parent
RAIZ = AQUI.parent
MIGRACION = RAIZ / "migrations" / "20261204040000_catalogo_horas_y_laboratorios.sql"
INFORME = AQUI / "AUDITORIA.md"
SIGLAS = ["F", "B", "IQ", "QI", "CTA", "N", "IA"]


def norm(s):
    return "".join(c for c in unicodedata.normalize("NFD", s.lower()) if unicodedata.category(c) != "Mn").strip()


def cargar(sigla, anio):
    ruta = AQUI / f"{sigla}-{anio}.json"
    d = json.loads(ruta.read_text(encoding="utf-8"))
    filas = {}
    for m in d["materias"]:
        filas[norm(m[1])] = (m, False)
    for m in d.get("optativas", {}).get("materias", []):
        filas.setdefault(norm(m[1]), (m, True))
    return d, filas


def ids(d, sigla):
    """id de la materia en el seed (mismo criterio que generar_seed.py)."""
    plan = d["plan"]
    obligatorias = {m[1] for m in d["materias"]}
    out = {}
    for m in d["materias"]:
        out[norm(m[1])] = g.uid("materia", sigla, plan, m[1])
    for m in d.get("optativas", {}).get("materias", []):
        out.setdefault(norm(m[1]), g.uid("materia", sigla, plan, "optativa", m[1]))
    return out


def main():
    sql = [
        "-- Horas por tipo (teoría / resolución de problemas / práctica) de cada materia",
        "-- y corrección de \"tiene laboratorio\" en el plan 2018. GENERADO por",
        "-- supabase/datos-fcq/reconciliar.py; ver supabase/datos-fcq/AUDITORIA.md.",
        "-- Se puede ejecutar más de una vez.",
        "begin;",
    ]
    informe = ["# Auditoría de datos académicos (4/12/2026)", ""]
    corregidas, revisar = [], []
    for sigla in SIGLAS:
        d18, f18 = cargar(sigla, 2018)
        d26, f26 = cargar(sigla, 2026)
        id18, id26 = ids(d18, sigla), ids(d26, sigla)
        # Plan 2026: T, RP, P directos.
        for k, (m, _o) in f26.items():
            t, rp, p = m[2], m[3], m[4]
            sql.append(f"update public.materias set horas_teoria = {t}, horas_rp = {rp}, horas_lab = {p} where id = '{id26[k]}';")
        # Plan 2018: T+RP junto y Lab; corregido con el 2026 cuando se puede.
        for k, (m, _o) in f18.items():
            tr, lab = m[2] + m[3], m[4]
            t, rp, p = tr, 0, lab
            tiene = lab > 0
            if k in f26:
                x = f26[k][0]
                igual = (x[2] + x[3] + x[4]) == (tr + lab)
                if lab > 0 and x[4] == 0 and igual:
                    t, rp, p, tiene = x[2], x[3], 0, False
                    corregidas.append((sigla, m[1], f"2018: {tr} h T+RP y {lab} h Lab.", f"2026: {x[2]} h T, {x[3]} h RP, sin práctica"))
                elif igual and (x[4] > 0) != (lab > 0):
                    revisar.append((sigla, m[1], f"2018: {tr} T+RP / {lab} Lab.", f"2026: {x[2]} T / {x[3]} RP / {x[4]} P"))
                elif not igual and (x[4] > 0) != (lab > 0):
                    revisar.append((sigla, m[1], f"2018: {tr} T+RP / {lab} Lab.", f"2026: {x[2]} T / {x[3]} RP / {x[4]} P (carga distinta)"))
            if not tiene and lab > 0:
                pass
            sql.append(
                f"update public.materias set horas_teoria = {t}, horas_rp = {rp}, horas_lab = {p}"
                + (", tiene_laboratorio = false" if (lab > 0 and not tiene) else "")
                + f" where id = '{id18[k]}';"
            )
    sql += ["", "commit;", ""]
    MIGRACION.write_text("\n".join(sql), encoding="utf-8")

    informe += [
        "## Qué se encontró",
        "",
        "1. **\"Laboratorio\" de más en el plan 2018.** La malla 2018 solo tiene las columnas `T+RP` y `Lab.`; ahí `Lab.` incluye prácticas que no son de laboratorio (resolución de problemas). El plan 2026 separa T, RP y P. Cuando una materia está en los dos planes con la misma carga total y en el 2026 no tiene P, se quitó el laboratorio en el 2018 (ejemplo: Termodinámica II, 3 h T + 2 h RP).",
        "2. **Firma mínima 0 %.** Cuando el estudiante tiene aplicado el recuperatorio (Art. 46), el cálculo ponía el mínimo teórico en 0 y la pantalla lo mostraba como \"Mínimo 0 %\". Ahora se muestra el mínimo del reglamento y se explica la regla de PG ≥ 50 % (corregido en el código).",
        "3. **Todo era fijo.** Mínimos de recuperación, PG, nota mínima del final, peso 40/60 y máximo de materias estaban en el código; ahora salen de la tabla `reglamento_ajustes` y se editan desde el panel.",
        "",
        f"## Materias del plan 2018 corregidas ({len(corregidas)})",
        "",
        "| Carrera | Materia | Antes | Evidencia (plan 2026) |",
        "|---|---|---|---|",
    ]
    informe += [f"| {a} | {b} | {c} | {d} |" for a, b, c, d in corregidas]
    informe += [
        "",
        f"## A revisar con la Secretaría o la cátedra ({len(revisar)})",
        "",
        "Materias donde el plan 2018 y el 2026 no coinciden en tener práctica. No se tocaron: se pueden corregir una por una desde el panel (Carreras y planes).",
        "",
        "| Carrera | Materia | Plan 2018 | Plan 2026 |",
        "|---|---|---|---|",
    ]
    informe += [f"| {a} | {b} | {c} | {d} |" for a, b, c, d in revisar]
    informe += [
        "",
        "## Lo que no se pudo verificar",
        "",
        "- Los códigos de asignatura no figuran en las resoluciones (`codigo` queda vacío).",
        "- Las reglas de firma por materia (Art. 44 permite excepciones por cátedra) no están publicadas: todas usan la regla general (teoría 50 %, práctica 60 %, asistencia 60 % / 100 %).",
        "- Materias que existen solo en uno de los dos planes no se pueden contrastar entre sí.",
        "- Las `dudas` de cada JSON (lecturas dudosas de los escaneos) siguen vigentes; ver README.md.",
        "",
    ]
    INFORME.write_text("\n".join(informe), encoding="utf-8")
    print(f"{len(corregidas)} corregidas, {len(revisar)} para revisar")


if __name__ == "__main__":
    main()
