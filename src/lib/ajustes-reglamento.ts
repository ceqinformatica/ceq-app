/**
 * Números del reglamento (Res. CSU 0108-00-2024) que el CEQ puede cambiar
 * desde el panel sin sacar una versión nueva de la app. Sin dependencias:
 * lo usan firma.ts y reglamento-fcq.ts. Los valores por defecto son los del
 * reglamento; al abrir la app se reemplazan por lo guardado en Supabase.
 */
export interface AjustesReglamento {
  /** Art. 46: recuperación para quien tiene la teoría desde este % hasta el mínimo. */
  recuperacionDesde: number;
  /** Nota mínima del examen de recuperación para que reemplace al parcial más bajo. */
  recuperacionMinimo: number;
  /** PG mínimo tras recuperar. */
  pgMinimoRecuperado: number;
  /** Art. 57: el final tiene que llegar a este % para ponderarse. */
  finalMinimo: number;
  /** Art. 57: peso de la firma (PG) y del final en la calificación, en % (suman 100). */
  pesoFirma: number;
  pesoFinal: number;
  /** Art. 58: rendimiento (%) desde el que se obtiene cada nota (el 1 es todo lo que queda por debajo del 2). */
  notaDos: number;
  notaTres: number;
  notaCuatro: number;
  notaCinco: number;
}

export const AJUSTES_POR_DEFECTO: AjustesReglamento = {
  recuperacionDesde: 30, recuperacionMinimo: 60, pgMinimoRecuperado: 50, finalMinimo: 60, pesoFirma: 40, pesoFinal: 60,
  notaDos: 60, notaTres: 71, notaCuatro: 81, notaCinco: 91,
};

let actuales: AjustesReglamento = { ...AJUSTES_POR_DEFECTO };

/** Lo que está vigente ahora. */
export const ajustes = (): AjustesReglamento => actuales;

const num = (v: unknown, def: number) => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100 ? n : def;
};

/** La escala tiene que ir creciendo (2 < 3 < 4 < 5); si no, vuelve a la del reglamento. */
function escalaValida(f: Partial<Record<keyof AjustesReglamento, unknown>> | null | undefined) {
  const d = AJUSTES_POR_DEFECTO;
  const e = { notaDos: num(f?.notaDos, d.notaDos), notaTres: num(f?.notaTres, d.notaTres), notaCuatro: num(f?.notaCuatro, d.notaCuatro), notaCinco: num(f?.notaCinco, d.notaCinco) };
  const enteros = [e.notaDos, e.notaTres, e.notaCuatro, e.notaCinco].every((n) => Number.isInteger(n) && n >= 1);
  return enteros && e.notaDos < e.notaTres && e.notaTres < e.notaCuatro && e.notaCuatro < e.notaCinco && e.notaDos > 0 ? e : { notaDos: d.notaDos, notaTres: d.notaTres, notaCuatro: d.notaCuatro, notaCinco: d.notaCinco };
}

/** Reemplaza lo vigente con lo que llegó de la base (cualquier valor roto vuelve al del reglamento). */
export function fijarAjustes(f: Partial<Record<keyof AjustesReglamento, unknown>> | null | undefined): AjustesReglamento {
  const d = AJUSTES_POR_DEFECTO;
  const pesoFirma = num(f?.pesoFirma, d.pesoFirma);
  const pesoFinal = num(f?.pesoFinal, d.pesoFinal);
  const sumanCien = Math.abs(pesoFirma + pesoFinal - 100) < 1e-6;
  actuales = {
    recuperacionDesde: num(f?.recuperacionDesde, d.recuperacionDesde),
    recuperacionMinimo: num(f?.recuperacionMinimo, d.recuperacionMinimo),
    pgMinimoRecuperado: num(f?.pgMinimoRecuperado, d.pgMinimoRecuperado),
    finalMinimo: num(f?.finalMinimo, d.finalMinimo),
    pesoFirma: sumanCien ? pesoFirma : d.pesoFirma,
    pesoFinal: sumanCien ? pesoFinal : d.pesoFinal,
    ...escalaValida(f),
  };
  return actuales;
}

