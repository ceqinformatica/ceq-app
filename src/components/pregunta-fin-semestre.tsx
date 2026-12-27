import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Boton, Mensaje, s, Tarjeta } from './ui';
import { crearClases, vaciarHorario, type NuevaClase } from '../datos/agenda';
import { textoError } from '../lib/errores';
import { fechaLarga } from '../lib/fin-semestre';
import { espacio } from '../tema';

/**
 * En Inicio, cuando el calendario de la facultad ya pasó el último día de clases y el horario sigue
 * cargado: pregunta una sola vez por semestre si terminaron. Solo con el sí se vacía el horario.
 */
export function PreguntaFinSemestre({ uid, terminaron, hayClases, onCambio }: {
  uid: string | undefined;
  /** Último día de clases que ya pasó (AAAA-MM-DD), o null si no hay nada que preguntar. */
  terminaron: string | null;
  hayClases: boolean;
  /** El horario cambió: hay que volver a cargar Inicio (y con él, el widget). */
  onCambio: () => void;
}) {
  const clave = uid ? `ceq.finClases.v1:${uid}` : null;
  /** El fin de clases por el que ya contestó; undefined mientras se lee. */
  const [contestada, setContestada] = useState<string | null | undefined>(undefined);
  /** Lo que se acaba de sacar, para "Deshacer". */
  const [sacadas, setSacadas] = useState<NuevaClase[] | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    setContestada(undefined);
    setSacadas(null);
    if (!clave) return;
    AsyncStorage.getItem(clave).then((v) => { if (vivo) setContestada(v); }, () => { if (vivo) setContestada(null); });
    return () => { vivo = false; };
  }, [clave]);
  // "Deshacer" queda mientras no salgas de Inicio.
  useFocusEffect(useCallback(() => () => { setSacadas(null); setError(null); }, []));

  const contestar = () => {
    if (!clave || !terminaron) return;
    setContestada(terminaron);
    AsyncStorage.setItem(clave, terminaron).catch(() => {});
  };
  const hacer = async (accion: () => Promise<void>, siFalla: string) => {
    if (ocupado) return;
    setOcupado(true);
    setError(null);
    try {
      await accion();
      onCambio();
    } catch (e) {
      setError(textoError(e, siFalla));
    } finally {
      setOcupado(false);
    }
  };
  const vaciar = () => hacer(async () => {
    setSacadas(await vaciarHorario(uid!));
    contestar();
  }, 'No se pudo vaciar tu horario.');
  const deshacer = () => hacer(async () => {
    await crearClases(sacadas!);
    setSacadas(null);
  }, 'No se pudieron devolver tus clases.');

  if (sacadas?.length) {
    return (
      <Tarjeta estilo={{ marginTop: espacio.m }}>
        <Text style={s.filaTitulo} accessibilityLiveRegion="polite">Listo, tu horario quedó vacío</Text>
        <Mensaje texto={error} />
        <Boton texto="Deshacer" icono="arrow-undo-outline" variante="secundario" compacto onPress={deshacer} cargando={ocupado} estilo={{ alignSelf: 'flex-start', marginTop: espacio.s }} />
      </Tarjeta>
    );
  }
  if (!uid || !terminaron || !hayClases || contestada === undefined || contestada === terminaron) return null;
  return (
    <Tarjeta estilo={{ marginTop: espacio.m }}>
      <Text style={s.filaTitulo} accessibilityRole="header">¿Terminaron tus clases?</Text>
      <Text style={s.filaDetalle}>{`En el calendario de la facultad terminaron el ${fechaLarga(terminaron)}. Si decís que sí, tu horario queda vacío. Tus fechas de exámenes no se borran.`}</Text>
      <Mensaje texto={error} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginTop: espacio.s }}>
        <Boton texto="Sí, terminaron" icono="checkmark" compacto onPress={vaciar} cargando={ocupado} />
        {/* Con "Todavía no" se elige la fecha: ese día se vacía solo, y no se pregunta más. */}
        <Boton texto="Todavía no" variante="secundario" compacto deshabilitado={ocupado} onPress={() => { contestar(); router.navigate('/agenda?fin=elegir'); }} />
      </View>
    </Tarjeta>
  );
}
