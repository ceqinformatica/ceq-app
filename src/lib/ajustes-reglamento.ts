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
}

export const AJUSTES_POR_DEFECTO: AjustesReglamento = {
  recuperacionDesde: 30, recuperacionMinimo: 60, pgMinimoRecuperado: 50, finalMinimo: 60, pesoFirma: 40, pesoFinal: 60,
};

let actuales: AjustesReglamento = { ...AJUSTES_POR_DEFECTO };

/** Lo que está vigente ahora. */
export const ajustes = (): AjustesReglamento => actuales;

const num = (v: unknown, def: number) => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100 ? n : def;
};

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
  };
  return actuales;
}

/** Fila de la tabla reglamento_ajustes → ajustes. */
export const deFila = (r: { recuperacion_desde: number; recuperacion_minimo: number; pg_minimo_recuperado: number; final_minimo: number; peso_firma: number; peso_final: number }) =>
  fijarAjustes({
    recuperacionDesde: Number(r.recuperacion_desde), recuperacionMinimo: Number(r.recuperacion_minimo), pgMinimoRecuperado: Number(r.pg_minimo_recuperado),
    finalMinimo: Number(r.final_minimo), pesoFirma: Number(r.peso_firma), pesoFinal: Number(r.peso_final),
  });

export type FormularioAjustes = Record<keyof AjustesReglamento, string>;

export const formularioDeAjustes = (a: AjustesReglamento): FormularioAjustes => ({
  recuperacionDesde: String(a.recuperacionDesde), recuperacionMinimo: String(a.recuperacionMinimo), pgMinimoRecuperado: String(a.pgMinimoRecuperado),
  finalMinimo: String(a.finalMinimo), pesoFirma: String(a.pesoFirma), pesoFinal: String(a.pesoFinal),
});

const ETIQUETAS: Record<keyof AjustesReglamento, string> = {
  recuperacionDesde: 'Recuperación: teoría desde', recuperacionMinimo: 'Recuperación: nota mínima', pgMinimoRecuperado: 'PG mínimo tras recuperar',
  finalMinimo: 'Final: nota mínima', pesoFirma: 'Peso de la firma', pesoFinal: 'Peso del final',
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
  if (out.recuperacionDesde > out.recuperacionMinimo + 100) return { error: 'Revisá los valores de recuperación.' };
  return { ajustes: out };
}
