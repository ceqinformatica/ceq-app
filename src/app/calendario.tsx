import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as WebBrowser from 'expo-web-browser';
import type { ComponentRef } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { FilaCalendario } from '../components/calendario';
import { AvisoNotificacionesBloqueadas, useNotificacionesBloqueadas } from '../components/aviso-permiso';
import { pedirPermisoAlActivar } from '../lib/notificaciones';
import { AvisoSinConexion, BarraSuperior, Boton, Cargando, Chip, EstadoVacio, Hoja, Mensaje, Pantalla, s, Seccion, Tarjeta } from '../components/ui';
import { useSesion } from '../context/SesionProvider';
import { cargarRecordatoriosPropios, crearEvento, existeRecordatorio } from '../datos/agenda';
import { textoError } from '../lib/errores';
import { AVISO_RECORDATORIO, claveRecordatorio, fechaRecordatorio, opcionesRecordatorio, textoGuardado, type OpcionRecordatorio } from '../lib/recordatorio-calendario';
import { WEB_ESTUDIANTES } from '../lib/version-web';
import { useTema } from '../context/TemaProvider';
import { cargarCalendario } from '../datos/calendario';
import { FUENTE_CALENDARIO } from '../datos/calendario-fcq';
import { usarDatos } from '../datos/usarDatos';
import { CATEGORIAS_CALENDARIO, esFechaTentativa, filtrar, hoyPy, momento, NOMBRE_CATEGORIA, porMes, rango, type CategoriaCalendario, type EventoCalendario } from '../lib/calendario';
import { espacio } from '../tema';
import { useCuenta } from '../components/useCuenta';
import { volverA } from '../components/Transformacion';
import { Cambia } from '../components/cambio';

const volver = () => volverA('/ceq');

