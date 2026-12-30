import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNotificacionesBloqueadas } from '../components/aviso-permiso';
import { CalendarioFinales, ListaFinales, type ManejoDeFinales } from '../components/elegir-finales';
import { AvisoSinConexion, BarraSuperior, Boton, Cargando, EstadoVacio, Mensaje, Pantalla, s, Segmentado, Seccion, Tarjeta } from '../components/ui';
import { useSesion } from '../context/SesionProvider';
import { useTema } from '../context/TemaProvider';
import { agregarFinalesAAgenda, anotarEnAgenda, cargarMisFinales, estaEnAgenda, urlPdfHorario, type FinalOficial } from '../datos/finales-oficiales';
import { usarDatos } from '../datos/usarDatos';
import { abrirArchivoPdf } from '../lib/abrir-pdf';
import { claveFinal, juntarAulas, otrosExamenes, textoCuandoAvisa, textoDelRecordatorio, yaPaso } from '../lib/elegir-finales';
import { textoError } from '../lib/errores';
import { textoLlamado } from '../lib/horario-finales';
import { pedirPermisoAlActivar } from '../lib/notificaciones';
import { colores, espacio, fondos, radio, sombras } from '../tema';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/agenda'));

/**
 * Fechas de finales que publicó el CEQ. Entra directo al calendario con tus
 * materias: tocás un día, marcás lo que vas a rendir y lo guardás en tu agenda.
 * La lista (tus materias o toda la carrera) está un paso más adentro.
 */
