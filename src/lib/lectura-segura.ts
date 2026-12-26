/**
 * Lee un dato del almacenamiento cifrado y, si falla, vuelve a probar.
 *
 * En Android la lectura puede fallar un instante (el almacén de claves del
 * sistema está ocupado) aunque el dato siga guardado. Si no hay dato, el
 * almacenamiento contesta null sin fallar: por eso un error quiere decir que
 * hay algo guardado que no se pudo leer. Si falla siempre, se lanza el error:
 * quien llama no puede tomarlo como "no hay nada guardado".
 */
export async function leerConReintento<T>(leer: () => Promise<T>, pausas: readonly number[] = [100, 400]): Promise<T> {
  for (const ms of pausas) {
    try {
      return await leer();
    } catch {
      await new Promise((r) => setTimeout(r, ms));
    }
  }
  return leer();
}
