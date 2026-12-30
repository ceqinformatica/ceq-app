import { textoApp } from '../../lib/ajustes-app';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ZONA_HORIZONTAL } from '../../lib/deslizar-pestanas';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type Ref } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { HorarioOficial } from '../../components/clases-oficiales';
import { AvisoNotificacionesBloqueadas, useNotificacionesBloqueadas } from '../../components/aviso-permiso';
import { pedirPermisoAlActivar, type EstadoRegistro } from '../../lib/notificaciones';
import { CompartirHorario } from '../../components/ImagenHorario';
import { CampoFechaHora, hoy } from '../../components/fecha';
import { textoFecha, textoHora } from '../../components/fecha/formato';
import { useHuecoBarraPestanas } from '../../components/BarraPestanas';
import { useDisposicion } from '../../components/disposicion';
import { CabeceraMarca, Boton, BotonIcono, Campo, Cargando, Chip, EstadoVacio, Fila, Hoja, Insignia, Mensaje, Pantalla, s, Seccion, Segmentado, Tarjeta } from '../../components/ui';
import { vibrar } from '../../components/movimiento';
import { useSesion } from '../../context/SesionProvider';
import {
  actualizarClase, actualizarEvento, borrarClase, borrarEvento, cargarAgenda, crearClases, crearEvento, cuentaRegresiva, DIAS, DIAS_CORTOS, diaSemanaHoy, diasHasta, hora, HORA_SIN_ESPECIFICAR, horaDe, marcarEntregada, sinHora,
  partesFecha, type Agenda as DatosAgenda, type MateriaAgenda,
} from '../../datos/agenda';
import { guardarEstadosEnBloque } from '../../datos/academico';
import { usarDatos } from '../../datos/usarDatos';
import { useHoy } from '../../datos/useHoy';
import { fechasVigentes } from '../../lib/dia-actual';
import { renglonesDelTitulo } from '../../lib/elegir-finales';
import { entregadasVisibles, estaEntregada, sePuedeDeshacer, sePuedeEntregar, sigueComoEntrega, textoEntregado } from '../../lib/entregas';
import { abreviar, AVISO_FECHA_POR_DEFECTO, bloquesDelDia, choquesCon, horaParaBase, minutos, OPCIONES_AVISO, OPCIONES_AVISO_FECHA, rangoSemana, textoAviso, textoAvisoDeFecha, textoAvisoFecha, textoMinutos } from '../../lib/horario';
import type { EstadoMateriaDb, EventoDb, HorarioDb, TipoEvento } from '../../lib/tipos-db';
import { colores, crearEstilos, espacio, fondos, fuentes, radio, sombras } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { textoError } from '../../lib/errores';
import { conLimite } from '../../lib/reintento';
import { cargarCalendario } from '../../datos/calendario';
import { diaLibre, hoyPy, isoDeFecha, textoDiaLibre, textoSemanaLibre } from '../../lib/calendario';
import { detalleFinSemestre, isoDesdeTexto, semestreTerminado, textoDesdeIso } from '../../lib/fin-semestre';
import { infoTipoClase, nombreConTipo, TIPOS_CLASE, type TipoClase } from '../../lib/tipo-clase';

/** Tonos para distinguir materias en el horario: celestes y grises del CEQ (sin verdes ni naranjas). */
// Con texto blanco chico encima: todos llegan a 4,5:1 (UX-4: #2A8FCC → #1E7CB6 y #4F7FA0 → #457393).
const TONOS = ['#0F5F94', '#1E7CB6', '#3F5168', '#1677B0', '#457393', '#55687A', '#2C6E8F'];
const tonoDe = (clave: string) => TONOS[[...clave].reduce((a, ch) => a + ch.charCodeAt(0), 0) % TONOS.length];

const TIPOS: { valor: TipoEvento; texto: string; icono: 'school' | 'document-text' | 'notifications' }[] = [
  { valor: 'examen', texto: 'Examen', icono: 'school' },
  { valor: 'entrega', texto: 'Entrega', icono: 'document-text' },
  { valor: 'recordatorio', texto: 'Recordatorio', icono: 'notifications' },
];

