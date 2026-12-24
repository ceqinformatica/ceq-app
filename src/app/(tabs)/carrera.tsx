import { textoApp } from '../../lib/ajustes-app';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentRef } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { animarCambio } from '../../components/movimiento';
import { FichaMateria, nombreNivel, nota, type EstadoVisual } from '../../components/academico';
import { useDisposicion } from '../../components/disposicion';
import { AnilloProgreso, BarraProgreso } from '../../components/graficos';
import { Diagrama } from '../../components/Diagrama';
import { TutorialDiagrama } from '../../components/TutorialDiagrama';
import { marcarTutorialVisto, tutorialVisto } from '../../lib/tutorial-diagrama';
import { Boton, BotonIcono, CabeceraMarca, Campo, Cargando, Chip, EstadoVacio, Fila, Mensaje, Pantalla, s, Segmentado, Tarjeta } from '../../components/ui';
import { useHuecoBarraPestanas } from '../../components/BarraPestanas';
import { useSesion } from '../../context/SesionProvider';
import { cargarMalla, deshacerCursando, guardarEstadosEnBloque, marcarCursandoEnBloque, type CambioEstado, type CursandoMarcada } from '../../datos/academico';
import { usarDatos } from '../../datos/usarDatos';
import { promedios } from '../../lib/finales';
import { aprobadasConCorrelativasPendientes, calcularProgreso, materiasContadas, elegiblesParaCursar, requisitosFaltantes, textoCorrelativasPendientes } from '../../lib/progreso';
import { colores, crearEstilos, espacio, fondos, fuentes, radio, sombras } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { textoError } from '../../lib/errores';

type Filtro = 'todas' | 'disponibles' | 'cursando' | 'firmadas' | 'aprobadas' | 'optativas';
const FILTROS: { valor: Filtro; texto: string }[] = [
  { valor: 'todas', texto: 'Todas' },
  { valor: 'disponibles', texto: 'Puedo cursar' },
  { valor: 'cursando', texto: 'Cursando' },
  { valor: 'firmadas', texto: 'Con firma' },
  { valor: 'aprobadas', texto: 'Aprobadas' },
  { valor: 'optativas', texto: 'Optativas' },
];

/** Las optativas van en su propio bloque, al final, aunque la malla las ubique en un nivel. */
const OPTATIVAS = 0;

