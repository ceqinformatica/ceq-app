import { funcionActiva, textoApp } from '../../lib/ajustes-app';
import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { pct } from '../../components/academico';
import { Columnas } from '../../components/disposicion';
import { Aparecer, PressableAnimado, useAparecer, usePresion, vibrar } from '../../components/movimiento';
import { EscalaCarrera } from '../../components/graficos';
import { Boton, CabeceraMarca, EstadoVacio, Esqueleto, Pantalla, s, Seccion, Tarjeta, type NombreIcono } from '../../components/ui';
import { InicioVisible } from '../../components/EntradaPortal';
import { useSesion } from '../../context/SesionProvider';
import { aAsistencia, cargarFirmas, cargarMalla, REGLA_POR_DEFECTO, reglaDe, usaLaboratorio, type Malla } from '../../datos/academico';
import { cargarAgenda, cargarExamenesRecientes, cuentaRegresiva, diasHasta, fechaCorta, hora, horaDe, partesFecha, type Agenda } from '../../datos/agenda';
import { cargarAvisos, haceCuanto } from '../../datos/ceq';
import { cargarCalendario } from '../../datos/calendario';
import { destacados, diaLibre, hoyPy, textoDiaLibre, type EventoCalendario } from '../../lib/calendario';
import { FilaCalendario } from '../../components/calendario';
import { TarjetaAvanceSemestre } from '../../components/avance-semestre';
import { PreguntaFinSemestre } from '../../components/pregunta-fin-semestre';
import { AvisoInvitacionAdmin } from '../../components/aviso-invitacion-admin';
import { Fila } from '../../components/ui';
import { SelectorCarrera } from '../../components/MisCarreras';
import { leerCache } from '../../datos/cache';
import { usarDatos } from '../../datos/usarDatos';
import { useHoy } from '../../datos/useHoy';
import { clasesDeHoy, fechasVigentes } from '../../lib/dia-actual';
import { renglonesDelTitulo } from '../../lib/elegir-finales';
import { avanceSemestre } from '../../lib/avance-semestre';
import { clasesTerminadas } from '../../lib/fin-semestre';
import { evaluarFirma, semaforoVisible, soloFaltaLaboratorio } from '../../lib/firma';
import { calcularProgreso, esSeminario, materiasContadas, sinHistorial } from '../../lib/progreso';
import { colores, coloresSemaforo, crearEstilos, espacio, fondos, fuentes, radio, sombras } from '../../tema';
import type { AvisoDb } from '../../lib/tipos-db';
import { useTema } from '../../context/TemaProvider';
import { AvisoFinalesPublicados } from '../../components/aviso-finales';
import { infoTipoClase, nombreConTipo } from '../../lib/tipo-clase';
import { agregarVisto, DIAS_PREGUNTA, preguntasDeNota, type ExamenPasado, type NotasMateria } from '../../lib/como-te-fue';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** Lo que otras pantallas guardaron en el celular y alcanza para armar Inicio. */
interface InicioGuardado { fuentes: [Malla, Agenda, AvisoDb[], EventoCalendario[], ExamenPasado[]] }

/**
 * Inicio nunca se guardó completo en este celular (se cortó la conexión a mitad, o es otro plan):
 * si están la malla y la agenda, se arma con eso en vez de mostrar que no se pudo cargar.
 */
async function armarConGuardado(planId: string | null | undefined) {
  if (!planId) return null;
  const [malla, agenda, avisos, calendario] = await Promise.all([
    leerCache<Malla>(`malla:${planId}`),
    leerCache<Agenda>(`agenda:${planId}`),
    leerCache<AvisoDb[]>('avisos'),
    leerCache<EventoCalendario[]>('calendario'),
  ]);
  if (!malla || !agenda) return null;
  const valor = await cargar(planId, null, null, { fuentes: [malla.valor, agenda.valor, (avisos?.valor ?? []).slice(0, 2), calendario?.valor ?? [], []] });
  return { valor: { ...valor, faltanAvisos: !avisos }, guardado: Math.min(malla.guardado, agenda.guardado) };
}