export default function Agenda() {
  useTema();
  const { perfil, sesion } = useSesion();
  // Si cambia el día con la Agenda abierta, se recarga y pasa a mostrar el de hoy.
  const hoyIso = useHoy();
  const { datos, setDatos, cargando, error, refrescando, recargar, sinConexion } = usarDatos(() => cargarAgenda(perfil?.plan_id, perfil?.fin_clases), [perfil?.plan_id, perfil?.fin_clases, hoyIso], { cache: `agenda:${perfil?.plan_id}` });
  // Feriados y asuetos del calendario académico. Es un extra: si no carga, la agenda se ve igual que siempre.
  const { datos: calendario } = usarDatos(cargarCalendario, [], { cache: 'calendario' });
  const [vista, setVista] = useState<'horario' | 'fechas'>('horario');
  const huecoBarra = useHuecoBarraPestanas();
  const [dia, setDia] = useState(diaSemanaHoy());
  // El domingo solo se muestra si hay alguna clase ese día; si no, la vista diaria arranca el lunes.
  const hayDomingo = !!datos?.horario.some((h) => h.dia_semana === 7);
  useEffect(() => {
    if (dia === 7 && datos && !hayDomingo) setDia(1);
  }, [dia, datos, hayDomingo]);
  const [modoHorario, setModoHorario] = useState<'semana' | 'dia'>('dia');
  const [nuevaClase, setNuevaClase] = useState(false);
  const [editando, setEditando] = useState<HorarioDb | null>(null);
  const [nuevoEvento, setNuevoEvento] = useState(false);
  const [editandoEvento, setEditandoEvento] = useState<EventoDb | null>(null);
  const [compartiendo, setCompartiendo] = useState(false);
  const [editandoFin, setEditandoFin] = useState(false);
  const { nueva, fin } = useLocalSearchParams<{ nueva?: string; fin?: string }>();

  // Cambió el día: se muestra el de hoy, salvo que esté cargando una clase (el formulario se reiniciaría).
  const diaVisto = useRef(hoyIso);
  useEffect(() => {
    if (diaVisto.current === hoyIso || nuevaClase || editando) return;
    diaVisto.current = hoyIso;
    setDia(diaSemanaHoy());
  }, [hoyIso, nuevaClase, editando]);

  // Desde Inicio: "Agregar fecha" abre directo el formulario.
  useEffect(() => {
    if (nueva === 'fecha') {
      setVista('fechas');
      setNuevoEvento(true);
      router.setParams({ nueva: undefined });
    }
  }, [nueva]);
  // Desde Inicio, "Todavía no" terminaron las clases: abre "Fin del semestre" para elegir la fecha.
  useEffect(() => {
    if (fin === 'elegir') {
      setVista('horario');
      setEditandoFin(true);
      router.setParams({ fin: undefined });
    }
  }, [fin]);
  const [claseElegida, setClaseElegida] = useState<HorarioDb | null>(null);
  const [eventoElegido, setEventoElegido] = useState<EventoDb | null>(null);
  // Desde Inicio: tocar una clase de "Hoy" o una de "Próximas fechas" abre su detalle acá.
  const { evento: eventoPedido, clase: clasePedida } = useLocalSearchParams<{ evento?: string; clase?: string }>();
  // Si lo pedido no está en lo guardado (por ejemplo, una fecha recién
  // agregada), se recarga una vez antes de soltar el pedido (UX-1).
  const pedidoRecargado = useRef<string | null>(null);
  useEffect(() => {
    if (!datos || (!eventoPedido && !clasePedida)) return;
    const e = eventoPedido ? [...datos.eventos, ...(datos.entregadas ?? [])].find((x) => x.id === eventoPedido) : undefined;
    const h = clasePedida ? datos.horario.find((x) => x.id === clasePedida) : undefined;
    if (eventoPedido) {
      setVista('fechas');
      if (e) setEventoElegido(e);
    }
    if (clasePedida) {
      setVista('horario');
      if (h) setClaseElegida(h);
    }
    const falta = (!!eventoPedido && !e) || (!!clasePedida && !h);
    const clave = `${eventoPedido ?? ''}|${clasePedida ?? ''}`;
    if (falta && pedidoRecargado.current !== clave) {
      pedidoRecargado.current = clave;
      recargar();
      return;
    }
    if (falta && refrescando) return;
    router.setParams({ evento: undefined, clase: undefined });
  }, [datos, eventoPedido, clasePedida, refrescando, recargar]);
  const [hayOficial, setHayOficial] = useState<boolean | null>(null);

  // Por id: lo que viene del caché son copias, no los mismos objetos.
  const deOtroPlan = useMemo(() => {
    const delPlan = new Set((datos?.horarioDelPlan ?? datos?.horario ?? []).map((h) => h.id));
    return new Set((datos?.horario ?? []).filter((h) => !delPlan.has(h.id)).map((h) => h.id));
  }, [datos]);
  const esDeOtroPlan = (h: HorarioDb) => deOtroPlan.has(h.id);
  // La semana que se ve. Domingo sin clases: la vista pasa a la semana que empieza mañana.
  const desfaseDe = (n: number) => n - (diaSemanaHoy() === 7 && !hayDomingo ? 0 : diaSemanaHoy());
  const fechaDe = (n: number) => {
    const f = hoy();
    f.setDate(f.getDate() + desfaseDe(n));
    return f;
  };
  const libreEl = (n: number) => diaLibre(calendario ?? [], isoDeFecha(fechaDe(n)));
  const clasesDelDia = useMemo(() => datos?.horario.filter((h) => h.dia_semana === dia) ?? [], [datos, dia]);
  const libre = libreEl(dia);
  const marcarCursando = (ids: string[]) => {
    setDatos((d) => (d ? { ...d, estados: new Map([...d.estados, ...ids.map((id) => [id, 'cursando'] as const)]) } : d));
    recargar(); // por si alguna ya tenía otro estado y no se pisó
  };
  // Si al guardar un aviso el permiso queda negado o no se pudo registrar el celular, se dice (no se promete el aviso).
  const [avisoPermiso, setAvisoPermiso] = useState<string | null>(null);
  const alPedirPermiso = (r: EstadoRegistro) => setAvisoPermiso(
    r === 'sin_permiso' ? 'Quedó guardado, pero sin el permiso de notificaciones el aviso no te va a llegar. Podés activarlo en Perfil.'
      : r === 'sin_servicios' ? 'Quedó guardado. Este celular no tiene los servicios de Google, así que no puede recibir el aviso.'
      : r === 'error' ? 'Quedó guardado, pero no pudimos registrar este celular para el aviso. Probá desde Perfil más tarde.'
      : null,
  );
  const nombreClase = (h: HorarioDb) => h.titulo || (h.materia_id && datos?.nombres.get(h.materia_id)) || 'Clase';

  // "Ya lo entregué" y Deshacer: pasa de una lista a la otra recién cuando la base lo guardó.
  const [marcando, setMarcando] = useState<string | null>(null);
  const [errorEntrega, setErrorEntrega] = useState<{ id: string; texto: string } | null>(null);
  const ocupadoEntrega = useRef(false);
  const entregar = async (e: EventoDb, hecha: boolean) => {
    if (ocupadoEntrega.current) return;
    ocupadoEntrega.current = true;
    setMarcando(e.id);
    setErrorEntrega(null);
    try {
      await conLimite(marcarEntregada(e.id, hecha), 20000);
      if (hecha) vibrar('exito');
      const cambiada: EventoDb = { ...e, entregado_el: hecha ? new Date().toISOString() : null };
      setDatos((d) => (d ? {
        ...d,
        eventos: hecha ? d.eventos.filter((x) => x.id !== e.id) : [...d.eventos.filter((x) => x.id !== e.id), cambiada].sort((a, b) => a.fecha.localeCompare(b.fecha)),
        entregadas: hecha ? [cambiada, ...(d.entregadas ?? []).filter((x) => x.id !== e.id)] : (d.entregadas ?? []).filter((x) => x.id !== e.id),
      } : d));
      recargar(); // deja al día también el widget
    } finally {
      ocupadoEntrega.current = false;
      setMarcando(null);
    }
  };
  const entregarDesdeLista = (e: EventoDb, hecha: boolean) => {
    entregar(e, hecha).catch((err) => setErrorEntrega({ id: e.id, texto: textoError(err, 'No se pudo guardar.') }));
  };

  // En Semana, al bajar hasta las clases de la noche, los días quedan fijos arriba de la grilla.
  const conGrilla = vista === 'horario' && modoHorario === 'semana' && (datos?.horario.length ?? 0) > 0;
  const refGrillaSemana = useRef<ComponentRef<typeof View>>(null);
  const refCabeceraSemana = useRef<ComponentRef<typeof View>>(null);
  const refTope = useRef<ComponentRef<typeof View>>(null);
  const [diasFijos, setDiasFijos] = useState(false);
  // Al salir de la grilla (Por día, Fechas) se sueltan los días fijos; se recalculan al volver a desplazar.
  const [conGrillaAntes, setConGrillaAntes] = useState(conGrilla);
  if (conGrilla !== conGrillaAntes) {
    setConGrillaAntes(conGrilla);
    setDiasFijos(false);
  }
  const revisarDiasFijos = () => {
    const [tope, cabecera, grilla] = [refTope.current, refCabeceraSemana.current, refGrillaSemana.current];
    if (!tope || !cabecera || !grilla) return setDiasFijos(false);
    tope.measureInWindow((_x, yTope) => {
      cabecera.measureInWindow((_a, yCab, _b, altoCab) => {
        grilla.measureInWindow((_c, yGrilla, _d, altoGrilla) => {
          // Fijos solo mientras la fila de arriba ya no se ve y todavía queda grilla debajo.
          setDiasFijos(yCab + altoCab <= yTope && yGrilla + altoGrilla > yTope + altoCab * 2);
        });
      });
    });
  };

  const semanaLibre = conGrilla ? textoSemanaLibre(calendario ?? [], diasDeGrilla(datos!.horario).map((n) => isoDeFecha(fechaDe(n)))) : null;

  return (
    <View style={{ flex: 1, backgroundColor: fondos.fondo }}>
      <Pantalla
        onDesplazar={conGrilla ? revisarDiasFijos : undefined}
        superpuesto={conGrilla ? (
          <View ref={refTope} collapsable={false} pointerEvents="box-none">
            {diasFijos && conGrilla ? (
              <View style={est.diasFijos}>
                <DiasSemana dias={diasDeGrilla(datos!.horario)} onDia={(n) => { setDia(n); setModoHorario('dia'); setDiasFijos(false); }} fija />
              </View>
            ) : null}
          </View>
        ) : undefined}
        cabecera={<CabeceraMarca titulo={textoApp('agenda.titulo')} sub={vista === 'horario' ? 'Tu semana de clases' : 'Tus exámenes, entregas y recordatorios'} compacta derecha={<BotonIcono icono="calendar-outline" etiqueta="Calendario de la facultad" plano onPress={() => router.push('/calendario')} />} sinConexion={sinConexion && datos ? error : null} />}
        refrescando={refrescando}
        onRefrescar={recargar}
      >
        {avisoPermiso ? (
          <View style={{ marginTop: espacio.m }} accessibilityLiveRegion="polite">
            <Mensaje tipo="info" texto={avisoPermiso} />
            <Boton texto="Cerrar" variante="fantasma" compacto onPress={() => setAvisoPermiso(null)} />
          </View>
        ) : null}
        <View>
          <Segmentado opciones={[{ valor: 'horario', texto: 'Horario' }, { valor: 'fechas', texto: 'Fechas' }]} valor={vista} onCambio={setVista} />
        </View>

        {cargando && !datos ? (
          <Cargando />
        ) : error && !datos ? (
          <>
            <EstadoVacio icono="cloud-offline-outline" titulo="No pudimos cargar tu agenda" texto={error} accion={{ texto: 'Reintentar', onPress: recargar, cargando: refrescando }} />
            {/* Sin agenda igual se puede abrir el PDF del horario de la facultad (NC-5). */}
            {vista === 'horario' && <HorarioOficial carreraId={perfil?.carrera_id} planId={perfil?.plan_id} datos={null} recordatoriosApagados={perfil?.notif_recordatorios === false} onPermiso={alPedirPermiso} onCargadas={recargar} />}
          </>
        ) : vista === 'horario' ? (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, paddingBottom: espacio.m }}>
              <Chip texto="Semana" icono="grid-outline" elegido={modoHorario === 'semana'} onPress={() => setModoHorario('semana')} />
              <Chip texto="Por día" icono="list-outline" elegido={modoHorario === 'dia'} onPress={() => setModoHorario('dia')} />
              {datos && datos.horario.length > 0 ? (
                <View style={{ marginLeft: 'auto' }}>
                  <Chip texto="Compartir" icono="share-social-outline" onPress={() => setCompartiendo(true)} />
                </View>
              ) : null}
            </View>
            {/* Clases de una carrera o plan que no está en tu lista (la dejaste): se ven con su carrera, pero no cuentan en Inicio, el widget ni los choques (A3). */}
            {datos?.horarioDelPlan && datos.horario.length > datos.horarioDelPlan.length ? (
              <Mensaje tipo="info" forma="linea" texto={`${datos.horario.length - datos.horarioDelPlan.length === 1 ? 'Una clase es' : `${datos.horario.length - datos.horarioDelPlan.length} clases son`} de una carrera o plan que no está en tu lista: no cuentan en Inicio, el widget ni los choques, y no te avisamos antes de cada una. ${datos.horario.length - datos.horarioDelPlan.length === 1 ? 'Tocala' : 'Tocá cada una'} para quitarla o hacer que cuente como tuya.`} />
            ) : null}
            {/* Sin clases: el atajo del horario oficial va primero (cargar todas de una), antes que + Clase. */}
            {datos && datos.horario.length === 0 ? (
              <View style={{ marginTop: -espacio.m, marginBottom: espacio.m }}>
                <HorarioOficial carreraId={perfil?.carrera_id} planId={perfil?.plan_id} datos={datos} recordatoriosApagados={perfil?.notif_recordatorios === false} onPermiso={alPedirPermiso} onCargadas={recargar} onPublicado={setHayOficial} />
              </View>
            ) : null}
            {modoHorario === 'semana' ? (
              datos && datos.horario.length > 0 ? (
                <>
                {semanaLibre ? <Mensaje tipo="info" forma="linea" texto={semanaLibre} /> : null}
                <GrillaSemana clases={datos.horario} libres={diasDeGrilla(datos.horario).filter((n) => libreEl(n))} nombre={nombreClase} onElegir={setClaseElegida} onDia={(n) => { setDia(n); setModoHorario('dia'); }} refGrilla={refGrillaSemana} refCabecera={refCabeceraSemana} />
                </>
              ) : (
                <Tarjeta>
                  <EstadoVacio
                    icono="calendar-outline"
                    titulo="Tu semana está vacía"
                    texto={hayOficial
                      ? 'Cargá tus clases de una desde el horario oficial, arriba. También podés tocar + Clase, abajo a la derecha, para cargar una con día, hora y aula.'
                      : 'Tocá + Clase, abajo a la derecha, para cargar tus clases con día, hora y aula. Arriba tenés el PDF del horario para copiarlas.'}
                  />
                </Tarjeta>
              )
            ) : (
            <>
            <View style={{ flexDirection: 'row', gap: 6, paddingBottom: espacio.m }}>
              {DIAS_CORTOS.slice(0, hayDomingo ? 7 : 6).map((d, i) => {
                const n = i + 1;
                const activo = n === dia;
                const fechaDia = fechaDe(n);
                const desfase = desfaseDe(n);
                const libreDia = libreEl(n);
                const cantidad = datos?.horario.filter((h) => h.dia_semana === n).length ?? 0;
                return (
                  <Pressable key={d} onPress={() => setDia(n)} accessibilityRole="tab" accessibilityState={{ selected: activo }} accessibilityLabel={`${DIAS[i]}, ${libreDia ? textoDiaLibre(libreDia) : `${cantidad} ${cantidad === 1 ? 'clase' : 'clases'}`}`} style={[est.dia, activo && est.diaActivo]}>
                    <Text style={[est.diaTexto, activo && { color: colores.blanco }]}>{d}</Text>
                    <Text style={{fontFamily:fuentes.bold,fontSize:19,color:activo?colores.blanco:colores.texto,marginTop:4}}>
                      {fechaDia.getDate()}
                    </Text>
                    {desfase === 0 && <Text style={[est.hoy, activo && { color: colores.blanco }]}>HOY</Text>}
                  </Pressable>
                );
              })}
            </View>

            <Text style={[s.seccion, { marginTop: 0 }]}>{DIAS[dia - 1]}</Text>
            {libre ? <View style={{ marginBottom: espacio.m }}><Mensaje tipo="info" texto={`${textoDiaLibre(libre)}. No hay clases este día.`} /></View> : null}
            {clasesDelDia.length === 0 ? (
              <Tarjeta>
                <EstadoVacio icono="cafe-outline" titulo="Día libre" texto="No tenés clases cargadas este día." />
              </Tarjeta>
            ) : (
              clasesDelDia.map((h) => {
                const tono = tonoDe(h.materia_id ?? h.titulo ?? '');
                const tipo = infoTipoClase(h.tipo_clase);
                return (
                  <Pressable key={h.id} onPress={() => setClaseElegida(h)} accessibilityRole="button" accessibilityLabel={`${libre ? 'Este día no hay: ' : ''}${nombreConTipo(nombreClase(h), h.tipo_clase)}, de ${hora(h.hora_inicio)} a ${hora(h.hora_fin)}${h.aula ? `, ${h.aula}` : ''}`} style={({ pressed }) => [est.clase, libre && { opacity: OPACIDAD_LIBRE }, pressed && { opacity: 0.85 }]}>
                    <View style={est.claseHora}>
                      <Text style={est.horaInicio}>{hora(h.hora_inicio)}</Text>
                      <Text style={est.horaFin}>{hora(h.hora_fin)}</Text>
                    </View>
                    <View style={[est.claseCuerpo, { borderLeftColor: tono }]}>
                      <Text style={est.claseNombre} numberOfLines={2}>{nombreClase(h)}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: espacio.m, rowGap: 4, marginTop: 4 }}>
                        {tipo ? <Insignia texto={tipo.texto} icono={tipo.icono} /> : null}
                        {h.aula ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 }}>
                            <Ionicons name="location-outline" size={13} color={colores.textoSuave} />
                            <Text style={s.filaDetalle} numberOfLines={1}>{h.aula}</Text>
                          </View>
                        ) : null}
                        {h.aviso_minutos != null ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <Ionicons name="notifications-outline" size={13} color={colores.textoSuave} />
                            <Text style={s.filaDetalle}>{textoAviso(h.aviso_minutos)}</Text>
                          </View>
                        ) : null}
                      </View>
                    </View>
                  </Pressable>
                );
              })
            )}
            </>
            )}
            {datos && datos.horario.length > 0 ? <HorarioOficial carreraId={perfil?.carrera_id} planId={perfil?.plan_id} datos={datos} recordatoriosApagados={perfil?.notif_recordatorios === false} onPermiso={alPedirPermiso} onCargadas={recargar} /> : null}
            <Tarjeta estilo={{ marginTop: espacio.m }}>
              <Fila
                icono="flag-outline"
                titulo="Fin del semestre"
                detalle={detalleFinSemestre(perfil?.fin_clases, hoyPy())}
                onPress={() => setEditandoFin(true)}
                ultima
              />
            </Tarjeta>
          </>
        ) : (
          <>
            <ListaEventos datos={datos!} onElegir={setEventoElegido} onEntregar={entregarDesdeLista} marcando={marcando} error={errorEntrega} />
            <Tarjeta estilo={{ marginTop: espacio.m, paddingVertical: espacio.xs }}>
              <Fila
                icono="school-outline"
                titulo="Fechas de finales"
                detalle="El horario de finales de tu carrera que publica el CEQ. Agregalos a tu agenda con un toque."
                onPress={() => router.push('/finales-fechas')}
              />
              <Fila
                icono="calendar-outline"
                titulo="Calendario académico de la FCQ"
                detalle="Inscripciones, finales, vencimientos de aranceles y feriados."
                onPress={() => router.push('/calendario')}
                ultima
              />
            </Tarjeta>
          </>
        )}
        <View style={{ height: 64 }} />
      </Pantalla>

      <Pressable
        onPress={() => (vista === 'horario' ? setNuevaClase(true) : setNuevoEvento(true))}
        accessibilityRole="button"
        accessibilityLabel={vista === 'horario' ? 'Agregar clase' : 'Agregar fecha'}
        // Por encima de la cápsula de pestañas.
        style={({ pressed }) => [s.flotante, huecoBarra > 0 && { bottom: huecoBarra }, pressed && { backgroundColor: fondos.marinoProfundo }]}
      >
        <Ionicons name="add" size={22} color={colores.blanco} />
        <Text style={s.flotanteTexto}>{vista === 'horario' ? 'Clase' : 'Fecha'}</Text>
      </Pressable>

      <FormClase
        visible={nuevaClase || editando != null}
        clase={editando}
        // En la vista Día se propone ese día; en Semana arranca sin día elegido (M8).
        diaInicial={modoHorario === 'dia' ? dia : null}
        datos={datos}
        recordatoriosApagados={perfil?.notif_recordatorios === false}
        onPermiso={alPedirPermiso}
        onCursando={marcarCursando}
        onCerrar={() => { setNuevaClase(false); setEditando(null); }}
        onListo={() => { setNuevaClase(false); setEditando(null); recargar(); }}
      />
      <FormFinSemestre visible={editandoFin} onCerrar={() => setEditandoFin(false)} />
      <CompartirHorario visible={compartiendo} clases={datos?.horario ?? []} nombre={nombreClase} onCerrar={() => setCompartiendo(false)} />
      <FormEvento
        visible={nuevoEvento || editandoEvento != null}
        evento={editandoEvento}
        uid={sesion?.user.id ?? ''}
        datos={datos}
        recordatoriosApagados={perfil?.notif_recordatorios === false}
        onPermiso={alPedirPermiso}
        onCursando={marcarCursando}
        onCerrar={() => { setNuevoEvento(false); setEditandoEvento(null); }}
        onListo={() => { setNuevoEvento(false); setEditandoEvento(null); recargar(); }}
      />

      <Hoja visible={claseElegida != null} titulo={claseElegida ? nombreClase(claseElegida) : ''} onCerrar={() => setClaseElegida(null)}>
        {claseElegida && (
          <Detalle
            key={claseElegida.id}
            filas={[
              ...((tipo) => (tipo ? [[tipo.icono, tipo.largo] as [string, string]] : []))(infoTipoClase(claseElegida.tipo_clase)),
              ['calendar-outline', DIAS[claseElegida.dia_semana - 1]],
              ['time-outline', `${hora(claseElegida.hora_inicio)} a ${hora(claseElegida.hora_fin)}`],
              ...(claseElegida.aula ? [['location-outline', claseElegida.aula] as [string, string]] : []),
              ['notifications-outline', claseElegida.aviso_minutos == null ? 'Sin aviso antes de la clase' : esDeOtroPlan(claseElegida) ? 'Sin aviso: es de una carrera o plan que no está en tu lista' : `Te avisamos ${textoAviso(claseElegida.aviso_minutos)}`],
            ]}
            accion={{ texto: 'Editar clase', icono: 'create-outline', onPress: () => {
              const c = claseElegida;
              setClaseElegida(null);
              // Abrir la otra hoja cuando esta ya se cerró (en iOS dos Modal juntos fallan).
              setTimeout(() => setEditando(c), 350);
            } }}
            nota={esDeOtroPlan(claseElegida) ? 'Es de una carrera o plan que no está en tu lista: no cuenta en Inicio, el widget ni los choques, y no te avisamos antes de la clase. Si la seguís cursando, hacé que cuente como tuya; si no, quitala.' : undefined}
            otraAccion={esDeOtroPlan(claseElegida) ? { texto: 'Que cuente como mía', onPress: async () => {
              const c = claseElegida;
              // Queda con su nombre como título propio: ya no depende de la materia de otro plan.
              await actualizarClase(c.id, { materia_id: null, titulo: nombreClase(c), dia_semana: c.dia_semana, hora_inicio: c.hora_inicio, hora_fin: c.hora_fin, aula: c.aula, tipo_clase: c.tipo_clase, aviso_minutos: c.aviso_minutos });
              setClaseElegida(null);
              recargar();
            } } : undefined}
            onBorrar={async () => { await borrarClase(claseElegida.id); setClaseElegida(null); recargar(); }}
            textoBorrar="Quitar del horario"
          />
        )}
      </Hoja>
      <Hoja visible={eventoElegido != null} titulo={eventoElegido?.titulo ?? ''} onCerrar={() => setEventoElegido(null)}>
        {eventoElegido && (
          <Detalle
            key={eventoElegido.id}
            filas={[
              ['calendar-outline', `${partesFecha(eventoElegido.fecha).dia} ${partesFecha(eventoElegido.fecha).mes.toLowerCase()}${horaDe(eventoElegido.fecha) ? `, ${horaDe(eventoElegido.fecha)}` : ''}`],
              ...(eventoElegido.materia_id && datos?.nombres.get(eventoElegido.materia_id) ? [['book-outline', datos.nombres.get(eventoElegido.materia_id)!] as [string, string]] : []),
              ...(estaEntregada(eventoElegido) ? [] : [['hourglass-outline', cuentaRegresiva(eventoElegido.fecha)] as [string, string]]),
              estaEntregada(eventoElegido)
                ? ['checkmark-circle-outline', textoEntregado(eventoElegido.entregado_el!)]
                : ['notifications-outline', textoAvisoDeFecha(eventoElegido.fecha, eventoElegido.aviso_minutos, eventoElegido.notificado, perfil?.notif_recordatorios ?? true)],
            ]}
            otraAccion={sePuedeEntregar(eventoElegido) ? { texto: 'Ya lo entregué', onPress: async () => { await entregar(eventoElegido, true); setEventoElegido(null); } } : undefined}
            accion={{ texto: 'Editar fecha', icono: 'create-outline', onPress: () => {
              const ev = eventoElegido;
              setEventoElegido(null);
              // Abrir la otra hoja cuando esta ya se cerró (en iOS dos Modal juntos fallan).
              setTimeout(() => setEditandoEvento(ev), 350);
            } }}
            onBorrar={async () => { await borrarEvento(eventoElegido.id); setEventoElegido(null); recargar(); }}
            textoBorrar="Eliminar fecha"
          />
        )}
      </Hoja>
    </View>
  );
}