export default function FechasDeFinales() {
  useTema();
  const { perfil } = useSesion();
  const { datos, setDatos, cargando, error, refrescando, recargar, sinConexion } = usarDatos(
    () => cargarMisFinales(perfil?.carrera_id, perfil?.plan_id),
    [perfil?.carrera_id, perfil?.plan_id],
    { cache: perfil?.carrera_id ? `finales-oficiales:${perfil.carrera_id}` : null },
  );
  const [ver, setVer] = useState<'mias' | 'todas'>('mias');
  const [enLista, setEnLista] = useState(false);
  const [diaAbierto, setDiaAbierto] = useState<string | null>(null);
  const [elegidos, setElegidos] = useState<ReadonlySet<string>>(new Set());
  const [agregando, setAgregando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null);

  // Lo que ya pasó no se puede elegir: no se muestra.
  const fechas = useMemo(() => juntarAulas((datos?.fechas ?? []).filter((f) => !yaPaso(f))), [datos]);
  const tuyas = useMemo(() => fechas.filter((f) => f.tuya), [fechas]);
  const lista = ver === 'mias' ? tuyas : fechas;
  const porLlamado = useMemo(() => {
    const grupos = new Map<number, FinalOficial[]>();
    for (const f of lista) grupos.set(f.llamado, [...(grupos.get(f.llamado) ?? []), f]);
    return [...grupos.entries()].sort((a, b) => a[0] - b[0]);
  }, [lista]);
  const horario = datos?.horarios[0];

  const enAgenda = useCallback((f: FinalOficial) => Boolean(datos && estaEnAgenda(f, datos.enAgenda)), [datos]);
  const elegible = useCallback((f: FinalOficial) => f.tuya && !f.sinLlamados && !enAgenda(f), [enAgenda]);
  const alternar = useCallback((f: FinalOficial) => {
    setAviso(null);
    setElegidos((antes) => {
      const nuevos = new Set(antes);
      if (!nuevos.delete(claveFinal(f))) nuevos.add(claveFinal(f));
      return nuevos;
    });
  }, []);
  const manejo = useMemo<ManejoDeFinales>(() => ({
    elegible,
    alternar,
    estado: (f) => (enAgenda(f) ? 'en_agenda' : elegible(f) && elegidos.has(claveFinal(f)) ? 'elegido' : 'libre'),
  }), [elegible, alternar, enAgenda, elegidos]);
  const porAgregar = tuyas.filter((f) => manejo.estado(f) === 'elegido');
  const textoBoton = `Guardar ${porAgregar.length === 1 ? '1 final' : `${porAgregar.length} finales`}`;
  // También son días en que rendís los exámenes de la otra carrera y los cargados a mano. Una fecha que el CEQ ya cambió
  // no se marca: ese día no hay final. Lo guardado por una versión vieja no trae `examenes`.
  const cambiaron = new Set(tuyas.map((f) => f.cambio?.id));
  const otros = otrosExamenes((datos?.examenes ?? []).filter((e) => !cambiaron.has(e.id)), tuyas);

  // Sin el permiso del celular no se promete el aviso, como en Inicio.
  const celularBloquea = useNotificacionesBloqueadas();
  // Candado contra el doble toque: el estado de React se aplica recién en el próximo dibujo.
  const ocupado = useRef(false);
  const agregar = async () => {
    if (!datos || !porAgregar.length || ocupado.current) return;
    ocupado.current = true;
    setAgregando(true);
    setAviso(null);
    try {
      const guardado = await agregarFinalesAAgenda(porAgregar, datos.enAgenda);
      // Se marcan ya: si la recarga falla, no se pueden agregar dos veces.
      setDatos((d) => (d ? anotarEnAgenda(d, porAgregar) : d));
      setElegidos(new Set());
      const apagados = perfil?.notif_recordatorios === false;
      const permiso = apagados ? null : await pedirPermisoAlActivar().catch(() => 'error' as const);
      const recordatorio = textoDelRecordatorio(celularBloquea || permiso === 'sin_permiso', apagados, textoCuandoAvisa(guardado.nuevos, guardado.cambiados));
      setAviso({ tipo: 'exito', texto: `Listo: ${porAgregar.length === 1 ? 'tu final quedó' : 'tus finales quedaron'} en tu agenda. ${recordatorio}` });
      void recargar();
    } catch (e) {
      setAviso({ tipo: 'error', texto: textoError(e, 'No se pudieron guardar.') });
    } finally {
      ocupado.current = false;
      setAgregando(false);
    }
  };
  // El mensaje de éxito tapa un poco la lista: no se queda para siempre.
  useEffect(() => {
    if (aviso?.tipo !== 'exito') return;
    const t = setTimeout(() => setAviso(null), 8000);
    return () => clearTimeout(t);
  }, [aviso]);
  const { bottom } = useSafeAreaInsets();

  // Desde la lista, atrás vuelve al calendario (también el botón del celular).
  useFocusEffect(useCallback(() => {
    if (!enLista) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setEnLista(false); return true; });
    return () => sub.remove();
  }, [enLista]));

  const [abriendoPdf, setAbriendoPdf] = useState(false);
  const abrirPdf = async () => {
    if (abriendoPdf) return;
    setAbriendoPdf(true);
    try {
      const url = await urlPdfHorario(horario?.pdf_path ?? null);
      if (!url) throw new Error('No se pudo abrir el PDF. Probá de nuevo con internet.');
      await abrirArchivoPdf(url, horario?.titulo ?? 'Horario de finales');
    } catch (e) {
      setAviso({ tipo: 'error', texto: textoError(e, 'No se pudo abrir el PDF. Probá de nuevo con internet.') });
    } finally {
      setAbriendoPdf(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
    <Pantalla refrescando={refrescando} onRefrescar={recargar}>
      <BarraSuperior titulo={enLista ? 'Lista de finales' : 'Fechas de finales'} onVolver={enLista ? () => setEnLista(false) : volver} />
      <AvisoSinConexion texto={sinConexion && datos ? error : null} />
      {cargando && !datos ? (
        <Cargando />
      ) : !fechas.length ? (
        <EstadoVacio
          icono="school-outline"
          titulo={error ? 'No pudimos cargar las fechas' : 'Todavía no hay fechas por materia'}
          texto={error ?? 'El período general de finales (por ejemplo, "2.º período") figura en el calendario de la facultad, pero acá van las fechas de cada materia. Cuando la Dirección Académica publique el horario de tu carrera, el CEQ lo carga y te llega una notificación.'}
          accion={error ? { texto: 'Reintentar', onPress: recargar } : undefined}
        />
      ) : (
        <>
          {enLista ? (
            <>
              <Segmentado opciones={[{ valor: 'mias', texto: 'Mis materias' }, { valor: 'todas', texto: 'Toda la carrera' }]} valor={ver} onCambio={setVer} />
              {!lista.length && <Text style={s.filaDetalle}>No hay finales de tus materias.</Text>}
              {porLlamado.map(([llamado, filas]) => (
                <View key={llamado}>
                  <Seccion>{textoLlamado(llamado)}</Seccion>
                  <ListaFinales finales={filas} manejo={manejo} />
                </View>
              ))}
            </>
          ) : tuyas.length ? (
            <>
              <Text style={s.filaDetalle}>Tocá un día para elegir. En azul, los que vas a rendir.</Text>
              <CalendarioFinales finales={tuyas} otros={otros} manejo={manejo} abierto={diaAbierto} onAbrir={setDiaAbierto} />
              <Boton texto="Ver en lista" variante="suave" onPress={() => setEnLista(true)} />
            </>
          ) : (
            <Tarjeta>
              <EstadoVacio
                icono="checkmark-done-outline"
                titulo="No hay finales de tus materias"
                texto="Mostramos las materias que estás cursando o que firmaste y te falta aprobar. Marcalas en Mi carrera, o mirá toda la carrera."
                accion={{ texto: 'Ver toda la carrera', onPress: () => { setVer('todas'); setEnLista(true); } }}
              />
            </Tarjeta>
          )}
          {horario?.pdf_path ? <Boton texto="Ver PDF oficial" variante="fantasma" cargando={abriendoPdf} onPress={abrirPdf} /> : null}
          <Text style={[s.filaDetalle, { textAlign: 'center', marginTop: espacio.m }]}>Las fechas pueden cambiar.</Text>
          {porAgregar.length > 0 && <View style={{ height: 64 }} />}
        </>
      )}
    </Pantalla>
    {/* Fijo abajo, al lado de Curie: se ve cuántos van sin volver al principio de la lista. */}
    {(porAgregar.length > 0 || aviso) && (
      <View pointerEvents="box-none" style={{ position: 'absolute', left: espacio.l, right: espacio.l + 54 + espacio.m, bottom: bottom + espacio.m, alignItems: 'center' }}>
        <View style={{ width: '100%', maxWidth: 420 }}>
          {aviso && <View style={{ borderRadius: radio.l, borderWidth: 1, borderColor: colores.lineaSuave, backgroundColor: fondos.superficieBlanca, marginBottom: porAgregar.length ? espacio.s : 0, ...sombras.fuerte }}><Mensaje tipo={aviso.tipo} texto={aviso.texto} /></View>}
          {porAgregar.length > 0 && (
            <Boton texto={textoBoton} etiquetaLector={`${textoBoton} en mi agenda`} onPress={agregar} cargando={agregando} estilo={{ marginTop: 0, minHeight: 54, ...sombras.fuerte }} />
          )}
        </View>
      </View>
    )}
    </View>
  );
}
