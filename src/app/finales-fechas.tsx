import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNotificacionesBloqueadas } from '../components/aviso-permiso';
import { CalendarioFinales, ListaFinales, PlanDeFinales, type ExamenDelPlan, type ManejoDeFinales } from '../components/elegir-finales';
import { AvisoSinConexion, BarraSuperior, Boton, Cargando, EstadoVacio, Mensaje, Pantalla, s, Segmentado, Seccion, Tarjeta } from '../components/ui';
import { useSesion } from '../context/SesionProvider';
import { useTema } from '../context/TemaProvider';
import { agregarFinalesAAgenda, anotarEnAgenda, cargarMisFinales, estaEnAgenda, repartir, urlPdfHorario, type FinalOficial } from '../datos/finales-oficiales';
import { usarDatos } from '../datos/usarDatos';
import { abrirArchivoPdf } from '../lib/abrir-pdf';
import { armarPlan, claveFinal, otrosExamenes, sinRepetir, textoAgregados, textoBotonAgregar, textoDelRecordatorio, yaPaso } from '../lib/elegir-finales';
import { textoError } from '../lib/errores';
import { textoLlamado } from '../lib/horario-finales';
import { pedirPermisoAlActivar } from '../lib/notificaciones';
import { colores, espacio, fondos, radio, sombras } from '../tema';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/agenda'));