function ListaEventos({ datos, onElegir, onEntregar, marcando, error }: {
  datos: DatosAgenda; onElegir: (e: EventoDb) => void;
  /** Marca una entrega como hecha o la deja pendiente de nuevo. */
  onEntregar: (e: EventoDb, hecha: boolean) => void;
  /** Id de la que se está guardando. */
  marcando: string | null;
  /** Si no se pudo guardar, se dice debajo de esa entrega. */
  error: { id: string; texto: string } | null;
}) {
  // Con lo guardado de otro día, lo que ya pasó no se muestra.
  const eventos = fechasVigentes(datos.eventos);
  const entregadas = entregadasVisibles(datos.entregadas ?? []);
  // Con letra grande, Deshacer va debajo: al lado no deja lugar para el nombre.
  const letraGrande = useWindowDimensions().fontScale > 1.25;
  return (
    <>
      {eventos.length === 0 ? (
        <Tarjeta>
          <EstadoVacio icono="calendar-clear-outline" titulo="Sin fechas próximas" texto="Agregá tus parciales y entregas para tenerlos a mano y recibir recordatorios." />
        </Tarjeta>
      ) : eventos.map((e) => {
        const { dia, mes } = partesFecha(e.fecha);
        const tipo = TIPOS.find((t) => t.valor === e.tipo)!;
        const dias = diasHasta(e.fecha);
        const urgente = dias <= 3;
        return (
          // El botón va fuera de la parte que abre el detalle: adentro, el lector de pantalla no lo encuentra.
          <View key={e.id} style={est.evento}>
            <Pressable onPress={() => onElegir(e)} accessibilityRole="button" accessibilityLabel={`${e.titulo}, ${cuentaRegresiva(e.fecha)}`} style={({ pressed }) => [est.eventoFila, pressed && { opacity: 0.85 }]}>
              <View style={[est.fecha, urgente && { backgroundColor: fondos.marino }]}>
                <Text style={[est.fechaDia, urgente && { color: colores.blanco }]}>{dia}</Text>
                <Text style={[est.fechaMes, urgente && { color: colores.blanco }]}>{mes}</Text>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.filaTitulo} numberOfLines={renglonesDelTitulo(e.titulo)}>{e.titulo}</Text>
                <Text style={s.filaDetalle} numberOfLines={1}>
                  {[e.materia_id ? datos.nombres.get(e.materia_id) : null, horaDe(e.fecha)].filter(Boolean).join(', ')}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                  <Insignia texto={tipo.texto} icono={tipo.icono} />
                  <Insignia texto={cuentaRegresiva(e.fecha)} color={urgente ? colores.amarillo : colores.textoSuave} fondo={urgente ? fondos.amarilloFondo : fondos.grisFondo} />
                </View>
              </View>
            </Pressable>
            {sePuedeEntregar(e) ? (
              <Boton
                texto="Ya lo entregué"
                etiquetaLector={`Ya lo entregué: ${e.titulo}`}
                icono="checkmark-circle-outline"
                variante="secundario"
                compacto
                cargando={marcando === e.id}
                deshabilitado={marcando != null}
                onPress={() => onEntregar(e, true)}
                estilo={{ marginTop: espacio.m }}
              />
            ) : null}
            {error?.id === e.id ? <Mensaje texto={error.texto} /> : null}
          </View>
        );
      })}
      {entregadas.length > 0 ? (
        <>
          <Seccion icono="checkmark-done-outline">Entregadas</Seccion>
          {entregadas.map((e) => (
            <View key={e.id} style={est.evento}>
              <View style={!letraGrande && est.entregada}>
                <Pressable onPress={() => onElegir(e)} accessibilityRole="button" accessibilityLabel={`${e.titulo}. ${textoEntregado(e.entregado_el!)}`} style={({ pressed }) => [est.eventoFila, !letraGrande && { flex: 1 }, pressed && { opacity: 0.85 }]}>
                  <Ionicons name="checkmark-circle" size={30} color={colores.marino} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[s.filaTitulo, { color: colores.textoSuave }]} numberOfLines={2}>{e.titulo}</Text>
                    <Text style={s.filaDetalle}>{textoEntregado(e.entregado_el!)}</Text>
                  </View>
                </Pressable>
                {sePuedeDeshacer(e) ? (
                  <Boton texto="Deshacer" etiquetaLector={`Deshacer: ${e.titulo} queda pendiente`} variante="fantasma" compacto cargando={marcando === e.id} deshabilitado={marcando != null} onPress={() => onEntregar(e, false)} estilo={{ paddingHorizontal: espacio.s }} />
                ) : null}
              </View>
              {error?.id === e.id ? <Mensaje texto={error.texto} /> : null}
            </View>
          ))}
        </>
      ) : null}
    </>
  );
}

