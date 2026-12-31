import { useSesion } from '../context/SesionProvider';
import { cargarMisFinales } from '../datos/finales-oficiales';
import { usarDatos } from '../datos/usarDatos';
import { cuandoRinde, juntarAulas, yaPaso } from '../lib/elegir-finales';
import { textoLlamado } from '../lib/horario-finales';
import { espacio } from '../tema';
import { Fila, Seccion, Tarjeta } from './ui';
import { abrirPantalla } from './Transformacion';

/** Las fechas de final que publicó el CEQ para esta materia. Sin fechas publicadas no se muestra nada. */
export function FechasDeLaMateria({ materiaId }: { materiaId: string }) {
  const { perfil } = useSesion();
  const { datos } = usarDatos(
    () => cargarMisFinales(perfil?.carrera_id, perfil?.plan_id),
    [perfil?.carrera_id, perfil?.plan_id],
    // La misma que "Fechas de finales": se ve también sin conexión.
    { cache: perfil?.carrera_id ? `finales-oficiales:${perfil.carrera_id}` : null },
  );
  const fechas = juntarAulas((datos?.fechas ?? []).filter((f) => f.materiaId === materiaId && !yaPaso(f)));
  if (!fechas.length) return null;
  return (
    <>
      <Seccion>Fechas</Seccion>
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        {fechas.map((f, i) => (
          <Fila key={f.id} icono="calendar-outline" titulo={textoLlamado(f.llamado)} detalle={cuandoRinde(f)} onPress={() => abrirPantalla('/finales-fechas')} ultima={i === fechas.length - 1} />
        ))}
      </Tarjeta>
    </>
  );
}
