import { useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';
import { TodosLosApuntes } from '../../components/apuntes-materia';
import { BarraSuperior, Pantalla, s } from '../../components/ui';
import { useSesion } from '../../context/SesionProvider';
import { useTema } from '../../context/TemaProvider';
import { cargarMalla } from '../../datos/academico';
import { usarDatos } from '../../datos/usarDatos';
import { volverA } from '../../components/Transformacion';

/** Todos los apuntes de una materia. Se llega con "Ver todos" desde su ficha. */
export default function ApuntesDeUnaMateria() {
  useTema();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { perfil } = useSesion();
  const planId = perfil?.plan_id ?? '';
  // Lo mismo que ya guardó la ficha: el nombre aparece enseguida, también sin conexión.
  const { datos } = usarDatos(() => cargarMalla(planId, perfil?.carrera_id), [planId, perfil?.carrera_id], { cache: `malla:${planId}` });
  const nombre = datos?.materiasDb.find((m) => m.id === id)?.nombre;
  return (
    <Pantalla>
      <BarraSuperior titulo="Apuntes" onVolver={() => volverA(`/materia/${id}`)}>
        {nombre ? <Text style={[s.filaDetalle, { textAlign: 'center' }]}>{nombre}</Text> : null}
      </BarraSuperior>
      <TodosLosApuntes materiaId={id} />
    </Pantalla>
  );
}