function Detalle({ filas, onBorrar, textoBorrar, nota, accion, otraAccion }: {
  filas: [string, string][]; onBorrar?: () => Promise<void>; textoBorrar: string; nota?: string;
  accion?: { texto: string; icono: 'create-outline'; onPress: () => void };
  /** Por ejemplo, que una clase de otro plan cuente como propia. */
  otraAccion?: { texto: string; onPress: () => Promise<void> };
}) {
  const [haciendo, setHaciendo] = useState(false);
  const [errorOtra, setErrorOtra] = useState<string | null>(null);
  const [borrando, setBorrando] = useState(false);
  const [errorBorrar, setErrorBorrar] = useState<string | null>(null);
  // Borrar pide confirmar: un toque de más no puede perder una fecha o una clase.
  const [confirmando, setConfirmando] = useState(false);
  const borrar = async () => {
    if (!onBorrar) return;
    if (!confirmando && !errorBorrar) {
      setConfirmando(true);
      return;
    }
    setBorrando(true);
    setErrorBorrar(null);
    try {
      await onBorrar();
    } catch (e) {
      // El detalle sigue abierto: lo que se quería borrar sigue guardado y se puede reintentar.
      setErrorBorrar(`No se pudo borrar: sigue guardado. ${textoError(e)}`);
    } finally {
      setBorrando(false);
    }
  };
  return (
    <View>
      {filas.map(([icono, t]) => (
        <View key={icono} style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.m, marginBottom: espacio.m }}>
          <Ionicons name={icono as never} size={20} color={colores.marino} />
          <Text style={s.cuerpo}>{t}</Text>
        </View>
      ))}
      {nota && <Mensaje tipo="info" texto={nota} />}
      {accion && <Boton texto={accion.texto} icono={accion.icono} variante="secundario" onPress={accion.onPress} estilo={{ marginBottom: espacio.s }} />}
      {otraAccion && (
        <>
          <Boton texto={otraAccion.texto} icono="checkmark-circle-outline" variante="fantasma" cargando={haciendo} onPress={async () => {
            setHaciendo(true);
            setErrorOtra(null);
            try { await otraAccion.onPress(); } catch (e) { setErrorOtra(textoError(e, 'No se pudo guardar.')); } finally { setHaciendo(false); }
          }} estilo={{ marginBottom: espacio.s }} />
          <Mensaje texto={errorOtra} />
        </>
      )}
      <Mensaje texto={errorBorrar} />
      {onBorrar && confirmando && !errorBorrar && <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>¿Seguro? Esto no se puede deshacer.</Text>}
      {onBorrar && <Boton texto={errorBorrar ? 'Reintentar' : confirmando ? (/quitar/i.test(textoBorrar) ? 'Sí, quitar' : 'Sí, borrar') : textoBorrar} variante="peligro" icono="trash-outline" cargando={borrando} onPress={borrar} />}
      {onBorrar && confirmando && !borrando && <Boton texto="No, conservar" variante="fantasma" onPress={() => { setConfirmando(false); setErrorBorrar(null); }} estilo={{ marginTop: espacio.s }} />}
      <View style={{ height: espacio.l }} />
    </View>
  );
}

