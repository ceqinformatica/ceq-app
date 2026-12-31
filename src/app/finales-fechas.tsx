import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, Platform, Pressable, RefreshControl, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNotificacionesBloqueadas } from '../components/aviso-permiso';
import { useDisposicion } from '../components/disposicion';
import { CalendarioFinales, ListaDelDia, ListaDeOtros, ListaPorMateria, SelectorNivel } from '../components/elegir-finales';
import { AvisoSinConexion, BarraSuperior, Boton, Cargando, EstadoVacio, Mensaje, Pantalla, s, Segmentado, Tarjeta } from '../components/ui';
import { useRendir } from '../components/useRendir';
import { useSesion } from '../context/SesionProvider';
import { useTema } from '../context/TemaProvider';
import { cargarMisFinales, urlPdfHorario } from '../datos/finales-oficiales';
import { usarDatos } from '../datos/usarDatos';
import { abrirArchivoPdf, guardarArchivoPdf } from '../lib/abrir-pdf';
import { WEB_ESTUDIANTES } from '../lib/version-web';
import { ALTO_BOTON_CURIE } from '../lib/curie';
import { diaCompleto, juntarAulas, mesesConFinales, nivelDe, nivelDeArranque, nivelesParaElegir, otrosExamenes, textoCuandoAvisa, textoDelRecordatorio, textoNivel, yaPaso, type ClaveNivel } from '../lib/elegir-finales';
import { textoError } from '../lib/errores';
import { pedirPermisoAlActivar } from '../lib/notificaciones';
import { colores, espacio, fondos, radio, sombras } from '../tema';
import { volverA } from '../components/Transformacion';
import { Cambia } from '../components/cambio';

const volver = () => volverA('/agenda');

/** Con menos alto que esto, o con la letra muy grande, el calendario fijo no dejaría lugar para la lista: se desplaza con ella. */
const ALTO_PARA_FIJAR = 750;
const LETRA_PARA_FIJAR = 1.3;

const TOCA_LOS_QUE_RENDIS = 'Tocá los que vas a rendir y quedan en tu agenda.';
const SOLO_LAS_TUYAS = 'Solo podés marcar las que cursás o firmaste.';
/** Más chico que los títulos de sección: abajo del calendario queda poco lugar. */
const SUBTITULO = { fontSize: 18, letterSpacing: -0.4 };
/** Cómo se entera de un horario nuevo: a la versión web no llegan notificaciones. */
const ENTERARSE = WEB_ESTUDIANTES ? 'lo ves acá' : 'te llega una notificación';
const conMayuscula = (t: string) => t[0].toUpperCase() + t.slice(1);

/**
 * Fechas de finales que publicó el CEQ: un solo calendario y, abajo, cada materia
 * una vez con sus llamados. Tocás los que vas a rendir y quedan en tu agenda.
 * Arriba se pasa de "Mis materias" a "Toda la carrera", en la misma pantalla; ahí
 * se elige el nivel. Tocar un día muestra solo lo de ese día.
 */
