import { router } from 'expo-router';
import { BarraSuperior, Pantalla } from '../components/ui';
import { ElegirPlan } from '../components/elegir-plan';
import { useMisCarreras } from '../components/MisCarreras';
import { useTema } from '../context/TemaProvider';
import { puedeAgregar } from '../lib/mis-carreras';
import { volverA } from '../components/Transformacion';

const volver = () => volverA('/perfil');

/**
 * "Cambiar carrera o plan" desde el perfil. El plan de ahora sigue hasta
 * tocar Guardar: cancelar o cerrar la app no deja la cuenta sin plan.
 */
export default function CambiarPlan() {
  useTema();
  const { lista, disponible } = useMisCarreras();
  return (
    <Pantalla>
      <BarraSuperior titulo="Cambiar carrera o plan" onVolver={volver} />
      <ElegirPlan
        modo="cambio"
        excluirPlanes={lista?.filter((c) => !c.activa).map((c) => c.planId)}
        onGuardado={() => router.replace('/')} onCancelar={volver}
        // En lugar de esta pantalla: al terminar se vuelve al perfil, donde ya se ve la carrera nueva.
        onAgregarOtra={disponible && lista && puedeAgregar(lista) ? () => router.replace('/agregar-carrera') : undefined}
      />
    </Pantalla>
  );
}