const reHora = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const normalizarHora = (t: string) => {
  const m = reHora.exec(t.trim());
  return m ? `${m[1].padStart(2, '0')}:${m[2]}:00` : null;
};

/** Materias que se ofrecen al cargar una clase o una fecha: solo las tuyas. */
const misMaterias = (datos: DatosAgenda | null | undefined, incluir: EstadoMateriaDb[]) =>
  datos?.materias.filter((m) => incluir.includes(datos.estados.get(m.id) ?? 'pendiente')) ?? [];

function SelectorMateria({ materias, valor, onCambio, onOtra }: {
  materias: MateriaAgenda[]; valor: string | null; onCambio: (id: string | null) => void; onOtra: () => void;
}) {
  return (
    <>
      <Text style={[s.etiqueta, { marginBottom: espacio.s }]}>Materia</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
        {materias.map((m) => <Chip key={m.id} texto={m.nombre} elegido={valor === m.id} onPress={() => onCambio(m.id)} />)}
        <Chip texto="Otra cosa" elegido={valor == null} onPress={() => onCambio(null)} />
        <Chip texto="Sumar materia" icono="add" onPress={onOtra} />
      </View>
    </>
  );
}

/**
 * Paso previo: marcar qué materias estás cursando. Se guardan como "Cursando"
 * en tu carrera, y desde ahí la agenda solo te ofrece esas.
 */
