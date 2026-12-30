import { router } from 'expo-router';
import { useState } from 'react';
import { BarraSuperior, Boton, Cargando, Mensaje, Pantalla } from '../components/ui';
import { ElegirPlan } from '../components/elegir-plan';
import { useMisCarreras } from '../components/MisCarreras';
import { useSesion } from '../context/SesionProvider';
import { useTema } from '../context/TemaProvider';
import { asegurarActivaEnLista, guardarEnLista } from '../datos/mis-carreras';
import { puedeAgregar } from '../lib/mis-carreras';
import { useCuenta } from '../components/useCuenta';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/perfil'));

/** "Agregar otra carrera" desde el perfil: se suma a la lista y la que estás viendo no cambia. */
export default function AgregarCarrera() {
  const miCuenta = useCuenta();
  useTema();
  const { sesion, perfil } = useSesion();
  const { lista, disponible, fallo, recargar } = useMisCarreras();
  const [error, setError] = useState<string | null>(null);
  return (
    <Pantalla>
      <BarraSuperior titulo="Agregar otra carrera" onVolver={volver} />
      {!lista && fallo ? (
        <>
          <Mensaje texto="No pudimos cargar tus carreras. Revisá tu conexión." />
          <Boton texto="Reintentar" variante="fantasma" compacto icono="refresh" onPress={recargar} />
        </>
      ) : !lista ? (
        <Cargando />
      ) : !disponible || !puedeAgregar(lista) ? (
        <Mensaje texto={disponible ? 'Ya cargaste el máximo de carreras.' : 'Todavía no se puede agregar otra carrera. Probá más tarde.'} />
      ) : (
        <>
          <ElegirPlan
            modo="paso"
            textoBoton="Agregar"
            excluirPlanes={lista.map((c) => c.planId)}
            pasoSiguiente="La carrera que estás viendo no cambia. Después la elegís desde Inicio o tu perfil."
            onCancelar={volver}
            onListo={async (e) => {
              if (!sesion) return;
              // La que ves ahora también queda en la lista: así podés volver a ella.
              const previo = await asegurarActivaEnLista(miCuenta, sesion.user.id, perfil);
              if (previo) return setError(previo);
              const err = await guardarEnLista(miCuenta, sesion.user.id, [{ carrera_id: e.carreraId, plan_id: e.planId, anio_ingreso: e.anio }]);
              setError(err);
              if (!err) volver();
            }}
          />
          <Mensaje texto={error} />
        </>
      )}
    </Pantalla>
  );
}
