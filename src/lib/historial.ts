/**
 * Historial de cambios del panel (tabla cambios_admin): cómo se describe cada
 * cambio y qué se puede deshacer. Sin dependencias de React ni de Supabase.
 */
export type CambioAdmin = {
  id: number;
  tabla: 'textos_app' | 'reglamento_ajustes';
  clave: string;
  antes: unknown;
  despues: unknown;
  usuario_nombre: string | null;
  creado_en: string;
};

export const NOMBRE_CLAVE: Record<string, string> = {
  ajustes: 'Personalizar la app',
  glosario: 'Glosario',
  recorrido: 'Recorrido de bienvenida',
  carnet: 'Texto del carnet',
  contactos: 'Contactos y buzón',
  reglamento: 'Reglamento',
};

const CAMPOS_REGLAMENTO: Record<string, string> = {
  recuperacion_desde: 'Recuperatorio: teoría desde',
  recuperacion_minimo: 'Recuperatorio: nota mínima',
  pg_minimo_recuperado: 'PG mínimo tras recuperar',
  final_minimo: 'Nota mínima del final',
  peso_firma: 'Peso de la firma',
  peso_final: 'Peso del final',
  nota_2_desde: 'Nota 2 desde',
  nota_3_desde: 'Nota 3 desde',
  nota_4_desde: 'Nota 4 desde',
  nota_5_desde: 'Nota 5 desde',
};

export const nombreDelCambio = (c: Pick<CambioAdmin, 'clave'>) => NOMBRE_CLAVE[c.clave] ?? c.clave;

const esObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** "Peso de la firma: 40 → 50"; para los textos, una frase corta. */
export function resumenDelCambio(c: CambioAdmin): string {
  if (c.tabla === 'reglamento_ajustes') {
    if (!esObjeto(c.antes) || !esObjeto(c.despues)) return 'Se cargaron los valores del reglamento';
    const lineas = Object.entries(CAMPOS_REGLAMENTO)
      .filter(([k]) => c.antes && c.despues && (c.antes as Record<string, unknown>)[k] !== (c.despues as Record<string, unknown>)[k])
      .map(([k, nombre]) => `${nombre}: ${String((c.antes as Record<string, unknown>)[k])} → ${String((c.despues as Record<string, unknown>)[k])}`);
    return lineas.length ? lineas.join('\n') : 'Sin cambios en los números';
  }
  if (c.antes == null) return 'Se personalizó por primera vez';
  if (c.despues == null) return 'Se volvió al original de la app';
  return 'Se cambió lo que había';
}

/** El reglamento recién creado no se deshace (no hay valores de antes). */
export const sePuedeDeshacer = (c: CambioAdmin) => c.tabla === 'textos_app' || esObjeto(c.antes);

/** Los números del reglamento que se vuelven a poner al deshacer: solo columnas conocidas. */
export function valoresDeReglamento(antes: unknown): Record<string, number> | null {
  if (!esObjeto(antes)) return null;
  const salida: Record<string, number> = {};
  for (const k of Object.keys(CAMPOS_REGLAMENTO)) {
    const v = antes[k];
    if (v == null) continue;
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    salida[k] = n;
  }
  return Object.keys(salida).length ? salida : null;
}