function ElegirCursando({ datos, primeraVez, onListo, onSaltar }: {
  datos: DatosAgenda; primeraVez: boolean; onListo: (ids: string[]) => void; onSaltar: () => void;
}) {
  const candidatas = useMemo(() => datos.materias.filter((m) => !datos.estados.has(m.id)), [datos]);
  const niveles = useMemo(() => {
    const n = [...new Set(candidatas.filter((m) => !m.optativa).map((m) => m.semestre))].sort((a, b) => a - b);
    return candidatas.some((m) => m.optativa) ? [...n, 0] : n; // 0 = optativas
  }, [candidatas]);
  const nivelSugerido = useMemo(() => {
    // El nivel donde vas: el más alto con algo aprobado o firmado, si te queda algo ahí.
    const hechos = datos.materias.filter((m) => !m.optativa && datos.estados.has(m.id)).map((m) => m.semestre);
    const tope = hechos.length ? Math.max(...hechos) : 1;
    return niveles.find((n) => n !== 0 && n >= tope) ?? niveles[0] ?? 1;
  }, [datos, niveles]);
  const [nivel, setNivel] = useState(nivelSugerido);
  const [busqueda, setBusqueda] = useState('');
  const [elegidas, setElegidas] = useState<Set<string>>(new Set());
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const q = busqueda.trim().toLowerCase();
  const visibles = q
    ? candidatas.filter((m) => m.nombre.toLowerCase().includes(q))
    : candidatas.filter((m) => (nivel === 0 ? m.optativa : !m.optativa && m.semestre === nivel));
  const alternar = (id: string) => setElegidas((prev) => {
    const n = new Set(prev);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });

  const guardar = async () => {
    setGuardando(true);
    setError(null);
    try {
      const ids = candidatas.filter((m) => elegidas.has(m.id)).map((m) => m.id);
      // soloNuevas: si alguna ya tenía estado (por ejemplo, aprobada desde otro equipo), no se pisa.
      await guardarEstadosEnBloque(ids.map((materiaId) => ({ materiaId, estado: 'cursando', notaFinal: null })), { soloNuevas: true });
      onListo(ids);
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar.'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <>
      <Text style={[s.cuerpo, { marginBottom: espacio.m }]}>
        {primeraVez
          ? 'Primero marcá las materias que estás cursando. Después, al cargar clases o fechas, solo te van a aparecer esas.'
          : 'Marcá las otras materias que estás cursando.'}
      </Text>
      <Campo etiqueta="Buscar" value={busqueda} onChangeText={setBusqueda} placeholder="Nombre de la materia" limpiable />
      {!q && niveles.length > 1 && (
        <ScrollView horizontal {...ZONA_HORIZONTAL} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espacio.s, paddingBottom: espacio.m }}>
          {niveles.map((n) => <Chip key={n} texto={n === 0 ? 'Optativas' : `${n}º nivel`} elegido={nivel === n} onPress={() => setNivel(n)} />)}
        </ScrollView>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
        {visibles.map((m) => (
          <Chip key={m.id} texto={m.nombre} icono={elegidas.has(m.id) ? 'checkmark' : undefined} elegido={elegidas.has(m.id)} onPress={() => alternar(m.id)} />
        ))}
        {visibles.length === 0 && <Text style={s.filaDetalle}>{q ? 'No hay materias pendientes con ese nombre.' : 'No te quedan materias en este nivel.'}</Text>}
      </View>
      <Mensaje texto={error} />
      <Boton
        texto={elegidas.size ? `Curso ${elegidas.size === 1 ? 'esta materia' : `estas ${elegidas.size}`}` : 'Elegí al menos una'}
        icono="checkmark"
        onPress={guardar}
        cargando={guardando}
        deshabilitado={!elegidas.size}
      />
      <Boton texto={primeraVez ? 'Es otra cosa, sin materia' : 'Volver'} variante="fantasma" onPress={onSaltar} />
      <View style={{ height: espacio.l }} />
    </>
  );
}

/** Controla el paso "¿qué estás cursando?" dentro de un formulario. */
function useEleccion(visible: boolean, mias: MateriaAgenda[], editando = false) {
  const [eligiendo, setEligiendo] = useState(false);
  const [saltada, setSaltada] = useState(false);
  useEffect(() => {
    if (visible) { setEligiendo(false); setSaltada(false); }
  }, [visible]);
  const primeraVez = mias.length === 0;
  return {
    // Al editar una clase no se pregunta de entrada; solo si tocás "Sumar materia".
    mostrar: eligiendo || (!editando && primeraVez && !saltada),
    primeraVez,
    abrir: () => setEligiendo(true),
    cerrar: () => { setEligiendo(false); setSaltada(true); },
  };
}

type PropsForm = { visible: boolean; datos?: DatosAgenda | null; onCursando: (ids: string[]) => void; onCerrar: () => void; onListo: () => void };

/** "el lunes y el domingo", en el orden de la semana (así se ve qué días quedaron marcados). */
const listaDias = (dias: number[]) => {
  const n = [...dias].sort((x, y) => x - y).map((d) => DIAS[d - 1].toLowerCase());
  return n.length === 1 ? `el ${n[0]}` : `el ${n.slice(0, -1).join(', el ')} y el ${n[n.length - 1]}`;
};

function FormClase({ visible, clase, diaInicial, datos, recordatoriosApagados, onPermiso, onCursando, onCerrar, onListo }: PropsForm & {
  clase: HorarioDb | null; diaInicial: number | null; recordatoriosApagados: boolean; onPermiso: (r: EstadoRegistro) => void;
}) {
  const celularBloquea = useNotificacionesBloqueadas();
  // Las que cursás, y también las que ya firmaste en este
  // semestre o que siguen en tu horario: el semestre puede no haber terminado.
  const cursando = useMemo(() => {
    const conClases = new Set((datos?.horario ?? []).map((h) => h.materia_id).filter(Boolean));
    return misMaterias(datos, ['cursando', 'firmada'])
      .filter((m) => datos?.estados.get(m.id) === 'cursando' || conClases.has(m.id) || datos?.terminadasEsteSemestre.has(m.id));
  }, [datos]);
  const unica = cursando.length === 1 ? cursando[0].id : null;
  const [materia, setMateria] = useState<string | null>(null);
  const [titulo, setTitulo] = useState('');
  const [dias, setDias] = useState<number[]>(diaInicial ? [diaInicial] : []);
  const [inicio, setInicio] = useState('');
  const [fin, setFin] = useState('');
  const [aula, setAula] = useState('');
  const [tipo, setTipo] = useState<TipoClase | null>('teoria');
  const [aviso, setAviso] = useState<number | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    if (clase) {
      setMateria(clase.materia_id); setTitulo(clase.titulo ?? ''); setDias([clase.dia_semana]);
      setInicio(hora(clase.hora_inicio)); setFin(hora(clase.hora_fin)); setAula(clase.aula ?? ''); setTipo(clase.tipo_clase); setAviso(clase.aviso_minutos);
    } else {
      // Si cursás una sola materia, ya queda elegida.
      setMateria(unica); setTitulo(''); setDias(diaInicial ? [diaInicial] : []); setInicio(''); setFin(''); setAula(''); setTipo('teoria'); setAviso(null);
    }
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, clase, diaInicial]);

  const mias = clase?.materia_id && !cursando.some((m) => m.id === clase.materia_id)
    ? [...cursando, ...(datos?.materias.filter((m) => m.id === clase.materia_id) ?? [])]
    : cursando;
  const eleccion = useEleccion(visible, mias, clase != null);

  // Al elegir la hora de inicio, se propone que termine 2 horas después.
  const elegirInicio = (v: string) => {
    setInicio(v);
    const hi = horaParaBase(v);
    if (hi && (!fin || (horaParaBase(fin) ?? '') <= hi)) setFin(textoMinutos(Math.min(minutos(hi) + 120, 23 * 60 + 59)));
  };
  const alternarDia = (n: number) => {
    if (clase) { setDias([n]); return; }
    setDias((d) => (d.includes(n) ? d.filter((x) => x !== n) : [...d, n].sort()));
  };

  const hi = horaParaBase(inicio);
  const hf = horaParaBase(fin);
  const horasOk = hi && hf && hf > hi;
  const valido = (materia || titulo.trim()) && horasOk && dias.length > 0;
  const nombreDe = (h: HorarioDb) => h.titulo || (h.materia_id && datos?.nombres.get(h.materia_id)) || 'otra clase';
  const choques = horasOk
    ? dias.flatMap((d) => choquesCon({ id: clase?.id ?? '', dia_semana: d, hora_inicio: hi!, hora_fin: hf! }, datos?.horarioDelPlan ?? datos?.horario ?? []))
    : [];

  const guardar = async () => {
    setGuardando(true);
    setError(null);
    try {
      const base = { materia_id: materia, titulo: materia ? null : titulo.trim(), hora_inicio: hi!, hora_fin: hf!, aula: aula.trim() || null, tipo_clase: tipo, aviso_minutos: aviso };
      if (clase) await actualizarClase(clase.id, { ...base, dia_semana: dias[0] });
      else await crearClases(dias.map((d) => ({ ...base, dia_semana: d })));
      onListo();
      // Recién al activar un aviso se pide el permiso de notificaciones (B5).
      if (aviso != null && !recordatoriosApagados) pedirPermisoAlActivar().then(onPermiso, () => onPermiso('error'));
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar.'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Hoja
      visible={visible}
      titulo={eleccion.mostrar ? '¿Qué estás cursando?' : clase ? 'Editar clase' : 'Nueva clase'}
      onCerrar={onCerrar}
      // El botón queda fijo al pie: no hay que desplazar el formulario para encontrarlo.
      pie={eleccion.mostrar && datos ? undefined : (
        <>
          <Mensaje texto={error} />
          <Boton texto={clase ? 'Guardar cambios' : dias.length > 3 ? `Agregar en ${dias.length} días` : dias.length > 0 ? `Agregar ${listaDias(dias)}` : 'Elegí al menos un día'} icono={clase ? 'checkmark' : 'add'} onPress={guardar} cargando={guardando} deshabilitado={!valido} />
        </>
      )}
    >
      {eleccion.mostrar && datos ? (
        <ElegirCursando
          datos={datos}
          primeraVez={eleccion.primeraVez}
          onListo={(ids) => { onCursando(ids); setMateria(ids[0] ?? null); eleccion.cerrar(); }}
          onSaltar={eleccion.cerrar}
        />
      ) : (
      <>
      {(datos?.materias.length ?? 0) > 0 && <SelectorMateria materias={mias} valor={materia} onCambio={setMateria} onOtra={eleccion.abrir} />}
      {!materia && <Campo etiqueta="Nombre" value={titulo} onChangeText={setTitulo} placeholder="Ej. Tutoría de Física" maxLength={200} />}
      <Text style={[s.etiqueta, { marginBottom: espacio.s }]}>Tipo de clase</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }} accessibilityRole="radiogroup">
        {TIPOS_CLASE.map((t) => <Chip key={t.valor} texto={t.largo} icono={t.icono} elegido={tipo === t.valor} onPress={() => setTipo(t.valor)} />)}
      </View>
      <Text style={[s.etiqueta, { marginBottom: espacio.s }]}>{clase ? 'Día' : 'Días (podés elegir varios)'}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
        {DIAS_CORTOS.map((d, i) => <Chip key={d} texto={d} elegido={dias.includes(i + 1)} onPress={() => alternarDia(i + 1)} />)}
      </View>
      <View style={{ flexDirection: 'row', gap: espacio.m }}>
        <CampoFechaHora etiqueta="Empieza" modo="time" valor={inicio} onCambio={elegirInicio} placeholder="Elegir hora" estilo={{ flex: 1 }} />
        <CampoFechaHora etiqueta="Termina" modo="time" valor={fin} onCambio={setFin} placeholder="Elegir hora" estilo={{ flex: 1 }} />
      </View>
      {hi && hf && !horasOk && <Mensaje texto="La clase tiene que terminar después de empezar." />}
      <Campo etiqueta="Aula (opcional)" value={aula} onChangeText={setAula} placeholder="Ej. Aula 12, Lab. de Analítica" maxLength={60} />
      <Text style={[s.etiqueta, { marginBottom: espacio.s }]}>Avisarme antes de la clase</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
        {OPCIONES_AVISO.map((m) => (
          <Chip key={m ?? 'no'} texto={m == null ? 'No' : textoAviso(m).replace(' antes', '')} icono={m == null ? undefined : 'notifications-outline'} elegido={aviso === m} onPress={() => setAviso(m)} />
        ))}
      </View>
      {aviso != null && celularBloquea ? (
        <AvisoNotificacionesBloqueadas />
      ) : aviso != null && recordatoriosApagados && (
        <Mensaje tipo="info" texto="Tenés apagados los recordatorios en Mi perfil. Prendelos para que te llegue este aviso." />
      )}
      {choques.length > 0 && (
        <Mensaje tipo="info" texto={`Se pisa con ${[...new Set(choques.map(nombreDe))].join(', ')}. Podés guardarla igual.`} />
      )}
      </>
      )}
    </Hoja>
  );
}

