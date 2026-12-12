import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useSesion } from '../context/SesionProvider';
import { agregarFinalesAAgenda, cargarMisFinales, estaEnAgenda } from '../datos/finales-oficiales';
import { usarDatos } from '../datos/usarDatos';
import { rango } from '../lib/calendario';
import { textoError } from '../lib/errores';
import { avisosDeFinales } from '../lib/finales-publicados';
import { espacio } from '../tema';
import { Boton, Mensaje, s, Seccion, Tarjeta } from './ui';

/**
 * Inicio: "Salieron las fechas de final de …" para materias firmadas cuyas
 * fechas oficiales (las que publicó el CEQ) todavía no están en tu agenda.
 * Usa la misma caché que Fechas de finales.
 */
export function AvisoFinalesPublicados() {
  const { perfil } = useSesion();
  const { datos, recargar } = usarDatos(
    () => cargarMisFinales(perfil?.carrera_id, perfil?.plan_id),
    [perfil?.carrera_id, perfil?.plan_id],
    { cache: perfil?.carrera_id ? `finales-oficiales:${perfil.carrera_id}` : null },
  );
  const [agregando, setAgregando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null);
  const avisos = useMemo(() => (datos ? avisosDeFinales(datos.fechas, (f) => estaEnAgenda(f, datos.enAgenda)) : []), [datos]);

  if (!avisos.length && !aviso) return null;

  const agregar = async (materiaId: string) => {
    const a = avisos.find((x) => x.materiaId === materiaId);
    if (!a || !datos) return;
    setAgregando(materiaId);
    setAviso(null);
    try {
      const n = await agregarFinalesAAgenda(a.fechas, datos.enAgenda);
      setAviso({ tipo: 'exito', texto: `Listo: ${n === 1 ? 'el final de' : `los ${n} llamados de`} ${a.materia} ${n === 1 ? 'quedó' : 'quedaron'} en tu agenda. Te avisamos un día antes.` });
      await recargar();
    } catch (e) {
      setAviso({ tipo: 'error', texto: textoError(e, 'No se pudo agregar a tu agenda.') });
    } finally {
      setAgregando(null);
    }
  };

  return (
    <>
      <Seccion icono="document-text-outline" accion={{ texto: 'Ver fechas', onPress: () => router.push('/finales-fechas') }}>Fechas de finales</Seccion>
      {avisos.length > 0 && (
        <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
          {avisos.map((a, i) => (
            <View key={a.materiaId} style={[{ paddingVertical: espacio.m }, i < avisos.length - 1 && s.filaLinea]}>
              <Text style={s.filaTitulo} numberOfLines={2}>Salieron las fechas de final de {a.materia}</Text>
              <Text style={s.filaDetalle}>
                {a.fechas.length === 1 ? `Un llamado: el ${rango(a.primera, a.primera)}.` : `${a.fechas.length} llamados. El primero es el ${rango(a.primera, a.primera)}.`}
              </Text>
              <Boton
                texto="Agregar a mi agenda"
                icono="calendar"
                compacto
                cargando={agregando === a.materiaId}
                deshabilitado={agregando != null && agregando !== a.materiaId}
                onPress={() => agregar(a.materiaId)}
                estilo={{ marginTop: espacio.s, alignSelf: 'flex-start' }}
              />
            </View>
          ))}
        </Tarjeta>
      )}
      <Mensaje tipo={aviso?.tipo} texto={aviso?.texto ?? null} />
    </>
  );
}