export default function Carrera() {
  useTema();
  // Materias por fila: 2 en el celular, 3 o 4 en tablet.
  const { dosColumnas, barraLateral } = useDisposicion();
  const porFila = barraLateral ? 3 : dosColumnas ? 2 : 1;
  const { perfil } = useSesion();
  const planId = perfil?.plan_id ?? '';
  const { datos: malla, cargando, error, refrescando, recargar, setDatos, sinConexion } = usarDatos(() => cargarMalla(planId, perfil?.carrera_id), [planId, perfil?.carrera_id], { cache: `malla:${planId}` });
  /** 'materias' = la lista de siempre; 'diagrama' = lienzo con las correlativas. */
  const [modo, setModoBase] = useState<'materias' | 'diagrama'>('materias');
  const [gestion, setGestion] = useState(false);
  const [buscar, setBuscar] = useState(false);
  const [tutorial, setTutorial] = useState(false);
  // Alto real de la barra de "Marcar las que curso" (crece con la letra grande): se deja ese hueco al final de la lista.
  const [altoBarraSeleccion, setAltoBarraSeleccion] = useState(72);
  /** Cambia entre la lista y el diagrama; la primera vez de cada sesión que se abre el diagrama sale el tutorial. */
  const setModo = (m: 'materias' | 'diagrama') => {
    setModoBase(m);
    if (m === 'diagrama') setSeleccion(null);
    if (m === 'diagrama' && !tutorialVisto()) {
      marcarTutorialVisto();
      setTutorial(true);
    }
  };
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [busqueda, setBusqueda] = useState('');
  /** null = modo normal; un Set = modo "Marcar varias" con las materias elegidas. */
  const [seleccion, setSeleccion] = useState<Set<string> | null>(null);
  const hueco = useHuecoBarraPestanas();
  /** Qué se marca en el modo selección: las aprobadas o las que se cursan ahora. */
  const [objetivo, setObjetivo] = useState<'aprobadas' | 'cursando'>('aprobadas');
  // El botón Atrás del celular cancela "Marcar varias" en vez de cambiar de pestaña.
  const eligiendo = seleccion != null;
  useFocusEffect(
    useCallback(() => {
      if (!eligiendo) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        setSeleccion(null);
        return true;
      });
      return () => sub.remove();
    }, [eligiendo]),
  );
  const [guardando, setGuardando] = useState(false);
  // Desde Inicio ("Mis materias") se llega directo al listado por nivel, sin pasar por el resumen.
  const { ver, marcar } = useLocalSearchParams<{ ver?: string; marcar?: string }>();
  const refScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const refMaterias = useRef<ComponentRef<typeof Text>>(null);
  const hayMalla = malla != null;
  useEffect(() => {
    if (ver !== 'materias' || !hayMalla) return;
    setModoBase('materias');
    const t = setTimeout(() => {
      try {
        const interno = refScroll.current?.getInnerViewRef();
        refMaterias.current?.measureLayout(interno as never, (_x, y) => refScroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: true }), () => {});
      } catch {
        // Sin poder medir, se queda arriba: el listado sigue a un desplazamiento de distancia.
      }
      router.setParams({ ver: undefined });
    }, 350);
    return () => clearTimeout(t);
  }, [ver, hayMalla]);
  const [aviso, setAviso] = useState<{ texto: string; correlativas?: string | null; deshacer?: CambioEstado[]; deshacerCursando?: CursandoMarcada[]; error?: boolean } | null>(null);
  // Desde Firma vacía ("Marcar las que curso") o desde los primeros pasos de
  // Inicio se llega con el modo ya abierto.
  useEffect(() => {
    if ((marcar !== 'cursando' && marcar !== 'aprobadas') || !hayMalla) return;
    setModoBase('materias');
    setFiltro('todas');
    setAviso(null);
    setObjetivo(marcar);
    setSeleccion(new Set());
    router.setParams({ marcar: undefined });
  }, [marcar, hayMalla]);

  // Al salir de la pestaña se descarta el "Deshacer": si después se cambia una
  // materia a mano, deshacer pisaría ese cambio.
  useFocusEffect(
    useCallback(() => () => {
      setAviso(null);
      setSeleccion(null);
    }, []),
  );

  const aprobada = (id: string) => malla?.estados.get(id)?.estado === 'aprobada';
  const elegibles = (filtroM: (m: { semestre: number; grupo_optativa_id: string | null }) => boolean) =>
    (malla?.materiasDb ?? []).filter((m) => !aprobada(m.id) && filtroM(m)).map((m) => m.id);

  /** Para "cursando": sin estado y con las correlativas cumplidas. */
  const paraCursar = useMemo(
    () => new Set(malla ? elegiblesParaCursar(malla.materiasDb.map((m) => m.id), malla.prerrequisitos, malla.estados) : []),
    [malla],
  );
  /** Si la materia se puede tocar en el modo selección actual. */
  const seleccionable = (id: string) => (objetivo === 'cursando' ? paraCursar.has(id) : !aprobada(id));

  const empezarSeleccion = (que: 'aprobadas' | 'cursando' = 'aprobadas') => {
    setFiltro('todas');
    setAviso(null);
    setObjetivo(que);
    setSeleccion(new Set());
  };
  const alternar = (id: string) =>
    setSeleccion((sel) => {
      if (!sel) return sel;
      const n = new Set(sel);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  /** Obligatorias de los niveles 1 a N (las optativas se eligen una por una). */
  const hastaNivel = (n: number) => setSeleccion((sel) => new Set([...(sel ?? []), ...elegibles((m) => m.semestre <= n && !m.grupo_optativa_id)]));
  /** Niveles con obligatorias, en orden. */
  const niveles = useMemo(
    () => [...new Set((malla?.materiasDb ?? []).filter((m) => !m.grupo_optativa_id).map((m) => m.semestre))].sort((a, b) => a - b),
    [malla],
  );
  /** Hasta qué nivel están todas las obligatorias aprobadas o elegidas (0 = ninguno). */
  const nivelCompleto = useMemo(() => {
    if (!seleccion || !malla) return 0;
    // El último nivel completo en el que elegiste algo ahora: los niveles que
    // ya estaban aprobados de antes no cuentan solos.
    let ultimo = 0;
    for (const n of niveles) {
      const delNivel = malla.materiasDb.filter((m) => m.semestre === n && !m.grupo_optativa_id);
      if (!delNivel.every((m) => aprobada(m.id) || seleccion.has(m.id))) break;
      if (delNivel.some((m) => seleccion.has(m.id))) ultimo = n;
    }
    return ultimo;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seleccion, malla, niveles]);
  /** Saca de la selección las obligatorias desde el nivel n en adelante. */
  const quitarDesdeNivel = (n: number) =>
    setSeleccion((sel) => {
      if (!sel) return sel;
      const quitar = new Set(elegibles((m) => m.semestre >= n && !m.grupo_optativa_id));
      return new Set([...sel].filter((id) => !quitar.has(id)));
    });
  const semestreCompleto = (sem: number) => {
    const ids = elegibles((m) => m.semestre === sem && !m.grupo_optativa_id);
    setSeleccion((sel) => {
      const n = new Set(sel ?? []);
      const todas = ids.length > 0 && ids.every((id) => n.has(id));
      ids.forEach((id) => (todas ? n.delete(id) : n.add(id)));
      return n;
    });
  };

  /** Aplica cambios a la malla en pantalla sin volver a cargar. */
  const aplicar = (cambios: CambioEstado[]) => {
    setDatos((actual) => {
      if (!actual) return actual;
      const estados = new Map(actual.estados);
      for (const c of cambios) {
        if (c.estado === 'pendiente') estados.delete(c.materiaId);
        else estados.set(c.materiaId, { estado: c.estado, notaFinal: c.notaFinal });
      }
      return { ...actual, estados };
    });
  };

  const marcarAprobadas = async () => {
    if (!malla || !seleccion?.size) return;
    const ids = [...seleccion];
    const previos: CambioEstado[] = ids.map((id) => {
      const e = malla.estados.get(id);
      return { materiaId: id, estado: e?.estadoGuardado ?? e?.estado ?? 'pendiente', notaFinal: e?.notaFinal ?? null };
    });
    const cambios: CambioEstado[] = ids.map((id) => ({ materiaId: id, estado: 'aprobada', notaFinal: null }));
    setGuardando(true);
    try {
      await guardarEstadosEnBloque(cambios);
      aplicar(cambios);
      setSeleccion(null);
      // No se bloquea (el EALU manda), pero se avisa si alguna tiene correlativas sin aprobar.
      const nuevas = new Set(ids);
      const pendientes = aprobadasConCorrelativasPendientes(ids, malla.prerrequisitos, (id) => (nuevas.has(id) ? 'aprobada' : malla.estados.get(id)?.estado));
      const nombre = new Map(malla.materiasDb.map((m) => [m.id, m.nombre]));
      setAviso({
        texto: `Marcaste ${ids.length} ${ids.length === 1 ? 'materia' : 'materias'} como aprobadas. La nota la podés cargar después en cada una.`,
        correlativas: textoCorrelativasPendientes(pendientes.map((id) => nombre.get(id) ?? 'Una materia')),
        deshacer: previos,
      });
    } catch (e) {
      setAviso({ texto: textoError(e, 'No se pudo guardar.'), error: true });
    } finally {
      setGuardando(false);
    }
  };

  const marcarCursando = async () => {
    if (!malla || !seleccion?.size) return;
    const ids = [...seleccion].filter((id) => paraCursar.has(id));
    setGuardando(true);
    try {
      // Solo cambian las que no tenían estado (o estaban en "pendiente"); las demás no se tocan.
      const hechas = await marcarCursandoEnBloque(ids);
      aplicar(hechas.map((h) => ({ materiaId: h.materiaId, estado: 'cursando', notaFinal: null })));
      setSeleccion(null);
      const n = hechas.length;
      const sinTocar = ids.length - n;
      setAviso({
        texto: n
          ? `Marcaste ${n} ${n === 1 ? 'materia' : 'materias'} como cursando. Ya las ves en Firma y en la Agenda.${sinTocar ? ` ${sinTocar === 1 ? 'Otra ya tenía' : `Otras ${sinTocar} ya tenían`} estado y no se tocaron.` : ''}`
          : 'No se marcó ninguna: esas materias ya tenían estado cargado, quizá desde otro equipo. Actualizá la pantalla para verlo.',
        deshacerCursando: n ? hechas : undefined,
      });
    } catch (e) {
      setAviso({ texto: textoError(e, 'No se pudo guardar.'), error: true });
    } finally {
      setGuardando(false);
    }
  };

  const deshacerMarcadas = async (hechas: CursandoMarcada[]) => {
    setGuardando(true);
    try {
      await deshacerCursando(hechas);
      aplicar(hechas.map((h) => ({ materiaId: h.materiaId, estado: 'pendiente', notaFinal: null })));
      setAviso({ texto: 'Listo, volvió todo como estaba.' });
    } catch (e) {
      setAviso({ texto: textoError(e, 'No se pudo deshacer.'), error: true });
    } finally {
      setGuardando(false);
    }
  };

  const deshacer = async (previos: CambioEstado[]) => {
    setGuardando(true);
    try {
      await guardarEstadosEnBloque(previos);
      aplicar(previos);
      setAviso({ texto: 'Listo, volvió todo como estaba.' });
    } catch (e) {
      setAviso({ texto: textoError(e, 'No se pudo deshacer.'), error: true });
    } finally {
      setGuardando(false);
    }
  };

  const vista = useMemo(() => {
    if (!malla) return null;
    const progreso = calcularProgreso(malla.materias, malla.grupos, malla.estados, malla.unidad);
    // Un solo promedio general: todas las notas de final, con los aplazos (1) incluidos.
    const prom = promedios(malla.materias, malla.estados, malla.intentos);
    const promedio = prom.conAplazos;
    const cursando = malla.materias.filter((m) => malla.estados.get(m.id)?.estado === 'cursando').length;
    const estadoDe = (id: string): { estado: EstadoVisual; faltan: number } => {
      const e = malla.estados.get(id)?.estado ?? 'pendiente';
      if (e !== 'pendiente') return { estado: e, faltan: 0 };
      const faltan = requisitosFaltantes(id, malla.prerrequisitos, malla.estados).length;
      return { estado: faltan ? 'bloqueada' : 'pendiente', faltan };
    };
    const semestres = new Map<number, typeof malla.materiasDb>();
    const buscado = normalizar(busqueda.trim());
    for (const m of malla.materiasDb) {
      if (buscado && !normalizar(m.nombre).includes(buscado) && !normalizar(m.codigo ?? '').includes(buscado)) continue;
      const { estado } = estadoDe(m.id);
      const optativa = m.grupo_optativa_id != null;
      const pasa =
        filtro === 'todas' ||
        (filtro === 'optativas' && optativa) ||
        (filtro === 'disponibles' && estado === 'pendiente') ||
        (filtro === 'cursando' && estado === 'cursando') ||
        (filtro === 'firmadas' && estado === 'firmada') ||
        (filtro === 'aprobadas' && estado === 'aprobada');
      if (!pasa) continue;
      const clave = optativa ? OPTATIVAS : m.semestre;
      semestres.set(clave, [...(semestres.get(clave) ?? []), m]);
    }
    // Niveles en orden y las optativas al final.
    const orden = (n: number) => (n === OPTATIVAS ? Infinity : n);
    return { progreso, promedio, prom, cursando, estadoDe, semestres: [...semestres.entries()].sort((a, b) => orden(a[0]) - orden(b[0])) };
  }, [malla, filtro, busqueda]);

  const sub = [malla?.carrera, malla?.plan?.nombre].filter(Boolean).join(' · ') || 'Tu malla y tu avance';

  return (
    <View style={{ flex: 1, backgroundColor: fondos.fondo }}>
    <Pantalla refScroll={refScroll} scroll={modo !== 'diagrama'} estilo={modo === 'diagrama' ? { flex: 1, paddingBottom: espacio.s } : undefined} cabecera={<CabeceraMarca titulo={textoApp('carrera.titulo')} sub={sub} derecha={<BotonIcono icono="stats-chart" etiqueta="Promedio y estadísticas" plano onPress={() => router.push('/estadisticas')} />} sinConexion={sinConexion && malla ? error : null} />} refrescando={refrescando} onRefrescar={recargar}>
      {cargando && !malla ? (
        <Tarjeta estilo={{ marginTop: -espacio.xxl }}><Cargando texto="Cargando tu malla…" /></Tarjeta>
      ) : error && !malla ? (
        <Tarjeta estilo={{ marginTop: -espacio.xxl }}>
          <EstadoVacio icono="cloud-offline-outline" titulo="No pudimos cargar tu malla" texto={error} accion={{ texto: 'Reintentar', onPress: recargar }} />
        </Tarjeta>
      ) : malla && vista && malla.materias.length === 0 ? (
        <Tarjeta estilo={{ marginTop: -espacio.xxl }}>
          <EstadoVacio icono="construct-outline" titulo="Malla en preparación" texto="El CEQ todavía está cargando las materias de tu plan. Volvé a mirar pronto." />
        </Tarjeta>
      ) : malla && vista && modo === 'diagrama' ? (
        <>
          <Segmentado
            estilo={{ marginTop: -espacio.xxl, marginBottom: espacio.m }}
            opciones={[{ valor: 'materias', texto: 'Materias' }, { valor: 'diagrama', texto: 'Diagrama' }]}
            valor={modo}
            onCambio={setModo}
          />
          <Diagrama malla={malla} onAbrir={(id) => router.push(`/materia/${id}`)} onAyuda={() => setTutorial(true)} />
        </>
      ) : malla && vista ? (
        <>
          <Segmentado
            estilo={{ marginTop: -espacio.xxl }}
            opciones={[{ valor: 'materias', texto: 'Materias' }, { valor: 'diagrama', texto: 'Diagrama' }]}
            valor={modo}
            onCambio={setModo}
          />
          <Tarjeta onPress={() => router.push('/estadisticas')} etiqueta={`Ver promedio y estadísticas. ${vista.progreso.porcentaje} por ciento. Obligatorias ${vista.progreso.obligatoriasAprobadas} de ${vista.progreso.obligatoriasTotales}${vista.progreso.optativas.length ? `. Optativas ${vista.progreso.optativas.reduce((t, o) => t + Math.min(o.aprobadas, o.exigidas), 0)} de ${vista.progreso.optativas.reduce((t, o) => t + o.exigidas, 0)}` : ""}`}>
            <View style={{flexDirection:'row',alignItems:'center',gap:16}}>
              <AnilloProgreso porcentaje={vista.progreso.porcentaje} tamano={86} grosor={8}/>
              <View style={{flex:1,gap:6}}>
                <Text style={s.filaDetalle}>Promedio con aplazos</Text>
                <Text style={{fontFamily:fuentes.bold,fontSize:32,color:colores.texto,letterSpacing:-1}}>{nota(vista.promedio)}</Text>
                <Text style={s.filaDetalle}>{materiasContadas(vista.progreso).aprobadas}/{materiasContadas(vista.progreso).total} materias aprobadas · {vista.cursando} en curso</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colores.marino}/>
            </View>
            {vista.progreso.optativas.length > 0 && (() => {
              const exigidas = vista.progreso.optativas.reduce((t, o) => t + o.exigidas, 0);
              const hechas = vista.progreso.optativas.reduce((t, o) => t + Math.min(o.aprobadas, o.exigidas), 0);
              return (
                <View style={est.resumenAparte} importantForAccessibility="no-hide-descendants" accessibilityLabel={`Obligatorias ${vista.progreso.obligatoriasAprobadas} de ${vista.progreso.obligatoriasTotales}. Optativas ${hechas} de ${exigidas}. El porcentaje suma las obligatorias y las optativas que exige tu plan.`}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: espacio.l }}>
                    <Text style={est.resumenAparteTexto}>Obligatorias <Text style={est.resumenAparteDato}>{vista.progreso.obligatoriasAprobadas} de {vista.progreso.obligatoriasTotales}</Text></Text>
                    <Text style={est.resumenAparteTexto}>Optativas <Text style={est.resumenAparteDato}>{hechas} de {exigidas}</Text></Text>
                  </View>
                  <Text style={est.resumenAparteNota}>El porcentaje suma las obligatorias y las optativas que exige tu plan.</Text>
                </View>
              );
            })()}
          </Tarjeta>

          {gestion && vista.progreso.optativas.length > 0 && (
            <Tarjeta variante="celeste">
              {vista.progreso.optativas.map((o) => (
                <View key={o.grupo.id} style={{ gap: 6 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={[s.filaTitulo, { color: colores.marino }]}>{o.grupo.nombre}</Text>
                    <Text style={s.filaDetalle}>{Math.min(o.aprobadas, o.exigidas)} de {o.exigidas}</Text>
                  </View>
                  <BarraProgreso valor={(Math.min(o.aprobadas, o.exigidas) / Math.max(1, o.exigidas)) * 100} fondo={fondos.superficieBlanca} />
                </View>
              ))}
            </Tarjeta>
          )}

          {aviso && (
            <Tarjeta variante="celeste" estilo={aviso.error ? { backgroundColor: fondos.rojoFondo } : undefined}>
              <View style={{ flexDirection: 'row', gap: espacio.s, alignItems: 'flex-start' }}>
                <Ionicons name={aviso.error ? 'alert-circle' : 'checkmark-circle'} size={20} color={aviso.error ? colores.rojo : colores.verde} />
                <Text style={[s.cuerpo, { flex: 1, fontSize: 14 }]} accessibilityLiveRegion="polite">{aviso.texto}</Text>
              </View>
              {aviso.correlativas && (
                <View style={{ flexDirection: 'row', gap: espacio.s, alignItems: 'flex-start', marginTop: espacio.s }}>
                  <Ionicons name="information-circle" size={20} color={colores.marino} />
                  <Text style={[s.cuerpo, { flex: 1, fontSize: 14 }]} accessibilityLiveRegion="polite">{aviso.correlativas}</Text>
                </View>
              )}
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: espacio.s, marginTop: espacio.s }}>
                {aviso.deshacer && <Boton texto="Deshacer" variante="fantasma" compacto icono="arrow-undo" cargando={guardando} onPress={() => deshacer(aviso.deshacer!)} />}
                {aviso.deshacerCursando && <Boton texto="Deshacer" variante="fantasma" compacto icono="arrow-undo" cargando={guardando} onPress={() => deshacerMarcadas(aviso.deshacerCursando!)} />}
                <Boton texto="Cerrar" variante="fantasma" compacto onPress={() => setAviso(null)} />
              </View>
            </Tarjeta>
          )}

          {seleccion && objetivo === 'cursando' ? (
            <Tarjeta>
              <Text style={[s.filaTitulo, { color: colores.marino }]}>Marcá las que estás cursando</Text>
              <Text style={[s.filaDetalle, { marginTop: 2 }]}>
                {paraCursar.size
                  ? 'Tocá cada materia que cursás este semestre. Solo se pueden elegir las que todavía no tienen estado y tienen sus correlativas cumplidas.'
                  : 'No hay materias para elegir: las que te faltan tienen correlativas que todavía no cumplís. Si ya aprobaste o firmaste materias, marcalas primero.'}
              </Text>
              <Text style={[s.filaDetalle, { marginTop: espacio.s }]} accessibilityLiveRegion="polite">
                {seleccion.size ? `${seleccion.size} ${seleccion.size === 1 ? 'materia elegida' : 'materias elegidas'}.` : 'Todavía no elegiste ninguna.'}
              </Text>
              {!paraCursar.size && <Boton texto="Marcar varias aprobadas" variante="secundario" compacto icono="checkbox-outline" onPress={() => empezarSeleccion('aprobadas')} estilo={{ marginTop: espacio.m }} />}
            </Tarjeta>
          ) : seleccion ? (
            <Tarjeta>
              <Text style={[s.filaTitulo, { color: colores.marino }]}>Marcá las que ya aprobaste</Text>
              <Text style={[s.filaDetalle, { marginTop: 2, marginBottom: espacio.m }]}>
                Tocá cada materia, o elegí hasta qué nivel aprobaste todo. Las optativas se eligen una por una.
              </Text>
              <Text style={[s.etiqueta, { marginBottom: espacio.s }]}>Aprobé todo hasta el nivel</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s }}>
                {niveles.map((n) => {
                  const elegido = n <= nivelCompleto;
                  return (
                    <Chip
                      key={n}
                      texto={`${n}º`}
                      icono={elegido ? 'checkmark' : undefined}
                      elegido={elegido}
                      onPress={() => (elegido ? quitarDesdeNivel(n) : hastaNivel(n))}
                    />
                  );
                })}
              </View>
              <Text style={[s.filaDetalle, { marginTop: espacio.s }]} accessibilityLiveRegion="polite">
                {seleccion.size
                  ? `${nivelCompleto > 0 ? `Todo hasta ${nivelCompleto}º nivel. ` : ''}${seleccion.size} ${seleccion.size === 1 ? 'materia elegida' : 'materias elegidas'}.${nivelCompleto > 0 ? ' Tocá un nivel marcado para sacarlo.' : ''}`
                  : 'Todavía no elegiste ninguna.'}
              </Text>
            </Tarjeta>
          ) : (
            <>
              <View style={{flexDirection:'row',gap:10,marginBottom:6}}>
                <Boton texto="Importar EALU" compacto variante="suave" icono="download-outline" estilo={{flex:1}} onPress={()=>router.push('/extracto')}/>
                <Boton texto={gestion?'Listo':'Gestionar'} compacto variante="suave" icono="options-outline" estilo={{flex:1}} onPress={()=>{animarCambio();setGestion(v=>!v);}}/>
              </View>
              {gestion && <Tarjeta estilo={{ paddingVertical: espacio.xs, marginTop:8 }}>
                {/* Mismo orden que el recorrido y los primeros pasos de Inicio: sin aprobadas cargadas, "las que curso" casi no deja elegir nada (IDIOTA D). */}

                <Fila simple icono="checkbox-outline" titulo="Marcar varias aprobadas" onPress={() => empezarSeleccion('aprobadas')} />
                <Fila simple icono="book-outline" titulo="Marcar las que curso" onPress={() => empezarSeleccion('cursando')} ultima />
              </Tarjeta>}
              <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
              <Text ref={refMaterias} style={est.misMaterias} accessibilityRole="header">Mis materias</Text>
              <Pressable accessibilityRole="button" onPress={()=>{if(buscar){setBusqueda('');setFiltro('todas')}setBuscar(v=>!v)}} style={{flexDirection:'row',gap:6,paddingVertical:12,alignItems:'center'}}>
                <Ionicons name={buscar?'close':'search'} size={18} color={colores.marino}/><Text style={{fontFamily:fuentes.semibold,color:colores.marino}}>{buscar?'Limpiar':'Buscar'}</Text>
              </Pressable></View>
              {buscar && <><Campo
                etiqueta="Buscar materia"
                placeholder="Nombre de la materia"
                value={busqueda}
                onChangeText={setBusqueda}
                autoCorrect={false}
                returnKeyType="search"
                limpiable
              />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.s }}>
                {FILTROS.map((f) => (
                  <Chip key={f.valor} texto={f.texto} elegido={filtro === f.valor} onPress={() => setFiltro(f.valor)} />
                ))}
              </View></>}
            </>
          )}
          {error && !sinConexion && <Mensaje texto={error} />}

          {vista.semestres.length === 0 && (
            <EstadoVacio icono="filter-outline" titulo="Nada por acá" texto={busqueda.trim() ? 'Ninguna materia coincide con la búsqueda.' : 'No hay materias con este filtro.'} />
          )}

          {vista.semestres.map(([sem, materias]) => {
            const aprobadas = materias.filter((m) => malla.estados.get(m.id)?.estado === 'aprobada').length;
            const obligSem = materias.filter((m) => !m.grupo_optativa_id && !aprobada(m.id)).map((m) => m.id);
            const semCompleto = obligSem.length > 0 && obligSem.every((id) => seleccion?.has(id));
            const filas: (typeof materias)[] = [];
            for (let i = 0; i < materias.length; i += porFila) filas.push(materias.slice(i, i + porFila));
            return (
              <View key={sem} style={{ marginBottom: espacio.s }}>
                <View style={est.semestre}>
                  <Text style={est.semestreTitulo} accessibilityRole="header" accessibilityLabel={`${sem === OPTATIVAS ? 'Optativas' : nombreNivel(sem)}, ${aprobadas} de ${materias.length} aprobadas`}>
                    {sem === OPTATIVAS ? 'Optativas' : nombreNivel(sem)}
                  </Text>
                  <View style={est.semestreLinea} />
                  <Text style={s.filaDetalle}>{aprobadas} de {materias.length}</Text>
                  {seleccion && objetivo === 'aprobadas' && obligSem.length > 0 ? (
                    <Boton texto={semCompleto ? 'Quitar' : 'Todo el nivel'} icono={semCompleto ? 'close' : 'checkmark-done'} variante="suave" compacto onPress={() => semestreCompleto(sem)} />
                  ) : null}
                </View>
                <View style={{borderRadius:20,backgroundColor:fondos.superficieBlanca,overflow:'hidden'}}>
                {filas.map((fila, i) => (
                  <View key={i} style={{ flexDirection: 'row', borderBottomWidth:i === filas.length - 1?0:StyleSheet.hairlineWidth,borderBottomColor:colores.lineaSuave }}>
                    {fila.map((m, j) => {
                      const { estado, faltan } = vista.estadoDe(m.id);
                      return (
                        <View key={m.id} style={{ flex: 1, minWidth: 0 }}>
                        <FichaMateria
                          retraso={Math.min(i * porFila + j, 8) * 45}
                          separador={j > 0}
                          nombre={m.nombre}
                          codigo={m.grupo_optativa_id ? `${m.semestre}º NIVEL` : m.codigo}
                          estado={estado}
                          faltan={faltan}
                          notaFinal={malla.estados.get(m.id)?.notaFinal}
                          seleccionada={seleccion && seleccionable(m.id) ? seleccion.has(m.id) : undefined}
                          onPress={() => (seleccion ? seleccionable(m.id) && alternar(m.id) : router.push(`/materia/${m.id}`))}
                        />
                        </View>
                      );
                    })}
                    {/* Huecos del mismo ancho que una ficha: la última fila no se estira. */}
                    {Array.from({ length: porFila - fila.length }, (_, k) => <View key={`v${k}`} style={{ flex: 1, minWidth: 0 }} />)}
                  </View>
                ))}</View>
              </View>
            );
          })}
          {seleccion && <View style={{ height: altoBarraSeleccion + espacio.l * 2 }} />}
        </>
      ) : null}
    </Pantalla>

      <TutorialDiagrama visible={tutorial} onCerrar={() => setTutorial(false)} />

      {seleccion && (
        <View style={[est.barra, hueco > 0 && { bottom: hueco + espacio.s }]} onLayout={(e) => setAltoBarraSeleccion(Math.ceil(e.nativeEvent.layout.height))}>
          <Boton texto="Cancelar" variante="suave" compacto onPress={() => setSeleccion(null)} estilo={est.cancelar} />
          <Boton
            texto={seleccion.size ? `Marcar ${seleccion.size} ${objetivo === 'cursando' ? 'cursando' : 'aprobadas'}` : 'Elegí materias'}
            variante="claro"
            icono="checkmark-done"
            compacto
            cargando={guardando}
            deshabilitado={!seleccion.size}
            onPress={objetivo === 'cursando' ? marcarCursando : marcarAprobadas}
            estilo={{ flex: 1 }}
          />
        </View>
      )}
    </View>
  );
}