async function cargar(planId: string | null | undefined, carreraId: string | null | undefined, finClases?: string | null, guardado?: InicioGuardado) {
  const [malla, agenda, avisos, calendario, examenes] = guardado?.fuentes ?? await Promise.all([
    planId ? cargarMalla(planId, carreraId) : Promise.resolve(null),
    cargarAgenda(planId, finClases),
    cargarAvisos(2),
    // El calendario es un extra: si falla, el inicio igual se muestra.
    cargarCalendario().catch(() => [] as EventoCalendario[]),
    // "¿Cómo te fue?" también es un extra.
    cargarExamenesRecientes(DIAS_PREGUNTA).catch(() => [] as ExamenPasado[]),
  ]);
  let progreso = null;
  let firmas: { id: string; nombre: string; semaforo: keyof typeof coloresSemaforo; /** Con los parciales completos, solo falta la nota de laboratorio. */ faltaLab?: boolean; firma: boolean; teoria: number | null }[] = [];
  const notas = new Map<string, NotasMateria>();
  if (malla) {
    // sinHistorial: todavía no cargó ninguna materia (Inicio muestra los primeros pasos).
    progreso = { ...calcularProgreso(malla.materias, malla.grupos, malla.estados, malla.unidad), sinHistorial: malla.materias.length > 0 && sinHistorial(malla.estados.values()) };
    // Los seminarios no tienen firma.
    // Con lo guardado no se sabe cómo van los parciales: la tarjeta de la firma no aparece.
    const cursando = guardado ? [] : malla.materiasDb.filter((m) => malla.estados.get(m.id)?.estado === 'cursando' && !esSeminario(m.nombre));
    const datos = await cargarFirmas(cursando.map((m) => m.id), { materias: malla.materiasDb, reglas: malla.reglas });
    firmas = cursando.map((m) => {
      const d = datos.get(m.id)!;
      notas.set(m.id, {
        nombre: m.nombre,
        pendientes: d.evaluacionesDb.filter((e) => !e.rendida && !e.falto).length,
        rendidas: d.evaluacionesDb.filter((e) => e.rendida).length,
      });
      const r = evaluarFirma({ regla: reglaDe(malla.reglas, m.id) ?? REGLA_POR_DEFECTO, recuperado: d.recuperado, soloLaboratorio: d.soloLaboratorio, tieneLaboratorio: usaLaboratorio(d.evaluacionesDb, m.tiene_laboratorio), evaluaciones: d.evaluaciones, asistencia: aAsistencia(d.asistencia), asistenciaLab: aAsistencia(d.asistenciaLab) });
      return { id: m.id, nombre: m.nombre, semaforo: semaforoVisible(r), faltaLab: soloFaltaLaboratorio(r), firma: r.firma, teoria: r.teoria.noAplica ? r.laboratorio?.actual ?? null : r.teoria.actual };
    });
  }
  // Firmas guardadas que las notas no respaldan: la app las muestra como cursando (N-B9).
  const firmasSinRespaldo = malla ? [...malla.estados].filter(([, e]) => e.avisoFirmaSinRespaldo).map(([id]) => id) : [];
  // Una copia de la Agenda de antes del 18/12 no tiene horarioDelPlan.
  // El horario, las fechas y el calendario van enteros: qué toca hoy se elige al mostrarlo, no acá.
  return { progreso, firmas, firmasSinRespaldo, calendario, horario: agenda.horarioDelPlan ?? agenda.horario ?? [], eventos: agenda.eventos.slice(0, 40), nombres: agenda.nombres, avisos, examenes, notas };
}

type DatosInicio = Awaited<ReturnType<typeof cargar>> & { /** Se armó con lo guardado y no había avisos guardados. */ faltanAvisos?: boolean };