/** Fila de la tabla reglamento_ajustes → ajustes. */
export const deFila = (r: { recuperacion_desde: number; recuperacion_minimo: number; pg_minimo_recuperado: number; final_minimo: number; peso_firma: number; peso_final: number; nota_2_desde?: number | null; nota_3_desde?: number | null; nota_4_desde?: number | null; nota_5_desde?: number | null }) =>
  fijarAjustes({
    recuperacionDesde: Number(r.recuperacion_desde), recuperacionMinimo: Number(r.recuperacion_minimo), pgMinimoRecuperado: Number(r.pg_minimo_recuperado),
    finalMinimo: Number(r.final_minimo), pesoFirma: Number(r.peso_firma), pesoFinal: Number(r.peso_final),
    notaDos: r.nota_2_desde == null ? undefined : Number(r.nota_2_desde), notaTres: r.nota_3_desde == null ? undefined : Number(r.nota_3_desde),
    notaCuatro: r.nota_4_desde == null ? undefined : Number(r.nota_4_desde), notaCinco: r.nota_5_desde == null ? undefined : Number(r.nota_5_desde),
  });

export type FormularioAjustes = Record<keyof AjustesReglamento, string>;

export const formularioDeAjustes = (a: AjustesReglamento): FormularioAjustes => ({
  recuperacionDesde: String(a.recuperacionDesde), recuperacionMinimo: String(a.recuperacionMinimo), pgMinimoRecuperado: String(a.pgMinimoRecuperado),
  finalMinimo: String(a.finalMinimo), pesoFirma: String(a.pesoFirma), pesoFinal: String(a.pesoFinal),
  notaDos: String(a.notaDos), notaTres: String(a.notaTres), notaCuatro: String(a.notaCuatro), notaCinco: String(a.notaCinco),
});

const ETIQUETAS: Record<keyof AjustesReglamento, string> = {
  recuperacionDesde: 'Recuperación: teoría desde', recuperacionMinimo: 'Recuperación: porcentaje mínimo', pgMinimoRecuperado: 'PG mínimo tras recuperar',
  finalMinimo: 'Final: porcentaje mínimo', pesoFirma: 'Peso de la firma', pesoFinal: 'Peso del final',
  notaDos: 'Nota 2 desde', notaTres: 'Nota 3 desde', notaCuatro: 'Nota 4 desde', notaCinco: 'Nota 5 desde',
};

/** Valida lo escrito en el panel. */
export function validarAjustes(f: FormularioAjustes): { ajustes: AjustesReglamento } | { error: string } {
  const out = {} as AjustesReglamento;
  for (const k of Object.keys(ETIQUETAS) as (keyof AjustesReglamento)[]) {
    const t = f[k].trim().replace(',', '.');
    const n = t === '' ? NaN : Number(t);
    if (!Number.isFinite(n) || n < 0 || n > 100) return { error: `${ETIQUETAS[k]}: escribí un número de 0 a 100.` };
    out[k] = n;
  }
  if (Math.abs(out.pesoFirma + out.pesoFinal - 100) > 1e-6) return { error: 'El peso de la firma y el del final tienen que sumar 100.' };
  if (![out.notaDos, out.notaTres, out.notaCuatro, out.notaCinco].every((n) => Number.isInteger(n) && n >= 1)) return { error: 'La escala va en números enteros (por ejemplo, 60, 71, 81, 91).' };
  if (!(out.notaDos > 0 && out.notaDos < out.notaTres && out.notaTres < out.notaCuatro && out.notaCuatro < out.notaCinco)) return { error: 'La escala tiene que ir creciendo: la nota 2 desde un porcentaje menor que la 3, y así hasta la 5.' };
  return { ajustes: out };
}
