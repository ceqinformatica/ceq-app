/**
 * Cambiar el PDF de un horario sin que los estudiantes se queden sin ninguno.
 *
 * Si se corta la red justo después de guardar la ruta nueva, llega un error
 * aunque la base ya la tenga: por eso, ante un error, se vuelve a leer. El
 * archivo nuevo se borra solo si la base rechazó el cambio y no lo nombra; ante
 * la duda queda, que un archivo de más no molesta.
 */
export async function reemplazarPdf(op: {
  nuevo: string;
  anterior: string | null;
  subir: () => Promise<void>;
  /** Deja la ruta nueva en la base. */
  guardar: () => Promise<void>;
  /** Ruta que tiene hoy la base. */
  leer: () => Promise<string | null>;
  borrar: (ruta: string) => Promise<unknown>;
}): Promise<string> {
  await op.subir();
  try {
    await op.guardar();
  } catch (e) {
    let hoy: string | null;
    try {
      hoy = await op.leer();
    } catch {
      throw e;
    }
    if (hoy !== op.nuevo) {
      // Con código, contestó la base; sin código fue la red, y el cambio todavía puede estar llegando.
      if ((e as { code?: string } | null)?.code) await op.borrar(op.nuevo).catch(() => undefined);
      throw e;
    }
  }
  // El anterior ya no lo nombra nadie. Si no se puede borrar, no pasa nada.
  if (op.anterior && op.anterior !== op.nuevo) await op.borrar(op.anterior).catch(() => undefined);
  return op.nuevo;
}