/**
 * Fechas de finales que publicó el CEQ, con las materias que te faltan primero.
 * Se eligen de a uno los que vas a rendir, en la lista o en el calendario, y se
 * ve cuántos días hay entre uno y otro antes de agregarlos a la agenda.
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
  const [vista, setVista] = useState<'lista' | 'calendario'>('lista');
  const [diaAbierto, setDiaAbierto] = useState<string | null>(null);
  const [elegidos, setElegidos] = useState<ReadonlySet<string>>(new Set());
  const [agregando, setAgregando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null);

  const tuyas = useMemo(() => (datos?.fechas ?? []).filter((f) => f.tuya), [datos]);
  const lista = useMemo(() => (ver === 'mias' ? tuyas : datos?.fechas ?? []), [ver, tuyas, datos]);
  const porLlamado = useMemo(() => {
    const grupos = new Map<number, FinalOficial[]>();
    for (const f of lista) grupos.set(f.llamado, [...(grupos.get(f.llamado) ?? []), f]);
    return [...grupos.entries()].sort((a, b) => a[0] - b[0]);
  }, [lista]);
  const horario = datos?.horarios[0];

  const enAgenda = useCallback((f: FinalOficial) => Boolean(datos && estaEnAgenda(f, datos.enAgenda)), [datos]);
  const elegible = useCallback((f: FinalOficial) => f.tuya && !f.sinLlamados && !yaPaso(f) && !enAgenda(f), [enAgenda]);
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
    paso: (f) => yaPaso(f),
    estado: (f) => (enAgenda(f) ? 'en_agenda' : elegible(f) && elegidos.has(claveFinal(f)) ? 'elegido' : 'libre'),
  }), [elegible, alternar, enAgenda, elegidos]);
  const porElegir = tuyas.filter(elegible);
  const porAgregar = sinRepetir(porElegir.filter((f) => elegidos.has(claveFinal(f))));
  const { nuevos, cambiados } = repartir(porAgregar, datos?.enAgenda ?? new Set());
  const textoBoton = textoBotonAgregar(nuevos.length, cambiados.length);
  // El plan suma todo lo que ya está en la agenda, también de otra carrera o cargado a mano. Lo guardado por una versión vieja no trae `examenes`.
  // La fecha vieja que se va a corregir no cuenta: en su lugar va la nueva.
  const seCorrigen = new Set(cambiados.map((c) => c.id));
  const examenes = (datos?.examenes ?? []).filter((e) => !seCorrigen.has(e.id));
  const cambiaron = new Set(tuyas.map((f) => f.cambio?.id));
  const plan = armarPlan<ExamenDelPlan>([
    ...tuyas.filter((f) => !yaPaso(f) && manejo.estado(f) !== 'libre').map((f) => ({ materia: f.materia, llamado: f.llamado, fecha: f.fecha, hora: f.hora, agendado: enAgenda(f) })),
    ...otrosExamenes(examenes, tuyas).map((e) => ({
      materia: e.titulo, llamado: 0, fecha: e.fecha, hora: e.hora, agendado: true, nota: cambiaron.has(e.id) ? 'Cambió la fecha' : e.titulo.includes(e.materia ?? e.titulo) ? null : e.materia,
    })),
  ]);
  const otros = otrosExamenes(examenes, lista);
  const porRendir = tuyas.filter((f) => !yaPaso(f) && !f.sinLlamados);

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
      const recordatorio = textoDelRecordatorio(celularBloquea || permiso === 'sin_permiso', apagados, guardado.nuevos + guardado.cambiados === 1 ? 'Te avisamos un día antes.' : 'Te avisamos un día antes de cada uno.');
      setAviso({ tipo: 'exito', texto: `${textoAgregados(guardado.nuevos, guardado.cambiados)} ${recordatorio}` });
      void recargar();
    } catch (e) {
      setAviso({ tipo: 'error', texto: textoError(e, 'No se pudieron agregar.') });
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
      <BarraSuperior titulo="Fechas de finales" onVolver={volver} />
      <AvisoSinConexion texto={sinConexion && datos ? error : null} />
      {cargando && !datos ? (
        <Cargando />
      ) : !datos?.fechas.length ? (
        <EstadoVacio
          icono="school-outline"
          titulo={error ? 'No pudimos cargar las fechas' : 'Todavía no hay fechas por materia'}
          texto={error ?? 'El período general de finales (por ejemplo, "2.º período") figura en el calendario de la facultad, pero acá van las fechas de cada materia. Cuando la Dirección Académica publique el horario de tu carrera, el CEQ lo carga y te llega una notificación.'}
          accion={error ? { texto: 'Reintentar', onPress: recargar } : undefined}
        />
      ) : (
        <>
          {horario && (
            <Tarjeta variante="celeste">
              <Text style={s.filaTitulo}>{horario.titulo}</Text>
              <Text style={[s.filaDetalle, { marginTop: 2 }]}>
                Publicado por el CEQ. Las fechas pueden cambiar: ante cualquier duda, mirá el PDF oficial.
              </Text>
              {horario.pdf_path ? <Boton texto="Ver PDF oficial" icono="document-text-outline" variante="secundario" compacto cargando={abriendoPdf} onPress={abrirPdf} estilo={{ marginTop: espacio.m, alignSelf: 'flex-start' }} /> : null}
            </Tarjeta>
          )}

          <Segmentado
            opciones={[{ valor: 'mias', texto: `Mis materias (${new Set(tuyas.map((f) => f.materia)).size})` }, { valor: 'todas', texto: 'Toda la carrera' }]}
            valor={ver}
            onCambio={setVer}
          />
          {lista.length > 0 && (
            <Segmentado
              opciones={[{ valor: 'lista', texto: 'Lista' }, { valor: 'calendario', texto: 'Calendario' }]}
              valor={vista}
              onCambio={setVista}
            />
          )}

          {ver === 'mias' && porRendir.length > 0 && porRendir.every(enAgenda) ? (
            <Mensaje tipo="exito" texto="Todos tus finales ya están en tu agenda." />
          ) : lista.length > 0 && (vista === 'calendario' || porElegir.length > 0) ? (
            <Text style={s.filaDetalle}>
              {vista === 'lista' ? (ver === 'mias' ? 'Tocá los finales que vas a rendir.' : 'Tocá los finales de tus materias que vas a rendir.') : porElegir.length ? 'Tocá una fecha para elegir. Las que vas a rendir se ven más fuertes.' : 'Tocá una fecha para ver sus finales. Las que vas a rendir se ven más fuertes.'}
            </Text>
          ) : null}

          {ver === 'mias' && !tuyas.length ? (
            <Tarjeta>
              <EstadoVacio
                icono="checkmark-done-outline"
                titulo="No hay finales de tus materias"
                texto="Mostramos las materias que estás cursando o que firmaste y te falta aprobar. Marcalas en Mi carrera, o mirá toda la carrera."
                accion={{ texto: 'Ver toda la carrera', onPress: () => setVer('todas') }}
              />
            </Tarjeta>
          ) : vista === 'calendario' ? (
            <CalendarioFinales finales={lista} otros={otros} manejo={manejo} abierto={diaAbierto} onAbrir={setDiaAbierto} />
          ) : (
            porLlamado.map(([llamado, filas]) => (
              <View key={llamado}>
                <Seccion>{textoLlamado(llamado)}</Seccion>
                <ListaFinales finales={filas} manejo={manejo} />
              </View>
            ))
          )}
          <PlanDeFinales plan={plan} />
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
            <Boton texto={textoBoton} etiquetaLector={`${textoBoton} ${cambiados.length ? 'en' : 'a'} mi agenda`} icono="calendar" onPress={agregar} cargando={agregando} estilo={{ marginTop: 0, minHeight: 54, ...sombras.fuerte }} />
          )}
        </View>
      </View>
    )}
    </View>
  );
}
