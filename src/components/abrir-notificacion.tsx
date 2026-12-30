/**
 * Abrir la pantalla de la notificación que se tocó. Si es de otra carrera de tu lista ("Ya está el horario
 * de finales de Farmacia" viendo Química), antes ofrece pasar a esa: las fechas de finales y el horario
 * oficial muestran la carrera que está a la vista.
 */
import { useCallback, useEffect, useState } from 'react';
import { useSesion } from '../context/SesionProvider';
import { cargarMisCarreras } from '../datos/mis-carreras';
import { carreraParaAbrir, rutaSigueLaCarrera, type CarreraCargada } from '../lib/mis-carreras';
import { conLimite } from '../lib/reintento';
import { Confirmacion } from './Confirmacion';
import { useCambiarCarrera } from './MisCarreras';
import { abrirPantalla } from './Transformacion';

const ir = (ruta: string) => abrirPantalla(ruta as never);
/** Buscar la lista no puede demorar la notificación más que esto. */
const LIMITE_LISTA_MS = 8000;

export function useAbrirNotificacion() {
  const { perfil } = useSesion();
  const cambiar = useCambiarCarrera();
  const [pedido, setPedido] = useState<{ ruta: string; carrera: CarreraCargada } | null>(null);
  const [cambiando, setCambiando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Lo que quedó sin contestar es de la cuenta que tocó la notificación.
  useEffect(() => setPedido(null), [perfil?.id]);

  const abrir = useCallback(
    async (ruta: string, carreraId: string | null) => {
      if (!carreraId || !perfil?.carrera_id || carreraId === perfil.carrera_id || !rutaSigueLaCarrera(ruta)) return ir(ruta);
      // Sin internet no se puede cambiar de carrera: se abre igual, con la que está a la vista.
      const mias = await conLimite(cargarMisCarreras(perfil), LIMITE_LISTA_MS).catch(() => null);
      const carrera = mias && carreraParaAbrir(mias.lista, carreraId);
      if (!carrera) return ir(ruta);
      setError(null);
      setPedido({ ruta, carrera });
    },
    [perfil],
  );

  const confirmar = async () => {
    if (!pedido) return;
    setCambiando(true);
    const e = await cambiar(pedido.carrera);
    setCambiando(false);
    setError(e);
    if (e) return;
    setPedido(null);
    ir(pedido.ruta);
  };

  const dialogo = (
    <Confirmacion
      visible={!!pedido}
      icono="swap-horizontal"
      titulo={`¿Ver ${pedido?.carrera.carreraNombre ?? 'esta carrera'}?`}
      detalle={error ?? 'La notificación es de esa carrera y ahora estás viendo otra. Lo de la otra queda guardado y volvés con un toque desde Inicio.'}
      textoBoton="Ver esta carrera"
      cargando={cambiando}
      onCancelar={() => setPedido(null)}
      onConfirmar={confirmar}
    />
  );
  return { abrir, dialogo };
}
