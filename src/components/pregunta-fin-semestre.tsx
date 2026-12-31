import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Boton, Mensaje, s, Tarjeta } from './ui';
import { clasesDelSemestreTerminado, devolverClases, vaciarHorarioTerminado } from '../datos/agenda';
import { textoError } from '../lib/errores';
import { fechaLarga, horarioDelSemestreTerminado } from '../lib/fin-semestre';
import type { HorarioDb } from '../lib/tipos-db';
import { espacio } from '../tema';
import { useCuenta } from './useCuenta';

/**
 * En Inicio, cuando el calendario de la facultad ya pasó el último día de clases y el horario sigue
 * cargado: pregunta una sola vez por semestre si terminaron. Solo con el sí se vacía el horario, y solo
 * se tocan clases que se sabe que son de ese semestre: nunca las del horario nuevo.
 */
export function PreguntaFinSemestre({ uid, terminaron, horario, hoy, onCambio }: {
  uid: string | undefined;
  /** Último día de clases que ya pasó (AAAA-MM-DD), o null si no hay nada que preguntar. */
  terminaron: string | null;
  horario: HorarioDb[];
  /** El día de hoy: "Deshacer" queda hasta que cambia. */
  hoy: string;
  /** El horario cambió: hay que volver a cargar Inicio (y con él, el widget). */
  onCambio: () => void;
}) {
  const miCuenta = useCuenta();
  const clave = uid ? `ceq.finClases.v1:${uid}` : null;
  /** El fin de clases por el que ya contestó; undefined mientras se lee. */
  const [contestada, setContestada] = useState<string | null | undefined>(undefined);
  /** Lo que se sacó, para "Deshacer". Se guarda antes de borrar: si se corta la red justo ahí, igual se puede devolver. */
  const [copia, setCopia] = useState<HorarioDb[]>([]);
  const [cargando, setCargando] = useState(false);
  // Candado contra el doble toque: el estado de React se aplica recién en el próximo dibujo.
  const ocupado = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    setContestada(undefined);
    if (!clave) return;
    AsyncStorage.getItem(clave).then((v) => { if (vivo) setContestada(v); }, () => { if (vivo) setContestada(null); });
    return () => { vivo = false; };
  }, [clave]);
  useEffect(() => { setCopia([]); }, [clave, hoy]);
  // Al cortarse la red la pregunta se esconde (Inicio ya dice "Sin conexión"): cuando vuelve, sin el error viejo.
  useEffect(() => { setError(null); }, [clave, terminaron]);

  const contestar = () => {
    if (!clave || !terminaron) return;
    setContestada(terminaron);
    AsyncStorage.setItem(clave, terminaron).catch(() => {});
  };
  const hacer = async (accion: () => Promise<void>, siFalla: string) => {
    if (ocupado.current) return;
    ocupado.current = true;
    setCargando(true);
    setError(null);
    try {
      await accion();
    } catch (e) {
      setError(textoError(e, siFalla));
    } finally {
      ocupado.current = false;
      setCargando(false);
      // También si falló: con la red cortada a mitad no se sabe si llegó a guardarse.
      onCambio();
    }
  };
  const vaciar = () => hacer(async () => {
    const clases = await clasesDelSemestreTerminado(uid!, terminaron!);
    if (clases.length) setCopia(clases);
    await vaciarHorarioTerminado(miCuenta, uid!, terminaron!);
    contestar();
  }, 'No se pudo vaciar tu horario.');
  const deshacer = () => hacer(async () => {
    await devolverClases(miCuenta, copia);
    contestar();
    setCopia([]);
  }, 'No se pudieron devolver tus clases.');

  if (copia.length > 0 && horario.length === 0) {
    return (
      <Tarjeta estilo={{ marginTop: espacio.m }}>
        <Text style={s.filaTitulo} accessibilityLiveRegion="polite">Listo, tu horario quedó vacío</Text>
        <Mensaje texto={error} />
        <Boton texto="Deshacer" icono="arrow-undo-outline" variante="secundario" compacto onPress={deshacer} cargando={cargando} estilo={{ alignSelf: 'flex-start', marginTop: espacio.s }} />
      </Tarjeta>
    );
  }
  if (!uid || !terminaron || contestada === undefined || contestada === terminaron || !horarioDelSemestreTerminado(horario, terminaron)) return null;
  return (
    <Tarjeta estilo={{ marginTop: espacio.m }}>
      <Text style={s.filaTitulo} accessibilityRole="header">¿Terminaron tus clases?</Text>
      <Text style={s.filaDetalle}>{`En el calendario de la facultad terminaron el ${fechaLarga(terminaron)}. Si decís que sí, tu horario queda vacío. Tus fechas de exámenes no se borran.`}</Text>
      <Mensaje texto={error} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginTop: espacio.s }}>
        <Boton texto="Sí, terminaron" icono="checkmark" compacto onPress={vaciar} cargando={cargando} />
        {/* Con "Todavía no" se elige la fecha: ese día se vacía solo, y no se pregunta más. */}
        <Boton texto="Todavía no" variante="secundario" compacto deshabilitado={cargando} onPress={() => { contestar(); router.navigate('/agenda?fin=elegir'); }} />
      </View>
    </Tarjeta>
  );
}