/** La semana entera en una grilla: cada clase es un bloque en su día y su hora. */
const ALTO_HORA = 46;
/** Fila con los días de la grilla (arriba, repetida abajo y fija al desplazar). */
function DiasSemana({ dias, onDia, abajo = false, fija = false }: { dias: number[]; onDia?: (n: number) => void; abajo?: boolean; fija?: boolean }) {
  const hoy = diaSemanaHoy();
  // La de abajo y la fija repiten la de arriba: el lector de pantalla las salta.
  const oculta = abajo || fija;
  return (
    <View style={{ flexDirection: 'row' }}>
      <View style={{ width: 34 }} />
      {dias.map((d) => (
        <Pressable key={d} onPress={onDia ? () => onDia(d) : undefined} disabled={!onDia} accessibilityRole="button" accessibilityLabel={`Ver ${DIAS[d - 1]}`} accessibilityElementsHidden={oculta} importantForAccessibility={oculta ? 'no-hide-descendants' : 'auto'} style={[est.grillaCabecera, abajo && { paddingBottom: 0, paddingTop: espacio.s }, fija && { paddingBottom: 0 }]}>
          <Text style={[est.grillaDia, d === hoy && { color: colores.blanco, backgroundColor: fondos.marino }]}>{DIAS_CORTOS[d - 1]}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const diasDeGrilla = (clases: HorarioDb[]) => (clases.some((c) => c.dia_semana === 7) ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5, 6]);

/** Las clases de un feriado o asueto se ven apagadas: siguen ahí para poder abrirlas y editarlas. */
const OPACIDAD_LIBRE = 0.45;

function GrillaSemana({ clases, libres = [], nombre, onElegir, onDia, refGrilla, refCabecera }: {
  clases: HorarioDb[]; /** Días (1 a 7) de esta semana que son feriado o asueto. */ libres?: number[]; nombre: (h: HorarioDb) => string; onElegir?: (h: HorarioDb) => void; onDia?: (n: number) => void;
  /** Para saber, al desplazar, si los días de arriba ya se fueron de la pantalla. */
  refGrilla?: Ref<ComponentRef<typeof View>>; refCabecera?: Ref<ComponentRef<typeof View>>;
}) {
  // En el celular las columnas son finas: las clases que se pisan van en un solo bloque que abre el día (M20).
  const { dosColumnas, barraLateral } = useDisposicion();
  const unirSolapadas = !dosColumnas && !barraLateral;
  const dias = diasDeGrilla(clases);
  const { desde, hasta } = rangoSemana(clases);
  const horas = Array.from({ length: (hasta - desde) / 60 }, (_, i) => desde + i * 60);
  const alto = ((hasta - desde) / 60) * ALTO_HORA;
  const hoy = diaSemanaHoy();
  return (
    <View ref={refGrilla} collapsable={false} style={est.grilla} accessibilityLabel="Horario de la semana">
      <View ref={refCabecera} collapsable={false}>
        <DiasSemana dias={dias} onDia={onDia} />
      </View>
      <View style={{ flexDirection: 'row', height: alto }}>
        <View style={{ width: 34 }}>
          {horas.map((h, i) => (
            <Text key={h} style={[est.grillaHora, { top: i * ALTO_HORA - 6 }]}>{String(h / 60).padStart(2, '0')}</Text>
          ))}
        </View>
        {dias.map((d) => (
          <View key={d} style={[est.grillaColumna, d === hoy && { backgroundColor: fondos.tarjeta }]}>
            {horas.map((h, i) => <View key={h} style={[est.grillaLinea, { top: i * ALTO_HORA }]} />)}
            {bloquesDelDia(clases.filter((c) => c.dia_semana === d), unirSolapadas).map((item) => {
              if (item.tipo === 'varias') {
                const top = ((item.inicio - desde) / 60) * ALTO_HORA;
                const altoBloque = Math.max(((item.fin - item.inicio) / 60) * ALTO_HORA - 2, 18);
                const lineas = Math.max(1, Math.floor((altoBloque - 6) / 13));
                const nombres = item.clases.map((c) => nombreConTipo(nombre(c), c.tipo_clase));
                return (
                  <Pressable
                    key={item.clases.map((c) => c.id).join('+')}
                    onPress={onDia ? () => onDia(d) : undefined}
                    disabled={!onDia}
                    accessibilityRole="button"
                    accessibilityLabel={`${libres.includes(d) ? 'Este día no hay: ' : ''}${item.clases.length} clases que se pisan el ${DIAS[d - 1]}: ${item.clases.map((c, k) => `${nombres[k]} de ${hora(c.hora_inicio)} a ${hora(c.hora_fin)}`).join('; ')}. Tocá para ver el día.`}
                    style={({ pressed }) => [est.bloque, est.bloqueVarias, { top, height: altoBloque, left: 0, width: '100%', opacity: pressed ? 0.8 : libres.includes(d) ? OPACIDAD_LIBRE : 1 }]}
                  >
                    {lineas >= 3 ? <Text style={est.bloqueAula} numberOfLines={1}>{hora(item.clases[0].hora_inicio)}</Text> : null}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                      <Ionicons name="layers" size={11} color={colores.blanco} />
                      <Text style={est.bloqueNombre} numberOfLines={1}>{item.clases.length}</Text>
                    </View>
                    <Text style={est.bloqueNombre} numberOfLines={Math.max(1, lineas - (lineas >= 3 ? 2 : 1))}>{`clases: ${item.clases.map((c) => abreviar(nombre(c))).join(', ')}`}</Text>
                  </Pressable>
                );
              }
              const { clase: c, columna, columnas } = item;
              const top = ((minutos(c.hora_inicio) - desde) / 60) * ALTO_HORA;
              const altoBloque = Math.max(((minutos(c.hora_fin) - minutos(c.hora_inicio)) / 60) * ALTO_HORA - 2, 18);
              const lineas = Math.max(1, Math.floor((altoBloque - 6) / 13));
              const tipo = infoTipoClase(c.tipo_clase);
              // El tipo va en su propia línea si entra; si el bloque es muy bajo, delante del nombre.
              const tipoAparte = tipo != null && lineas >= 2;
              const conAula = !!c.aula && lineas > (tipoAparte ? 3 : 2);
              // La hora de inicio, si queda lugar después del nombre (M20).
              const conHora = lineas > (tipoAparte ? 1 : 0) + (conAula ? 1 : 0) + 2;
              const lineasNombre = Math.max(1, lineas - (tipoAparte ? 1 : 0) - (conAula ? 1 : 0) - (conHora ? 1 : 0));
              return (
                <Pressable
                  key={c.id}
                  onPress={onElegir ? () => onElegir(c) : undefined}
                  disabled={!onElegir}
                  accessibilityRole="button"
                  accessibilityLabel={`${libres.includes(d) ? 'Este día no hay: ' : ''}${nombreConTipo(nombre(c), c.tipo_clase)}, ${DIAS[d - 1]} de ${hora(c.hora_inicio)} a ${hora(c.hora_fin)}${c.aula ? `, ${c.aula}` : ''}`}
                  style={({ pressed }) => [est.bloque, {
                    top, height: altoBloque, left: `${(columna / columnas) * 100}%`, width: `${100 / columnas}%`,
                    backgroundColor: tonoDe(c.materia_id ?? c.titulo ?? ''), opacity: pressed ? 0.8 : libres.includes(d) ? OPACIDAD_LIBRE : 1,
                  }]}
                >
                  {conHora ? <Text style={est.bloqueAula} numberOfLines={1}>{hora(c.hora_inicio)}</Text> : null}
                  {tipoAparte ? <Text style={est.bloqueTipo} numberOfLines={1}>{tipo!.corto}</Text> : null}
                  <Text style={est.bloqueNombre} numberOfLines={lineasNombre}>{tipo && !tipoAparte ? <Text style={est.bloqueTipo}>{tipo.corto} - </Text> : null}{abreviar(nombre(c))}</Text>
                  {conAula ? <Text style={est.bloqueAula} numberOfLines={1}>{c.aula}</Text> : null}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      {/* Con una semana larga, los días se repiten abajo: al ver las clases de la noche no se pierde qué columna es cada día (M20). */}
      {horas.length >= 8 && <DiasSemana dias={dias} onDia={onDia} abajo />}
    </View>
  );
}

/**
 * Último día de clases del semestre: al día siguiente se vacía el horario
 * (lo hace la base de noche) y no llegan más avisos de clase.
 */
function FormFinSemestre({ visible, onCerrar }: { visible: boolean; onCerrar: () => void }) {
  const { perfil, actualizarPerfil } = useSesion();
  const [fecha, setFecha] = useState('');
  const [guardando, setGuardando] = useState<'guardar' | 'quitar' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hoyIso = hoyPy();
  const guardada = perfil?.fin_clases ?? null;
  // Una fecha ya pasada no se propone de nuevo, pero se puede quitar.
  const actual = guardada && !semestreTerminado(guardada, hoyIso) ? guardada : null;

  useEffect(() => {
    if (visible) { setFecha(actual ? textoDesdeIso(actual) : ''); setError(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const iso = isoDesdeTexto(fecha);
  const guardar = async (valor: string | null, cual: 'guardar' | 'quitar') => {
    setGuardando(cual);
    setError(null);
    const err = await actualizarPerfil({ fin_clases: valor });
    setGuardando(null);
    if (err) setError(err);
    else onCerrar();
  };

  return (
    <Hoja visible={visible} titulo="Fin del semestre" onCerrar={onCerrar}>
      <Text style={[s.cuerpo, { marginBottom: espacio.m }]}>
        Establecé la fecha en la que terminan tus clases. Al concluir el semestre ya no va a quedar nada agendado en tu horario y
        tampoco te van a llegar notificaciones innecesarias de clases.
      </Text>
      <CampoFechaHora etiqueta="Último día de clases" modo="date" valor={fecha} onCambio={setFecha} minimo={hoy()} />
      <Mensaje tipo="info" texto="Tus fechas de parciales y finales no se borran. El semestre que viene cargás tus clases nuevas y, si querés, otra fecha de fin." />
      <View style={{ height: espacio.m }} />
      <Mensaje texto={error} />
      <Boton
        texto="Guardar fecha"
        icono="checkmark"
        onPress={() => guardar(iso, 'guardar')}
        cargando={guardando === 'guardar'}
        deshabilitado={!iso || iso < hoyIso || iso === actual}
      />
      {guardada ? <Boton texto="Quitar la fecha" variante="fantasma" onPress={() => guardar(null, 'quitar')} cargando={guardando === 'quitar'} /> : null}
      <View style={{ height: espacio.l }} />
    </Hoja>
  );
}

function FormEvento({ visible, evento, uid, datos, recordatoriosApagados, onPermiso, onCursando, onCerrar, onListo }: PropsForm & { uid: string; evento?: EventoDb | null; recordatoriosApagados: boolean; onPermiso: (r: EstadoRegistro) => void }) {
  const [titulo, setTitulo] = useState('');
  const [tipo, setTipo] = useState<TipoEvento>('examen');
  const [materia, setMateria] = useState<string | null>(null);
  const [fecha, setFecha] = useState('');
  const [horaTxt, setHoraTxt] = useState('');
  const [aviso, setAviso] = useState<number>(AVISO_FECHA_POR_DEFECTO);
  const celularBloquea = useNotificacionesBloqueadas();
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    if (evento) {
      // Editar: se arranca con lo que ya tiene la fecha.
      const f = new Date(evento.fecha);
      setTitulo(evento.titulo); setTipo(evento.tipo); setMateria(evento.materia_id);
      setFecha(textoFecha(f)); setHoraTxt(sinHora(evento.fecha) ? '' : textoHora(f)); setAviso(evento.aviso_minutos);
    } else {
      setTitulo(''); setTipo('examen'); setMateria(null); setFecha(''); setHoraTxt(''); setAviso(AVISO_FECHA_POR_DEFECTO);
    }
  }, [visible, evento]);

  // Para fechas también sirven las firmadas: ahí van los finales.
  const mias = misMaterias(datos, ['cursando', 'firmada']);
  // Al editar no se pregunta "¿Qué estás cursando?" de entrada.
  const eleccion = useEleccion(visible, mias, evento != null);
  // El aviso que ya tenía la fecha sigue entre las opciones aunque no sea uno de los de siempre.
  const opcionesAviso = [...new Set<number>([...OPCIONES_AVISO_FECHA, aviso])].sort((a, b) => a - b);

  const fechaIso = (() => {
    const m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(fecha.trim());
    if (!m) return null;
    const anio = m[3] ? Number(m[3]) : new Date().getFullYear();
    // Sin hora no se inventa una: se guarda al mediodía con 1 segundo y no se muestra hora.
    const h = horaTxt ? normalizarHora(horaTxt) : null;
    if (horaTxt && !h) return null;
    const [hh, mm] = h ? h.split(':').map(Number) : [HORA_SIN_ESPECIFICAR.horas, HORA_SIN_ESPECIFICAR.minutos];
    const f = new Date(anio, Number(m[2]) - 1, Number(m[1]), hh, mm, h ? 0 : HORA_SIN_ESPECIFICAR.segundos);
    if (f.getMonth() !== Number(m[2]) - 1) return null;
    return f.toISOString();
  })();
  const valido = titulo.trim() && fechaIso;
  const soloEntrega = evento != null && sigueComoEntrega(evento, fechaIso);

  const guardar = async () => {
    setGuardando(true);
    try {
      const datosEvento = { titulo: titulo.trim(), tipo: soloEntrega ? 'entrega' as const : tipo, fecha: fechaIso!, materia_id: materia, aviso_minutos: aviso };
      if (evento) await actualizarEvento(evento.id, datosEvento);
      else await crearEvento(uid, datosEvento);
      onListo();
      // Recién al activar un aviso se pide el permiso de notificaciones (B5).
      if (aviso != null && !recordatoriosApagados) pedirPermisoAlActivar().then(onPermiso, () => onPermiso('error'));
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar.'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Hoja
      visible={visible}
      titulo={eleccion.mostrar ? '¿Qué estás cursando?' : evento ? 'Editar fecha' : 'Nueva fecha'}
      onCerrar={onCerrar}
      pie={eleccion.mostrar && datos ? undefined : (
        <>
          <Mensaje texto={error} />
          <Boton texto={evento ? 'Guardar cambios' : 'Guardar fecha'} icono={evento ? 'checkmark' : 'add'} onPress={guardar} cargando={guardando} deshabilitado={!valido} />
        </>
      )}
    >
      {eleccion.mostrar && datos ? (
        <ElegirCursando
          datos={datos}
          primeraVez={eleccion.primeraVez}
          onListo={(ids) => { onCursando(ids); setMateria(ids[0] ?? null); eleccion.cerrar(); }}
          onSaltar={eleccion.cerrar}
        />
      ) : (
      <>
      <View style={{ flexDirection: 'row', gap: espacio.s, marginBottom: espacio.m, flexWrap: 'wrap' }}>
        {TIPOS.filter((t) => !soloEntrega || t.valor === 'entrega').map((t) => <Chip key={t.valor} texto={t.texto} icono={t.icono} elegido={soloEntrega || tipo === t.valor} onPress={() => setTipo(t.valor)} />)}
      </View>
      {soloEntrega && <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>Ya la entregaste y su fecha pasó. Para cambiar el tipo, elegí primero una fecha de hoy en adelante.</Text>}
      <Campo etiqueta="Qué es" value={titulo} onChangeText={setTitulo} placeholder="Ej. Segundo parcial" maxLength={300} />
      {(datos?.materias.length ?? 0) > 0 && <SelectorMateria materias={mias} valor={materia} onCambio={setMateria} onOtra={eleccion.abrir} />}
      <View style={{ flexDirection: 'row', gap: espacio.m }}>
        <CampoFechaHora etiqueta="Fecha" modo="date" valor={fecha} onCambio={setFecha} minimo={hoy()} estilo={{ flex: 1.4 }} />
        <CampoFechaHora etiqueta="Hora (opcional)" modo="time" valor={horaTxt} onCambio={setHoraTxt} placeholder="Sin hora" opcional estilo={{ flex: 1 }} />
      </View>
      <Text style={[s.etiqueta, { marginBottom: espacio.s }]}>Avisarme</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m }}>
        {opcionesAviso.map((m) => <Chip key={m} texto={textoAvisoFecha(m)} elegido={aviso === m} onPress={() => setAviso(m)} />)}
      </View>
      {celularBloquea && <AvisoNotificacionesBloqueadas />}
      {!valido && Boolean(titulo.trim() || fechaIso) && <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>Falta {[!titulo.trim() && 'escribir qué es', !fechaIso && 'elegir la fecha'].filter(Boolean).join(' y ')}.</Text>}
      </>
      )}
    </Hoja>
  );
}

const est = crearEstilos(() => ({
  dia: { flex: 1, minHeight: 73, paddingVertical: espacio.s, borderRadius: 24, alignItems: 'center', backgroundColor: fondos.superficieBlanca, ...sombras.suave },
  diaActivo: { backgroundColor: fondos.marino },
  diaTexto: { fontFamily: fuentes.semibold, fontSize: 14, color: colores.marino },
  hoy: { fontFamily: fuentes.bold, fontSize: 9, letterSpacing: 0.8, color: colores.azul, marginTop: 2 },
  clase: { flexDirection: 'row', gap: espacio.m, marginBottom: espacio.s },
  claseHora: { width: 55, paddingTop: espacio.l, alignItems: 'flex-end' },
  horaInicio: { fontFamily: fuentes.bold, fontSize: 17, color: colores.marino },
  horaFin: { fontFamily: fuentes.regular, fontSize: 12, color: colores.textoSuave, marginTop: 2 },
  claseCuerpo: { flex: 1, backgroundColor: fondos.superficieBlanca, borderRadius: 19, padding: espacio.l, borderLeftWidth: 4, ...sombras.suave },
  claseNombre: { fontFamily: fuentes.semibold, fontSize: 15, color: colores.texto },
  evento: { backgroundColor: fondos.superficieBlanca, borderRadius: radio.l, padding: espacio.m, marginBottom: espacio.s, ...sombras.suave },
  eventoFila: { flexDirection: 'row', gap: espacio.m, alignItems: 'center' },
  entregada: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs },
  fecha: { width: 54, height: 58, borderRadius: radio.m, backgroundColor: fondos.tarjeta, alignItems: 'center', justifyContent: 'center' },
  fechaDia: { fontFamily: fuentes.bold, fontSize: 21, color: colores.marino, lineHeight: 24 },
  grilla: { backgroundColor: fondos.superficieBlanca, borderRadius: radio.l, paddingVertical: espacio.s, paddingRight: espacio.s, ...sombras.suave },
  grillaCabecera: { flex: 1, alignItems: 'center', paddingBottom: espacio.s },
  diasFijos: { backgroundColor: fondos.superficieBlanca, paddingVertical: espacio.xs + 2, paddingRight: espacio.s, borderBottomLeftRadius: radio.m, borderBottomRightRadius: radio.m, ...sombras.suave },
  grillaDia: { fontFamily: fuentes.semibold, fontSize: 12, color: colores.marino, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, overflow: 'hidden' },
  grillaHora: { position: 'absolute', right: 6, fontFamily: fuentes.regular, fontSize: 10, color: colores.textoSuave },
  grillaColumna: { flex: 1, position: 'relative', borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colores.borde },
  grillaLinea: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: fondos.borde },
  bloque: { position: 'absolute', borderRadius: 6, paddingHorizontal: 3, paddingVertical: 3, borderWidth: 1, borderColor: colores.superficieBlanca, overflow: 'hidden' },
  bloqueVarias: { backgroundColor: fondos.marino, borderStyle: 'dashed', borderColor: colores.blanco },
  bloqueTipo: { fontFamily: fuentes.bold, fontSize: 9, lineHeight: 12, letterSpacing: 0.3, color: colores.blanco, opacity: 0.9, textTransform: 'uppercase' },
  bloqueNombre: { fontFamily: fuentes.semibold, fontSize: 10, lineHeight: 13, color: colores.blanco },
  bloqueAula: { fontFamily: fuentes.regular, fontSize: 9, lineHeight: 12, color: colores.blanco, opacity: 0.9 },
  fechaMes: { fontFamily: fuentes.semibold, fontSize: 11, color: colores.textoSuave, letterSpacing: 0.8 },
}));