const normalizar = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const est = crearEstilos(() => ({
  resumenAparte: { marginTop: espacio.m, paddingTop: espacio.m, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colores.lineaSuave, gap: 4 },
  resumenAparteTexto: { fontFamily: fuentes.medium, fontSize: 13, color: colores.textoSuave },
  resumenAparteDato: { fontFamily: fuentes.bold, color: colores.texto },
  resumenAparteNota: { fontFamily: fuentes.regular, fontSize: 12, color: colores.textoSuave },
  misMaterias: { fontFamily: fuentes.bold, fontSize: 20, color: colores.texto, marginTop: espacio.l, marginBottom: espacio.s },
  semestre: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, marginTop: espacio.l, marginBottom: espacio.s },
  semestreTitulo: { fontFamily: fuentes.bold, fontSize: 18, color: colores.texto },
  semestreLinea: { flex: 1, height: StyleSheet.hairlineWidth * 2, backgroundColor: colores.linea },
  barra: {
    position: 'absolute', left: espacio.l, right: espacio.l, bottom: espacio.l, flexDirection: 'row', alignItems: 'center', gap: espacio.m,
    backgroundColor: fondos.marino, borderRadius: radio.l, padding: espacio.s, paddingLeft: espacio.l, ...sombras.fuerte,
  },
  cancelar: { paddingVertical: espacio.s },
  verEstadisticas: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espacio.s, marginTop: espacio.m, minHeight: 40, paddingHorizontal: espacio.l, borderRadius: radio.pill, backgroundColor: fondos.cielo },
  verEstadisticasTexto: { fontFamily: fuentes.semibold, fontSize: 15, letterSpacing: -0.15, color: colores.marino },
}));
