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
  usuario_id: string | null;
  creado_en: string;
};

export const NOMBRE_CLAVE: Record<string, string> = {
  ajustes: 'Personalizar la app',
  glosario: 'Glosario',
  recorrido: 'Recorrido de bienvenida (textos)',
  recorrido_pasos: 'Recorrido de bienvenida (editor web)',
  carnet: 'Texto del carnet',
  contactos: 'Contactos y buzón',
  reglamento: 'Reglamento',
};

const CAMPOS_REGLAMENTO: Record<string, string> = {
  recuperacion_desde: 'Recuperatorio: teoría desde',
  recuperacion_minimo: 'Recuperatorio: porcentaje mínimo',
  pg_minimo_recuperado: 'PG mínimo tras recuperar',
  final_minimo: 'Porcentaje mínimo del final',
  peso_firma: 'Peso de la firma',
  peso_final: 'Peso del final',
  nota_2_desde: 'Nota 2 desde',
  nota_3_desde: 'Nota 3 desde',
  nota_4_desde: 'Nota 4 desde',
  nota_5_desde: 'Nota 5 desde',
};

export const nombreDelCambio = (c: Pick<CambioAdmin, 'clave'>) => NOMBRE_CLAVE[c.clave] ?? c.clave;

const esObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

const nombresAjustes = (v: unknown, k: 'apagadas' | 'textos' | 'redes') => {
  const x = esObjeto(v) ? v[k] : null;
  if (k === 'apagadas') return Array.isArray(x) ? x.map(String) : [];
  if (k === 'redes') return Array.isArray(x) ? x.map((r) => (esObjeto(r) ? `${String(r.etiqueta)}=${String(r.enlace)}` : '')) : [];
  return esObjeto(x) ? Object.entries(x).map(([id, t]) => `${id}=${String(t)}`) : [];
};

/** Qué cambió dentro de "Personalizar la app": funciones, títulos y redes. */
export function resumenAjustes(antes: unknown, despues: unknown): string {
  const lineas: string[] = [];
  const dif = (k: 'apagadas' | 'textos' | 'redes', etiqueta: string) => {
    const a = new Set(nombresAjustes(antes, k));
    const d = new Set(nombresAjustes(despues, k));
    const cambian = [...a, ...d].filter((x) => a.has(x) !== d.has(x));
    if (cambian.length) lineas.push(`${etiqueta}: ${new Set(cambian.map((x) => x.split('=')[0])).size} cambio(s)`);
  };
  dif('apagadas', 'Funciones ocultas');
  dif('textos', 'Títulos');
  dif('redes', 'Redes');
  const ordenDe = (v: unknown) => (esObjeto(v) && Array.isArray(v.orden) ? v.orden.map(String).join() : '');
  if (ordenDe(antes) !== ordenDe(despues)) lineas.push('Orden de los servicios: cambió');
  return lineas.length ? lineas.join('\n') : 'Sin cambios visibles';
}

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
  if (c.clave === 'ajustes') return resumenAjustes(c.antes, c.despues);
  if (Array.isArray(c.antes) && Array.isArray(c.despues)) return `Pasó de ${c.antes.length} a ${c.despues.length} elementos`;
  return 'Se cambió el contenido';
}

/** El reglamento recién creado no se deshace (no hay valores de antes). */
export const sePuedeDeshacer = (c: CambioAdmin) => c.tabla === 'textos_app' || esObjeto(c.antes);

/**
 * Solo se deshace lo último que se cambió de cada cosa: volver a un valor viejo
 * borraría en silencio los cambios que vinieron después. La lista viene de más nuevo a más viejo.
 */
export const esUltimoDeSuClave = (c: CambioAdmin, lista: readonly CambioAdmin[]) =>
  !lista.some((x) => x.tabla === c.tabla && x.clave === c.clave && x.id > c.id);

/** Los números que cambió este cambio (para volver solo esos). */
export function camposQueCambiaron(antes: unknown, despues: unknown): string[] {
  if (!esObjeto(antes) || !esObjeto(despues)) return [];
  return Object.keys(CAMPOS_REGLAMENTO).filter((k) => antes[k] !== despues[k]);
}

/** Los números del reglamento que se vuelven a poner al deshacer: solo columnas conocidas. */
export function valoresDeReglamento(antes: unknown, soloEstos?: readonly string[]): Record<string, number> | null {
  if (!esObjeto(antes)) return null;
  const salida: Record<string, number> = {};
  for (const k of Object.keys(CAMPOS_REGLAMENTO)) {
    if (soloEstos && !soloEstos.includes(k)) continue;
    const v = antes[k];
    if (v == null) continue;
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    salida[k] = n;
  }
  return Object.keys(salida).length ? salida : null;
}