export default function Inicio() {
  const mostrarInicio = useContext(InicioVisible);
  useTema();
  const { perfil, sesion } = useSesion();
  const { vistos, marcarVisto } = useExamenesVistos(sesion?.user.id);
  // Si cambia el día con Inicio abierto (medianoche o volver a la app a la mañana), se recarga.
  const hoy = useHoy();
  const { datos, cargando, error, refrescando, recargar, sinConexion } = usarDatos<DatosInicio>(() => cargar(perfil?.plan_id, perfil?.carrera_id, perfil?.fin_clases), [perfil?.plan_id, perfil?.carrera_id, perfil?.fin_clases, hoy], { cache: `inicio2:${perfil?.plan_id}`, respaldo: () => armarConGuardado(perfil?.plan_id) });
  const preguntas = useMemo(() => (datos && vistos ? preguntasDeNota(datos.examenes ?? [], datos.notas ?? new Map(), vistos) : []), [datos, vistos]);
  // Se calcula al mostrarlo: con lo guardado de ayer, sin internet, no tiene que decir el feriado de ayer.
  const libreHoy = diaLibre(datos?.calendario ?? [], hoyPy());
  // Lo mismo con las clases, las fechas y lo de la facultad: nunca lo del día en que se guardó.
  const clasesHoy = clasesDeHoy(datos?.horario ?? [], perfil?.fin_clases);
  const eventos = fechasVigentes(datos?.eventos ?? []).slice(0, 3);
  const facultad = destacados(datos?.calendario ?? [], hoyPy(), 3);
  const avance = avanceSemestre(datos?.calendario ?? [], hoyPy(), perfil?.fin_clases);
  const primerNombre = perfil?.nombre?.split(' ')[0];
  const f = new Date();
  const fecha = `${DIAS[f.getDay()]} ${f.getDate()} de ${MESES[f.getMonth()]}`;
  const saludo = f.getHours() < 12 ? 'Buen día' : f.getHours() < 19 ? 'Buenas tardes' : 'Buenas noches';

  return (
    <Pantalla
      cabecera={
        <CabeceraMarca
          titulo={primerNombre ? `¡Hola, ${primerNombre}!` : `¡${saludo}!`}
          sub={fecha.charAt(0).toUpperCase() + fecha.slice(1)}
          sinConexion={sinConexion && datos ? error : null}
        >
          <SelectorCarrera />
          <Pressable onLayout={mostrarInicio} accessibilityRole="button" onPress={()=>router.navigate('/carrera')} style={({pressed})=>({flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10,marginTop:14,opacity:pressed ? .72 : 1})}>
            <View style={{flex:1}}>
              <Text style={{fontFamily:fuentes.semibold,color:colores.marinoOscuro,fontSize:13,letterSpacing:.35}}>Avance de carrera</Text>
              {datos?.progreso?.obligatoriasTotales ? <>
                <Text style={{fontFamily:fuentes.bold,fontSize:40,color:colores.texto,letterSpacing:-1.6}}>{materiasContadas(datos.progreso).aprobadas}<Text style={{fontSize:23,letterSpacing:-.7,color:colores.textoSuave}}> / {materiasContadas(datos.progreso).total}</Text></Text>
                <Text style={s.filaDetalle}>materias aprobadas</Text>
              </> : <Text style={s.filaDetalle}>{error&&!datos?'Avance no disponible':cargando?'Cargando…':'Tu malla está en preparación'}</Text>}
              <View style={{flexDirection:'row',alignItems:'center',gap:6,marginTop:10}}>
                <Text style={{fontFamily:fuentes.bold,color:colores.marinoOscuro,fontSize:14}}>Ver mi carrera</Text>
                <Ionicons name="arrow-forward" size={16} color={colores.marinoOscuro}/>
              </View>
            </View>
            {datos?.progreso?.obligatoriasTotales ? <EscalaCarrera valor={datos.progreso.porcentaje}/> : null}
          </Pressable>
        </CabeceraMarca>
      }
      refrescando={refrescando}
      onRefrescar={recargar}
    >
      <View style={est.accesos}>
        <Acceso icono="layers-outline" texto="Malla" retraso={0} onPress={() => router.navigate({ pathname: '/carrera', params: { ver: 'materias' } })} />
        <Acceso icono="calculator-outline" texto="Firma" retraso={45} onPress={() => router.navigate('/firma')} />
        <Acceso icono="calendar-outline" texto="Agenda" retraso={90} onPress={() => router.navigate('/agenda')} />
        {funcionActiva('tutorias') && <Acceso icono="school-outline" texto="Tutorías" retraso={135} onPress={() => router.push('/tutorias')} />}
      </View>
      {/* Invitación para ser admin (si la cuenta tiene una vigente) */}
      <AvisoInvitacionAdmin />

      {/* Terminaron las clases en el calendario y el horario sigue cargado. Quien eligió una fecha ya contestó. */}
      <PreguntaFinSemestre
        uid={sesion?.user.id}
        terminaron={datos && perfil && !sinConexion && !perfil.fin_clases ? clasesTerminadas(datos.calendario, hoyPy()) : null}
        horario={datos?.horario ?? []}
        hoy={hoy}
        onCambio={recargar}
      />

      {/* En qué semana de clases va el semestre. En vacaciones, o sin las fechas del calendario, no aparece. */}
      {avance && <TarjetaAvanceSemestre avance={avance} />}

      {/* Primeros pasos: todavía no cargó ninguna materia */}
      {datos?.progreso?.sinHistorial && (
        <Tarjeta estilo={{ marginTop: espacio.m, paddingVertical: espacio.xs }}>
          <Text style={[s.filaTitulo, { paddingTop: espacio.m }]} accessibilityRole="header">Empezá cargando tu historial</Text>
          <Text style={[s.filaDetalle, { marginBottom: espacio.xs }]}>Así calculamos tu avance, tu promedio y qué materias podés cursar.</Text>
          <Fila icono="document-text-outline" titulo="Importar extracto del EALU" detalle="Cargá de una vez lo que ya aprobaste" onPress={() => router.push('/extracto')} />
          <Fila icono="book-outline" titulo="Marcar las que curso" onPress={() => router.navigate({ pathname: '/carrera', params: { marcar: 'cursando' } })} ultima />
        </Tarjeta>
      )}

      {error && !datos ? (
        <Tarjeta estilo={{ marginTop: espacio.m }}>
          <EstadoVacio icono="cloud-offline-outline" titulo="No pudimos cargar tu inicio" texto={sinConexion ? `${error} Cuando Inicio cargue una vez con internet, después lo vas a ver también sin conexión.` : error} accion={{ texto: 'Reintentar', onPress: recargar }} />
        </Tarjeta>
      ) : (
      <Columnas
        izquierda={<>

      {/* Clases de hoy */}
      <Seccion icono="calendar-outline" accion={{ texto: 'Horario', onPress: () => router.navigate('/agenda') }}>{textoApp('inicio.hoy')}</Seccion>
      {cargando && !datos ? (
        <Esqueleto alto={84} estilo={{ borderRadius: radio.l }} />
      ) : datos && clasesHoy.length && !libreHoy ? (
        <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
          {clasesHoy.map((h, i) => (
            <Pressable
              key={h.id}
              onPress={() => router.navigate(`/agenda?clase=${h.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`${nombreConTipo(h.titulo || (h.materia_id && datos.nombres.get(h.materia_id)) || 'Clase', h.tipo_clase)}, de ${hora(h.hora_inicio)} a ${hora(h.hora_fin)}${h.aula ? `, ${h.aula}` : ''}. Ver detalle`}
              style={({ pressed }) => pressed && { opacity: 0.85 }}
            >
              <Aparecer retraso={180 + Math.min(i, 3) * 60} distancia={6} estilo={[est.clase, i < clasesHoy.length - 1 && s.filaLinea]}>
                <View style={est.horas}>
                  <Text style={est.claseHora}>{hora(h.hora_inicio)}</Text>
                  <Text style={est.claseAula}>{hora(h.hora_fin)}</Text>
                </View>
                <View style={est.separadorHora} />
                <View style={{ flex: 1 }}>
                  <Text style={est.claseNombre}>{h.titulo || (h.materia_id && datos.nombres.get(h.materia_id)) || 'Clase'}</Text>
                  {(infoTipoClase(h.tipo_clase) || h.aula) && (
                    <Text style={est.claseAula}>{[infoTipoClase(h.tipo_clase)?.texto, h.aula].filter(Boolean).join(' - ')}</Text>
                  )}
                </View>
                <Ionicons name="chevron-forward" size={17} color={colores.marino} />
              </Aparecer>
            </Pressable>
          ))}
        </Tarjeta>
      ) : (
        <Tarjeta variante="celeste">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.m }}>
            <Ionicons name="cafe-outline" size={22} color={colores.marino} />
            <Text style={[s.cuerpo, { flex: 1 }]}>{libreHoy ? `${textoDiaLibre(libreHoy)}. Hoy no hay clases.` : 'Hoy no tenés clases cargadas.'}</Text>
          </View>
        </Tarjeta>
      )}

      {/* ¿Cómo te fue? Exámenes que ya pasaron con notas por cargar */}
      {preguntas.length > 0 && (
        <>
          <Seccion icono="chatbubble-ellipses-outline">¿Cómo te fue?</Seccion>
          <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
            {preguntas.map((p, i) => (
              <View key={p.eventoId} style={[{ paddingVertical: espacio.m }, i < preguntas.length - 1 && s.filaLinea]}>
                <Text style={s.filaTitulo} numberOfLines={2}>{p.titulo} de {p.materia}</Text>
                <Text style={s.filaDetalle}>Fue {p.hace}. Cargá la nota para que tu firma esté al día.</Text>
                <View style={{ flexDirection: 'row', gap: espacio.s, marginTop: espacio.s }}>
                  <Boton
                    texto="Cargar nota"
                    icono="create-outline"
                    compacto
                    onPress={() => router.push({ pathname: '/materia/[id]', params: { id: p.materiaId, nota: p.titulo } })}
                  />
                  <Boton texto="Ya la cargué" variante="secundario" compacto onPress={() => marcarVisto(p.eventoId)} />
                </View>
              </View>
            ))}
          </Tarjeta>
        </>
      )}

      {/* Próximas fechas */}
      <Seccion icono="time-outline" accion={{ texto: '+ Agregar', onPress: () => router.navigate('/agenda?nueva=fecha') }}>{textoApp('inicio.fechas')}</Seccion>
      <Tarjeta estilo={{ paddingVertical: espacio.s }}>
        {cargando && !datos ? (
          <Esqueleto alto={40} />
        ) : datos && eventos.length ? (
          eventos.map((e, i) => {
            const { dia, mes } = partesFecha(e.fecha);
            const urgente = diasHasta(e.fecha) <= 3;
            return (
              <Pressable
                key={e.id}
                onPress={() => router.navigate(`/agenda?evento=${e.id}`)}
                accessibilityRole="button"
                accessibilityLabel={`${[e.titulo, e.materia_id ? datos.nombres.get(e.materia_id) : null, fechaCorta(e.fecha), horaDe(e.fecha) ? `a las ${horaDe(e.fecha)}` : null, cuentaRegresiva(e.fecha)].filter(Boolean).join(', ')}. Ver detalle`}
                style={({ pressed }) => [est.evento, i < eventos.length - 1 && s.filaLinea, pressed && { opacity: 0.85 }]}
              >
                <View style={[est.fechaCaja, urgente && { backgroundColor: fondos.marino }]}>
                  <Text style={[est.fechaDia, urgente && { color: colores.blanco }]}>{dia}</Text>
                  <Text style={[est.fechaMes, urgente && { color: colores.blanco }]}>{mes}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.filaTitulo} numberOfLines={renglonesDelTitulo(e.titulo)}>{e.titulo}</Text>
                  <Text style={s.filaDetalle} numberOfLines={1}>
                    {[e.materia_id ? datos.nombres.get(e.materia_id) : null, horaDe(e.fecha)].filter(Boolean).join(', ')}
                  </Text>
                </View>
                <Text style={[est.cuenta, urgente && { color: colores.amarillo }]}>{cuentaRegresiva(e.fecha)}</Text>
              </Pressable>
            );
          })
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.m, paddingVertical: espacio.s }}>
            <Ionicons name="calendar-clear-outline" size={22} color={colores.marino} />
            <View style={{ flex: 1 }}>
              <Text style={est.claseNombre}>Sin fechas cargadas</Text>
              <Text style={s.filaDetalle}>Agregá tus parciales, finales y entregas.</Text>
            </View>
          </View>
        )}
      </Tarjeta>

        </>}
        derecha={<>
      {/* Firma en curso */}
      {!!datos?.firmas.length && (
        <>
          <Seccion icono="calculator-outline" accion={{ texto: 'Ver todas', onPress: () => router.navigate('/firma') }}>{textoApp('inicio.firma')}</Seccion>
          <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
            {datos.firmas.map((m, i) => {
              const c = coloresSemaforo[m.firma ? 'verde' : m.semaforo];
              return (
                <Pressable key={m.id} onPress={() => router.push(`/materia/${m.id}`)} accessibilityRole="button" accessibilityLabel={`${m.nombre}: ${m.firma ? 'llegás a la firma' : m.faltaLab ? 'falta el laboratorio' : c.nombre}`} style={[est.firma, i < datos.firmas.length - 1 && s.filaLinea]}>
                  <View style={[est.semaforo, { backgroundColor: c.texto }]} />
                  <Text style={[s.filaTitulo, { flex: 1 }]} numberOfLines={1}>{m.nombre}</Text>
                  <Text style={[s.filaDetalle, { fontFamily: fuentes.semibold, color: c.texto }]}>{m.firma ? 'Llegás a la firma' : m.faltaLab ? 'Falta el laboratorio' : m.teoria != null ? pct(m.teoria) : c.nombre}</Text>
                  <Ionicons name="chevron-forward" size={16} color={colores.textoTenue} />
                </Pressable>
              );
            })}
          </Tarjeta>
        </>
      )}

      {/* El CEQ publicó fechas de final de materias firmadas */}
      <AvisoFinalesPublicados onAgregado={recargar} noFirmadas={datos?.firmasSinRespaldo} />

      {/* Calendario de la facultad */}
      {facultad.length > 0 && (
        <>
          <Seccion icono="school-outline" accion={{ texto: 'Calendario', onPress: () => router.push('/calendario') }}>{textoApp('inicio.facultad')}</Seccion>
          <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
            {facultad.map((e, i) => <FilaCalendario key={e.id} e={e} hoy={hoyPy()} ultima={i === facultad.length - 1} />)}
          </Tarjeta>
          {facultad.some((e) => /ex[aá]menes finales|per[ií]odo de finales/i.test(e.titulo)) && (
            <>
              <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>Esto es el período general de la facultad. La fecha de tu materia está en Fechas de finales.</Text>
              <Boton texto="Ver la fecha de mi materia" icono="calendar-outline" variante="suave" compacto onPress={() => router.push('/finales-fechas')} estilo={{ alignSelf: 'flex-start', marginBottom: espacio.s }} />
            </>
          )}
        </>
      )}

      {/* Avisos */}
      <Seccion icono="megaphone-outline" accion={{ texto: 'Ver todos', onPress: () => router.push('/avisos') }}>{textoApp('inicio.avisos')}</Seccion>
      {cargando && !datos ? (
        <Tarjeta><Esqueleto alto={14} ancho="60%" /><Esqueleto alto={12} estilo={{ marginTop: 10 }} /></Tarjeta>
      ) : datos?.avisos.length ? (
        datos.avisos.map((a) => (
          <Tarjeta key={a.id} onPress={() => router.push(`/aviso/${a.id}`)} etiqueta={a.titulo}>
            <View style={{ flexDirection: 'row', gap: espacio.m }}>
              <View style={est.avisoIcono}><Ionicons name="megaphone" size={18} color={colores.marino} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.filaTitulo} numberOfLines={2}>{a.titulo}</Text>
                <Text style={[s.filaDetalle, { marginTop: 2 }]} numberOfLines={2}>{a.cuerpo}</Text>
                <Text style={[s.filaDetalle, { marginTop: 6, color: colores.azul, fontFamily: fuentes.medium }]}>{haceCuanto(a.publicar_en ?? a.created_at)}</Text>
              </View>
            </View>
          </Tarjeta>
        ))
      ) : (
        <Tarjeta><EstadoVacio icono="megaphone-outline" titulo={datos?.faltanAvisos ? 'Los avisos se cargan con conexión' : 'Sin avisos por ahora'} /></Tarjeta>
      )}
        </>}
      />
      )}
    </Pantalla>
  );
}

function Acceso({ icono, texto, onPress, retraso }: { icono: NombreIcono; texto: string; onPress: () => void; retraso: number }) {
  const { opacity, translateY } = useAparecer(retraso);
  const { escala, onPressIn, onPressOut } = usePresion(0.92);
  return (
    <PressableAnimado
      onPress={() => { vibrar(); onPress(); }}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel={texto}
      style={[est.acceso, { opacity, transform: [{ translateY }, { scale: escala }] }]}
    >
      <View style={{width:51,height:49,borderRadius:17,alignItems:"center",justifyContent:"center",backgroundColor:fondos.superficieBlanca,...sombras.suave}}><Ionicons name={icono} size={24} color={colores.marino} /></View>
      <Text style={est.accesoTexto} numberOfLines={1} adjustsFontSizeToFit>{texto}</Text>
    </PressableAnimado>
  );
}

const est = crearEstilos(() => ({
  accesos: { flexDirection:'row',marginTop:-30,marginBottom:14,gap:6 },
  acceso: { flex:1,alignItems:'center',justifyContent:'center',gap:7 },
  accesoTexto: { fontFamily:fuentes.semibold,fontSize:13,color:colores.texto },
  clase: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, paddingVertical: espacio.m },
  horas: { alignItems: 'center', gap: 2 },
  separadorHora: { width: 3, borderRadius: 3, height: 36, backgroundColor: fondos.celesteMarca },
  claseHora: { fontFamily: fuentes.bold, fontSize: 16, color: colores.marino },
  claseNombre: { fontFamily: fuentes.bold, fontSize: 17, lineHeight: 22, color: colores.texto },
  claseAula: { fontFamily: fuentes.regular, fontSize: 12.5, color: colores.textoSuave },
  evento: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, paddingVertical: espacio.s + 2 },
  fechaCaja: { width: 46, height: 48, borderRadius: 10, backgroundColor: fondos.tarjeta, alignItems: 'center', justifyContent: 'center' },
  fechaDia: { fontFamily: fuentes.bold, fontSize: 17, lineHeight: 20, color: colores.marino },
  fechaMes: { fontFamily: fuentes.semibold, fontSize: 9.5, letterSpacing: 0.6, color: colores.textoSuave },
  cuenta: { fontFamily: fuentes.semibold, fontSize: 12, color: colores.textoSuave },
  firma: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, paddingVertical: espacio.m },
  semaforo: { width: 10, height: 10, borderRadius: 5 },
  avisoIcono: { width: 38, height: 38, borderRadius: 12, backgroundColor: fondos.tarjeta, alignItems: 'center', justifyContent: 'center' },
}));

/** Exámenes por los que ya no se pregunta "¿Cómo te fue?", guardados en el celular por cuenta. */
function useExamenesVistos(uid: string | undefined) {
  const clave = uid ? `ceq.comoTeFue.v1:${uid}` : null;
  const [lista, setLista] = useState<string[] | null>(null);
  useEffect(() => {
    let vivo = true;
    setLista(null);
    if (!clave) return;
    AsyncStorage.getItem(clave)
      .then((t) => { const v: unknown = t ? JSON.parse(t) : []; if (vivo) setLista(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []); })
      .catch(() => { if (vivo) setLista([]); });
    return () => { vivo = false; };
  }, [clave]);
  const vistos = useMemo(() => (lista ? new Set(lista) : null), [lista]);
  const marcarVisto = useCallback((id: string) => {
    setLista((antes) => {
      const nueva = agregarVisto(antes ?? [], id);
      if (clave) AsyncStorage.setItem(clave, JSON.stringify(nueva)).catch(() => {});
      return nueva;
    });
  }, [clave]);
  return { vistos, marcarVisto };
}