export default function FechasDeFinales() {
  useTema();
  const { perfil } = useSesion();
  const { datos, setDatos, cargando, error, recargar, sinConexion } = usarDatos(
    () => cargarMisFinales(perfil?.carrera_id, perfil?.plan_id),
    [perfil?.carrera_id, perfil?.plan_id],
    { cache: perfil?.carrera_id ? `finales-oficiales:${perfil.carrera_id}` : null },
  );
  const [carrera, setCarrera] = useState(false);
  const [mesElegido, setMesElegido] = useState<string | null>(null);
  /** El día que se toca en el calendario: abajo queda solo lo de ese día. */
  const [diaElegido, setDia] = useState<string | null>(null);
  const [nivelElegido, setNivel] = useState<ClaveNivel | null>(null);
  const [aviso, setAviso] = useState<{ tipo: 'exito' | 'info' | 'error'; texto: string } | null>(null);

  // Lo que ya pasó no se puede elegir: no se muestra.
  const fechas = useMemo(() => juntarAulas((datos?.fechas ?? []).filter((f) => !yaPaso(f))), [datos]);
  const tuyas = useMemo(() => fechas.filter((f) => f.tuya), [fechas]);
  const aLaVista = carrera ? fechas : tuyas;
  const meses = useMemo(() => mesesConFinales(aLaVista), [aLaVista]);
  // Abre en el mes del próximo final.
  const mes = meses.find((m) => m.clave === mesElegido) ?? meses[0];
  // También son días en que rendís los exámenes de la otra carrera y los cargados a mano. Una fecha que el CEQ ya cambió
  // no se marca: ese día no hay final. Lo guardado por una versión vieja no trae `examenes`.
  const otros = useMemo(() => {
    const cambiaron = new Set(tuyas.map((f) => f.cambio?.id));
    return otrosExamenes((datos?.examenes ?? []).filter((e) => !cambiaron.has(e.id)), aLaVista);
  }, [datos, tuyas, aLaVista]);
  const horario = datos?.horarios[0];

  const niveles = useMemo(() => nivelesParaElegir(datos?.plan ?? [], fechas), [datos, fechas]);
  // Al recargar, el nivel elegido puede dejar de estar (por ejemplo "Otras").
  const nivel = nivelElegido != null && niveles.includes(nivelElegido) ? nivelElegido : nivelDeArranque(niveles, (datos?.plan ?? []).filter((m) => m.tuya));
  const delNivel = useMemo(() => fechas.filter((f) => nivelDe(f) === nivel), [fechas, nivel]);
  // Si se saca lo único que había ese día (un examen de tu agenda), se vuelve a la lista.
  const delDia = diaElegido ? { finales: aLaVista.filter((f) => f.fecha === diaElegido), otros: otros.filter((e) => e.fecha === diaElegido) } : null;
  const dia = delDia && delDia.finales.length + delDia.otros.length ? diaElegido : null;

  // Sin el permiso del celular no se promete el aviso, como en Inicio.
  const celularBloquea = useNotificacionesBloqueadas();
  // Con el primero que marcás se dice que quedó y cuándo avisa. Después alcanza con ver la marca.
  const yaDicho = useRef(false);
  const manejo = useRendir({
    datos, setDatos, recargar,
    alGuardar: async ({ nuevos, cambiados }) => {
      if (yaDicho.current) return;
      yaDicho.current = true;
      const apagados = perfil?.notif_recordatorios === false;
      const permiso = apagados ? null : await pedirPermisoAlActivar().catch(() => 'error' as const);
      const sinPermiso = WEB_ESTUDIANTES ? 'web' : celularBloquea || permiso === 'sin_permiso';
      setAviso({ tipo: sinPermiso || apagados ? 'info' : 'exito', texto: `Quedó en tu agenda. ${textoDelRecordatorio(sinPermiso, apagados, textoCuandoAvisa(nuevos, cambiados))}` });
    },
    alFallar: (e) => setAviso({ tipo: 'error', texto: textoError(e, 'No se pudo guardar. Probá de nuevo.') }),
  });
  // El mensaje tapa un poco la lista: no se queda para siempre.
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 8000);
    return () => clearTimeout(t);
  }, [aviso]);
  const { bottom } = useSafeAreaInsets();

  // Tablet: el calendario al lado de la lista. Celular: fijo arriba, si entra.
  const { height, fontScale } = useWindowDimensions();
  const { dosColumnas } = useDisposicion();
  const fijo = dosColumnas || (height >= ALTO_PARA_FIJAR && fontScale <= LETRA_PARA_FIJAR);

  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const encabezado = useRef<ComponentRef<typeof Text>>(null);
  const yLista = useRef(0);
  // La lista empieza de nuevo: si el calendario se desplaza con ella, queda justo debajo.
  const alEmpezar = () => scroll.current?.scrollTo({ y: fijo ? 0 : Math.max(0, yLista.current - espacio.s), animated: true });
  const cambiarMes = (clave: string) => {
    setMesElegido(clave);
    setDia(null);
  };
  const abrirDia = (d: string) => {
    // Tocar otra vez el mismo día vuelve a la lista.
    if (d === dia) { setDia(null); return; }
    setDia(d);
    alEmpezar();
    // Con lector de pantalla, el foco pasa a los finales de ese día.
    if (Platform.OS !== 'web') setTimeout(() => { if (encabezado.current) AccessibilityInfo.sendAccessibilityEvent(encabezado.current as never, 'focus'); }, 450);
  };
  const alternar: typeof manejo.alternar = (f) => {
    setAviso(null);
    // Que se vea cómo se pinta el día.
    setMesElegido(f.fecha.slice(0, 7));
    manejo.alternar(f);
  };
  const conMes = { ...manejo, alternar };

  // Cambia lo que se ve, no la pantalla: queda en el mismo mes y los que marcaste siguen marcados.
  const cambiarParte = (toda: boolean) => {
    if (toda === carrera) return;
    if (mes && !mesElegido) setMesElegido(mes.clave);
    setDia(null);
    setCarrera(toda);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  // Solo gira cuando tiraste vos: después de cada toque también se recarga, y no hace falta verlo.
  const [tirando, setTirando] = useState(false);
  const refrescar = async () => { setTirando(true); await recargar(); setTirando(false); };

  const [abriendoPdf, setAbriendoPdf] = useState(false);
  const abrirPdf = async (guardar = false) => {
    if (abriendoPdf) return;
    setAbriendoPdf(true);
    try {
      const url = await urlPdfHorario(horario?.pdf_path ?? null);
      if (!url) throw new Error('No se pudo abrir el PDF. Probá de nuevo con internet.');
      const nombre = horario?.titulo ?? 'Horario de finales';
      if (!guardar) await abrirArchivoPdf(url, nombre);
      else if (await guardarArchivoPdf(url, nombre)) setAviso({ tipo: 'exito', texto: 'Listo: el PDF quedó en tu celular.' });
    } catch (e) {
      setAviso({ tipo: 'error', texto: textoError(e, 'No se pudo abrir el PDF. Probá de nuevo con internet.') });
    } finally {
      setAbriendoPdf(false);
    }
  };

  const calendario = mes ? (
    <CalendarioFinales meses={meses} mes={mes} onMes={cambiarMes} finales={aLaVista} otros={otros} manejo={manejo} dia={dia} onDia={abrirDia} />
  ) : null;

  return (
    <View style={{ flex: 1 }}>
    <Pantalla scroll={false} estilo={{ flex: 1, paddingBottom: 0 }}>
      <BarraSuperior titulo="Fechas de finales" onVolver={volver} />
      {fechas.length ? (
        <Segmentado
          opciones={[{ valor: 'mias', texto: 'Mis materias' }, { valor: 'todas', texto: 'Toda la carrera' }]}
          valor={carrera ? 'todas' : 'mias'}
          onCambio={(v) => cambiarParte(v === 'todas')}
        />
      ) : null}
      <Cambia clave={carrera} justo estilo={{ flex: 1, flexDirection: dosColumnas ? 'row' : 'column', columnGap: espacio.xl }}>
      {fijo && calendario ? <View style={dosColumnas ? { flex: 1 } : null}>{calendario}</View> : null}
      <ScrollView
        ref={scroll}
        // Hasta los bordes de la pantalla, para no cortar las sombras.
        style={{ flex: 1, marginHorizontal: -espacio.l }}
        contentContainerStyle={{ paddingHorizontal: espacio.l, paddingBottom: ALTO_BOTON_CURIE + espacio.xxxl + bottom }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={tirando} onRefresh={refrescar} tintColor={colores.marino} colors={[colores.marino]} />}
      >
        <AvisoSinConexion texto={sinConexion && datos ? error : null} />
        {cargando && !datos ? (
          <Cargando />
        ) : !fechas.length ? (
          <EstadoVacio
            icono="school-outline"
            titulo={error ? 'No pudimos cargar las fechas' : horario ? 'No quedan finales por rendir' : 'Todavía no hay fechas por materia'}
            texto={error ?? (horario
              ? `En el horario que publicó el CEQ no hay fechas de acá en adelante. Cuando publique uno nuevo, ${ENTERARSE}.`
              : `El período general de finales (por ejemplo, "2.º período") figura en el calendario de la facultad, pero acá van las fechas de cada materia. Cuando la Dirección Académica publique el horario de tu carrera, el CEQ lo carga y ${ENTERARSE}.`)}
            accion={error ? { texto: 'Reintentar', onPress: recargar } : undefined}
          />
        ) : (
          <>
            {!fijo && calendario}
            {!carrera && !tuyas.length ? (
              <Tarjeta>
                <EstadoVacio
                  icono="checkmark-done-outline"
                  titulo="No hay finales de tus materias"
                  texto="Mostramos las materias que estás cursando o que firmaste y te falta aprobar. Marcalas en Mi carrera, o mirá todos los finales en Toda la carrera."
                  accion={{ texto: 'Ver toda la carrera', onPress: () => cambiarParte(true) }}
                />
              </Tarjeta>
            ) : (
              <View onLayout={({ nativeEvent }) => { yLista.current = nativeEvent.layout.y; }}>
                <Cambia clave={dia ?? `nivel ${nivel ?? ''}`}>
                {dia && delDia ? (
                  <>
                    <View style={{ flexDirection: fontScale > LETRA_PARA_FIJAR ? 'column' : 'row', alignItems: fontScale > LETRA_PARA_FIJAR ? 'flex-start' : 'center', gap: espacio.s, marginBottom: espacio.s }}>
                      <Text ref={encabezado} style={[s.seccionTexto, SUBTITULO, fontScale > LETRA_PARA_FIJAR ? null : { flex: 1 }]} accessibilityRole="header">{conMayuscula(diaCompleto(dia))}</Text>
                      <Boton texto={carrera ? 'Ver por nivel' : 'Ver todos'} variante="suave" compacto onPress={() => setDia(null)} />
                    </View>
                    <ListaDelDia finales={delDia.finales} otros={delDia.otros} manejo={conMes} />
                    {delDia.finales.some((f) => !f.tuya) ? <Text style={s.filaDetalle}>{SOLO_LAS_TUYAS}</Text> : null}
                  </>
                ) : carrera ? (
                  <>
                    {/* Sin los niveles (lo guardado por una versión anterior) queda una sola lista. */}
                    {niveles.length > 1 && nivel != null ? (
                      <>
                        <SelectorNivel niveles={niveles} elegido={nivel} onElegir={setNivel} />
                        <Text style={[s.seccionTexto, SUBTITULO, { marginBottom: espacio.xs }]} accessibilityRole="header">{textoNivel(nivel)}</Text>
                      </>
                    ) : null}
                    <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>{!delNivel.length ? 'No quedan finales de este nivel.' : delNivel.every((f) => f.tuya) ? TOCA_LOS_QUE_RENDIS : SOLO_LAS_TUYAS}</Text>
                    {delNivel.length ? <ListaPorMateria finales={delNivel} manejo={conMes} /> : null}
                  </>
                ) : (
                  <>
                    <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>{TOCA_LOS_QUE_RENDIS}</Text>
                    <ListaPorMateria finales={tuyas} manejo={conMes} />
                    {otros.length ? (
                      <>
                        <Text style={[s.seccionTexto, SUBTITULO, { marginTop: espacio.m, marginBottom: espacio.s }]} accessibilityRole="header">También en tu agenda</Text>
                        <ListaDeOtros otros={otros} />
                      </>
                    ) : null}
                  </>
                )}
                </Cambia>
              </View>
            )}
            {horario?.pdf_path ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: espacio.s }}>
                <Boton texto="Ver PDF oficial" variante="fantasma" cargando={abriendoPdf} onPress={() => abrirPdf()} />
                <Boton texto="Descargar" etiquetaLector="Descargar el PDF oficial" variante="fantasma" deshabilitado={abriendoPdf} onPress={() => abrirPdf(true)} />
              </View>
            ) : null}
            <Text style={[s.filaDetalle, { textAlign: 'center', marginTop: espacio.m }]}>Las fechas pueden cambiar.</Text>
          </>
        )}
      </ScrollView>
      </Cambia>
    </Pantalla>
    {/* Fijo abajo, al lado de Curie. */}
    {aviso && (
      <View pointerEvents="box-none" style={{ position: 'absolute', left: espacio.l, right: espacio.l + 54 + espacio.m, bottom: bottom + espacio.m, alignItems: 'center' }}>
        {/* Tocarlo lo cierra: con la letra grande tapa parte de la lista. */}
        <Pressable accessible={false} onPress={() => setAviso(null)} style={{ width: '100%', maxWidth: 420, borderRadius: radio.l, borderWidth: 1, borderColor: colores.lineaSuave, backgroundColor: fondos.superficieBlanca, ...sombras.fuerte }}><Mensaje tipo={aviso.tipo} texto={aviso.texto} /></Pressable>
      </View>
    )}
    </View>
  );
}
