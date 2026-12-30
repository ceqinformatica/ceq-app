import { useRef, useState, useSyncExternalStore } from 'react';
import { alPedirToque, pedidoDeToque } from '../lib/pedir-toque';
import { Boton, Hoja, Mensaje } from './ui';

/** Versión web: la hoja con el botón que pide `pedirToque`. Va una sola vez, en src/app/_layout.tsx. */
export function UltimoToque() {
  const actual = useSyncExternalStore(alPedirToque, pedidoDeToque, pedidoDeToque);
  const [error, setError] = useState<string | null>(null);
  // Mientras la hoja baja se sigue viendo lo que tenía.
  const ultimo = useRef(actual);
  if (actual) ultimo.current = actual;
  const pedido = ultimo.current?.pedido;
  const tocar = () => {
    if (!actual) return;
    setError(null);
    // Sin esperar nada antes: es lo que el navegador pide para dejar abrir.
    actual.pedido.accion().then(() => actual.cerrar(true), () => setError('No se pudo. Probá de nuevo.'));
  };
  return (
    <Hoja visible={actual != null} titulo={pedido?.titulo ?? ''} onCerrar={() => { setError(null); actual?.cerrar(false); }}>
      <Mensaje texto={error} />
      <Boton texto={pedido?.boton ?? ''} onPress={tocar} />
    </Hoja>
  );
}