/** Calendario académico oficial de la FCQ: inscripciones, finales, aranceles, feriados. */
export default function Calendario() {
  const miCuenta = useCuenta();
  useTema();
  const { datos, cargando, error, refrescando, recargar, sinConexion } = usarDatos(cargarCalendario, [], { cache: 'calendario' });
  const [categoria, setCategoria] = useState<CategoriaCalendario | null>(null);
  const [verPasadas, setVerPasadas] = useState(false);
  // Al pedir lo que ya pasó, la lista suma meses arriba: se baja al mes de hoy para no perder el lugar (B7).
  const refScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const irAHoy = useRef(false);
  // Dónde empieza el mes de hoy en la lista, para el botón "Volver a hoy".
  const mesDeHoy = useRef<ComponentRef<typeof View>>(null);
  const volverAHoy = () => {
    const interno = refScroll.current?.getInnerViewRef();
    if (interno) mesDeHoy.current?.measureLayout(interno as never, (_x, y) => refScroll.current?.scrollTo({ y: Math.max(0, y - espacio.m), animated: true }), () => {});
  };
  const hoy = hoyPy();

  const categorias = useMemo(() => CATEGORIAS_CALENDARIO.filter((c) => datos?.some((e) => e.categoria === c)), [datos]);
  const enCurso = useMemo(() => (datos ?? []).filter((e) => momento(e, hoy) === 'ahora' && (categoria == null || e.categoria === categoria)), [datos, hoy, categoria]);
  const meses = useMemo(
    () => porMes(filtrar(datos ?? [], hoy, categoria, verPasadas).filter((e) => verPasadas || momento(e, hoy) !== 'ahora')),
    [datos, hoy, categoria, verPasadas],
  );
  /** El mes al que se baja al ver lo pasado: el de hoy o, si no tiene fechas, el primero que viene. */
  const mesDestino = meses.find((m) => m.clave >= hoy.slice(0, 7))?.clave ?? null;
  const { sesion, perfil } = useSesion();
  const recordatoriosActivos = perfil?.notif_recordatorios ?? true;
  // El permiso del celular manda: sin él no llega ningún aviso (auditoría de Codex, A3).
  const celularBloquea = useNotificacionesBloqueadas();
  // "Recordame": la fecha elegida, los recordatorios que ya tenés y el resultado.
  const [elegido, setElegido] = useState<EventoCalendario | null>(null);
  const [guardados, setGuardados] = useState<Set<string> | null>(null);
  const [sinGuardados, setSinGuardados] = useState(false);
  const [guardando, setGuardando] = useState<string | null>(null);
  const ocupado = useRef(false);
  const [resultado, setResultado] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null);
  const abrir = useCallback((e: EventoCalendario) => { setResultado(null); setElegido(e); }, []);
  useEffect(() => {
    if (!elegido || guardados) return;
    cargarRecordatoriosPropios()
      .then((g) => { setSinGuardados(false); setGuardados(g); })
      // Sin la lista igual se puede guardar: antes de crear se revisa que no exista.
      .catch(() => { setSinGuardados(true); setGuardados(new Set()); });
  }, [elegido, guardados]);
  const yaGuardado = (o: OpcionRecordatorio) => guardados?.has(claveRecordatorio(o.titulo, fechaRecordatorio(o.dia).toISOString())) ?? false;
  const recordar = async (o: OpcionRecordatorio) => {
    // Candado contra el doble toque: el estado tarda un render en llegar al botón.
    if (!sesion || ocupado.current) return;
    ocupado.current = true;
    setGuardando(o.clave);
    setResultado(null);
    try {
      const fecha = fechaRecordatorio(o.dia).toISOString();
      if (!(await existeRecordatorio(o.titulo, fecha))) {
        await crearEvento(miCuenta, sesion.user.id, { titulo: o.titulo, tipo: 'recordatorio', fecha, materia_id: null, aviso_minutos: AVISO_RECORDATORIO });
        // Recién al activar un recordatorio se pide el permiso de notificaciones (B5).
        const permiso = recordatoriosActivos ? await pedirPermisoAlActivar().catch(() => 'error' as const) : null;
        setResultado({ tipo: 'exito', texto: textoGuardado(fecha, recordatoriosActivos, undefined, WEB_ESTUDIANTES ? 'web' : celularBloquea || permiso === 'sin_permiso') });
      } else {
        setResultado({ tipo: 'exito', texto: 'Ya estaba en tu Agenda.' });
      }
      setGuardados((g) => new Set([...(g ?? []), claveRecordatorio(o.titulo, fecha)]));
    } catch (e) {
      setResultado({ tipo: 'error', texto: textoError(e, 'No se pudo guardar el recordatorio.') });
    } finally {
      ocupado.current = false;
      setGuardando(null);
    }
  };
  const opciones = elegido ? opcionesRecordatorio(elegido, hoy) : [];
  const hayPasadas = (datos ?? []).some((e) => momento(e, hoy) === 'pasado' && (categoria == null || e.categoria === categoria));

  return (
    <Pantalla refrescando={refrescando} onRefrescar={recargar} refScroll={refScroll}>
      <BarraSuperior titulo="Calendario académico" onVolver={volver} />
      <AvisoSinConexion texto={sinConexion && datos ? error : null} />
      {categorias.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espacio.s, paddingBottom: espacio.m }}>
          <Chip texto="Todo" elegido={categoria == null} onPress={() => setCategoria(null)} />
          {categorias.map((c) => <Chip key={c} texto={NOMBRE_CATEGORIA[c]} elegido={categoria === c} onPress={() => setCategoria(categoria === c ? null : c)} />)}
        </ScrollView>
      )}

      <Cambia clave={categoria}>
      {cargando && !datos ? (
        <Cargando />
      ) : !datos?.length ? (
        <EstadoVacio
          icono="calendar-outline"
          titulo={error ? 'No pudimos cargar el calendario' : 'El calendario todavía no está cargado'}
          texto={error ?? 'Cuando el CEQ lo cargue vas a ver acá las fechas de inscripción, finales y feriados.'}
          accion={error ? { texto: 'Reintentar', onPress: recargar } : undefined}
        />
      ) : (
        <>
          {!verPasadas && enCurso.length > 0 && (
            <>
              <Seccion>Ahora</Seccion>
              <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
                {enCurso.map((e, i) => <FilaCalendario key={e.id} e={e} hoy={hoy} ultima={i === enCurso.length - 1} onPress={opcionesRecordatorio(e, hoy).length ? () => abrir(e) : undefined} />)}
              </Tarjeta>
            </>
          )}
          {!verPasadas && hayPasadas && (
            <Boton texto="Ver también lo que ya pasó" variante="suave" icono="time-outline" onPress={() => { irAHoy.current = true; setVerPasadas(true); setTimeout(() => { irAHoy.current = false; }, 1500); }} />
          )}
          {verPasadas && mesDestino != null && (
            <Boton texto="Volver a hoy" variante="suave" icono="today-outline" onPress={volverAHoy} />
          )}
          {meses.length === 0 && enCurso.length === 0 ? (
            <EstadoVacio icono="calendar-clear-outline" titulo="No hay fechas por delante" texto="El CEQ carga el calendario nuevo apenas la facultad lo publica." />
          ) : (
            meses.map((m) => (
              <View
                key={`${categoria ?? 'todo'}|${m.clave}`}
                ref={m.clave === mesDestino ? mesDeHoy : undefined}
                onLayout={m.clave === mesDestino ? () => {
                  if (!irAHoy.current) return;
                  irAHoy.current = false;
                  volverAHoy();
                } : undefined}
              >
                <Seccion>{m.titulo}</Seccion>
                <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
                  {m.eventos.map((e, i) => <FilaCalendario key={e.id} e={e} hoy={hoy} ultima={i === m.eventos.length - 1} onPress={opcionesRecordatorio(e, hoy).length ? () => abrir(e) : undefined} />)}
                </Tarjeta>
              </View>
            ))
          )}
          {verPasadas && <Boton texto="Ocultar lo que ya pasó" variante="fantasma" icono="eye-off-outline" onPress={() => setVerPasadas(false)} />}
        </>
      )}
      </Cambia>

      <Mensaje
        tipo="info"
        texto="Fechas del calendario oficial de la FCQ. Pueden cambiar por resolución: ante la duda, confirmá en la Dirección Académica."
      />
      <Boton texto="Ver el calendario en qui.una.py" variante="suave" icono="open-outline" onPress={() => WebBrowser.openBrowserAsync(FUENTE_CALENDARIO).catch(() => {})} />
      <View style={{ height: espacio.xl }} />

      <Hoja visible={elegido != null} titulo={elegido?.titulo ?? ''} onCerrar={() => setElegido(null)}>
        {elegido && (
          <>
            <Text style={[s.filaDetalle, { marginBottom: espacio.xs }]}>{rango(elegido.desde, elegido.hasta)}</Text>
            {elegido.detalle ? <Text style={[s.filaDetalle, { marginBottom: espacio.xs }]}>{elegido.detalle}</Text> : null}
            {esFechaTentativa(elegido) && (
              <Mensaje tipo="info" texto={`Fecha tentativa: la facultad todavía no la confirmó. Si guardás el recordatorio, queda para el ${rango(elegido.desde, elegido.desde)} de ${elegido.desde.slice(0, 4)}; si cambia, borralo y guardá el nuevo.`} />
            )}
            <Text style={[s.cuerpo, { marginTop: espacio.s, marginBottom: espacio.m }]}>
              {celularBloquea ? 'Guardalo en tu Agenda.' : recordatoriosActivos ? 'Guardalo en tu Agenda y te avisamos antes de la fecha.' : 'Guardalo en tu Agenda. Tenés los recordatorios apagados en Perfil, así que no te va a llegar aviso.'}
            </Text>
            {celularBloquea && <AvisoNotificacionesBloqueadas />}
            {sinGuardados ? <Mensaje tipo="info" texto="No pudimos revisar tus recordatorios guardados. Igual podés guardar: si ya lo tenías, no se repite." /> : null}
            {opciones.map((o) => (yaGuardado(o) ? (
              <Boton key={o.clave} texto={`${o.texto}: ya está en tu Agenda`} variante="secundario" icono="checkmark" deshabilitado onPress={() => {}} estilo={{ marginBottom: espacio.s }} />
            ) : (
              <Boton
                key={o.clave}
                texto={o.texto}
                variante="secundario"
                icono="notifications-outline"
                cargando={guardando === o.clave}
                deshabilitado={!guardados || guardando != null}
                onPress={() => recordar(o)}
                estilo={{ marginBottom: espacio.s }}
              />
            )))}
            <Mensaje tipo={resultado?.tipo} texto={resultado?.texto ?? null} />
          </>
        )}
      </Hoja>
    </Pantalla>
  );
}
