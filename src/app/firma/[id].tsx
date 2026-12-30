import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { pct } from '../../components/academico';
import { BarraProgreso } from '../../components/graficos';
import {
  AvisoSinConexion, BarraSuperior, Boton, Cargando, Contador, Enlace, EstadoVacio, Fila, Insignia, Mensaje, Pantalla, s, Seccion, Tarjeta,
} from '../../components/ui';
import { useSesion } from '../../context/SesionProvider';
import {
  aAsistencia, aEvaluacion, cargarFirmas, cargarMalla, guardarAsistencia, guardarFirma, REGLA_POR_DEFECTO, reglaDe,
  tieneLab, usaLaboratorio, tipoEvaluacion, leerFirma } from '../../datos/academico';
import { usarDatos } from '../../datos/usarDatos';
import { clasesEnAgendaDe, PreguntaFinClases } from '../../components/pregunta-fin-clases';
import { asistenciaPosible, evaluarFirma, porcentajeEvaluacion, promedioFirma, type ResultadoAsistencia, type ResultadoComponente } from '../../lib/firma';
import { lecturaEnTexto } from '../../lib/lectura-firma';
import { esRecuperatorio, esRegularizacion, puedeRecuperar, } from '../../lib/reglamento-fcq';
import { ajustes } from '../../lib/ajustes-reglamento';
import type { AsistenciaDb, ComponenteDb, EvaluacionDb } from '../../lib/tipos-db';
import { colores, coloresSemaforo, espacio, fondos, fuentes, radio, texto } from '../../tema';
import { vibrar } from '../../components/movimiento';
import { useTema } from '../../context/TemaProvider';
import { textoError } from '../../lib/errores';
import { VolverACursar } from '../../components/volver-a-cursar';
import { FormEvaluacion, ICONO_TIPO } from '../../components/form-evaluacion';
import { borrarCopiaFirma, guardarCopiaFirma, leerCopiaFirma } from '../../datos/deshacer-firma';
import { ASISTENCIA_SUPUESTA, ASISTENCIA_VACIA, asistenciaContada, asistenciaSinCasilla, asistenciaSinMarcar, marcarCumplida, type OrigenAsistencia, esAsistenciaContada, esAsistenciaCumplida, esAsistenciaSupuesta, esPredefinida, porcentajeEscrito } from '../../lib/firma-carga';
import { useCuenta } from '../../components/useCuenta';
import { abrirPantalla, volverA } from '../../components/Transformacion';

/** Parcial teórico común (no recuperatorio ni regularización). */
const esParcialTeorico = (e: { nombre: string; componente: string }) => e.componente === 'teoria' && !esRecuperatorio(e) && !esRegularizacion(e);

const MOTIVO_REGULARIZACION = {
  'dos-faltas': 'No cuenta: con dos parciales sin rendir no se puede regularizar (Art. 40)',
  'sin-falta': 'No cuenta: no tenés ningún parcial sin rendir. Dejá como no rendido el parcial al que faltaste',
  'sin-nota': 'Cargá cuánto sacaste',
} as const;

const volver = () => volverA('/firma');

async function cargar(planId: string, materiaId: string) {
  const malla = await cargarMalla(planId);
  const materia = malla.materiasDb.find((m) => m.id === materiaId) ?? null;
  const firmas = await cargarFirmas([materiaId], { materias: malla.materiasDb, reglas: malla.reglas });
  const regla = reglaDe(malla.reglas, materiaId);
  const estado = malla.estados.get(materiaId);
  return {
    materia, regla: regla ?? REGLA_POR_DEFECTO, reglaOficial: Boolean(regla), firmaGuardada: estado?.promedioFirma ?? null, firmaRespaldo: estado?.promedioFirma ?? estado?.promedioFirmaGuardado ?? null,
    estadoMateria: estado?.estado ?? 'pendiente', avisoFirmaSinRespaldo: estado?.avisoFirmaSinRespaldo ?? null, semestreOpuesto: estado?.semestreOpuesto ?? false, recienRecursada: estado?.puedeDeshacerRecursada ?? false, anioPlan: malla.plan?.anio ?? null,
    ...firmas.get(materiaId)!,
  };
}

export default function Parciales() {
  const miCuenta = useCuenta();
  useTema();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { perfil } = useSesion();
  const { datos, cargando, error, recargar, setDatos, sinConexion } = usarDatos(() => cargar(perfil?.plan_id ?? '', id ?? ''), [perfil?.plan_id, id], { cache: `firma:${perfil?.plan_id}:${id}` });
  const [editando, setEditando] = useState<EvaluacionDb | 'nueva' | null>(null);
  const [tipoNuevo, setTipoNuevo] = useState<'laboratorio' | undefined>(undefined);
  const [guardandoFirma, setGuardandoFirma] = useState(false);
  const [msgFirma, setMsgFirma] = useState<{ texto: string; tipo: 'error' | 'exito' } | null>(null);
  // Después de guardar la firma: cuántas clases de la materia quedan en la agenda (para preguntar si quitarlas).
  const [clasesEnAgenda, setClasesEnAgenda] = useState(0);

  const resultado = useMemo(() => {
    if (!datos?.materia) return null;
    return evaluarFirma({
      // Tras el examen de recuperación alcanza con PG ≥ 50 % (Art. 46).
      regla: datos.regla,
      recuperado: datos.recuperado, soloLaboratorio: datos.soloLaboratorio,
      tieneLaboratorio: usaLaboratorio(datos.evaluacionesDb, datos.materia.tiene_laboratorio),
      // Ya viene con el recuperatorio aplicado y los pesos automáticos (todas iguales).
      evaluaciones: datos.evaluaciones,
      asistencia: aAsistencia(datos.asistencia),
      asistenciaLab: aAsistencia(datos.asistenciaLab),
    });
  }, [datos]);

  if (cargando && !datos) return <Pantalla><BarraSuperior titulo="Parciales" onVolver={volver} /><Cargando /></Pantalla>;
  if (!datos?.materia || !resultado) {
    return (
      <Pantalla>
        <BarraSuperior titulo="Parciales" onVolver={volver} />
        <EstadoVacio icono="help-circle-outline" titulo="No encontramos esta materia" texto={error ?? undefined} accion={{ texto: 'Reintentar', onPress: recargar }} />
      </Pantalla>
    );
  }

  const { materia, regla } = datos;
  // Si la materia ya figura con firma (guardada o importada), manda eso: el estado no se contradice
  // con el cálculo en vivo aunque falten parciales o el laboratorio por cargar.
  const yaFirmada = datos.estadoMateria === 'firmada';
  // Lo mismo que dicen la ficha, la lista de Firma e Inicio de esta materia.
  const lectura = leerFirma(datos, regla, { tieneLaboratorio: materia.tiene_laboratorio, estado: datos.estadoMateria, semestreOpuesto: datos.semestreOpuesto });
  const sem = yaFirmada ? 'verde' : lectura.semaforo;
  const c = coloresSemaforo[sem];
  const tituloEstado = yaFirmada ? 'Ya tenés firma' : lectura.llega ? '¡Llegás a la firma!' : lectura.faltaLab ? 'Falta el laboratorio' : c.nombre;
  // Firmada a mano (o importada) con parciales todavía sin cargar: se avisa en vez de mostrar una firma sin respaldo.
  const avisoSinRespaldo = datos.avisoFirmaSinRespaldo;
  const resumenEstado = yaFirmada
    ? `${datos.firmaGuardada != null ? `Tu firma guardada es ${pct(datos.firmaGuardada)}. ` : 'Tu firma está guardada. '}${resultado.firma || avisoSinRespaldo || !datos.evaluacionesDb.some((e) => e.rendida) ? '' : 'Con las notas cargadas no llegás al mínimo, pero tu firma figura guardada. Si alguna nota está mal, corregila. '}Falta el final.`
    : lecturaEnTexto(lectura);
  const conLab = tieneLab(datos.evaluacionesDb);
  const combinado = conLab && regla.modoLaboratorio === 'combinado';
  const cantTeoria = datos.evaluacionesDb.filter(esParcialTeorico).length;
  const tieneRecuperatorio = datos.evaluacionesDb.some(esRecuperatorio);
  const regularizado = datos.regularizacion.regularizado;
  const pendientesTeoria = !regularizado && datos.evaluacionesDb.some((e) => esParcialTeorico(e) && !e.rendida);
  const cantLab = datos.evaluacionesDb.filter((e) => e.componente === 'laboratorio').length;
  const promedio = combinado ? null : promedioFirma(resultado, { recuperado: datos.recuperado, pesoLabPromedio: regla.pesoLabPromedio });
  // El mismo cálculo que la ficha y el aviso de firma sin respaldo (firmaConNotas):
  // la asistencia sin marcar se da por cumplida y con laboratorio hace falta su nota.
  const sinMarcarTeoria = asistenciaSinMarcar(aAsistencia(datos.asistencia));
  const sinMarcarLab = conLab && regla.minimoAsistenciaLab != null && asistenciaSinMarcar(aAsistencia(datos.asistenciaLab));
  const conNotas = { r: lectura.r, firma: lectura.alcanza };
  // Sin contar el laboratorio que falta cargar: para el aviso de asistencia.
  const firmaConAsistencia = conNotas.r.firma;
  const puedeGuardar = conNotas.firma && promedio != null;
  // Asistencia cumplida, todavía posible o sin cargar (no se descarta lo que no se sabe).
  const sinFaltaDeAsistencia = [resultado.asistencia, resultado.asistenciaLab].every(asistenciaPosible);

  // Ya no llega a la firma: puede volver a cursar (normal u opuesto, Art. 7 c). El mismo criterio que la ficha.
  const { situacion } = lectura;

  // Con la firma guardada: copia de cómo estaba todo antes del primer cambio (para Actualizar y Deshacer en la materia).
  const antesDeCambiar = async () => {
    const firma = datos.firmaRespaldo;
    if (firma == null) return;
    const hay = await leerCopiaFirma(materia.id).catch(() => null);
    if (hay && Math.abs(hay.firma - firma) < 0.5) return;
    await guardarCopiaFirma(miCuenta, materia.id, { firma, evaluaciones: datos.evaluacionesDb, asistencia: datos.asistencia ?? null, asistenciaLab: datos.asistenciaLab ?? null });
  };

  const guardarMiFirma = async () => {
    if (promedio == null) return;
    setGuardandoFirma(true);
    setMsgFirma(null);
    try {
      if (sinMarcarTeoria) await guardarAsistencia(miCuenta, materia.id, 'teoria', { ...ASISTENCIA_SUPUESTA });
      if (sinMarcarLab) await guardarAsistencia(miCuenta, materia.id, 'laboratorio', { ...ASISTENCIA_SUPUESTA });
      await guardarFirma(miCuenta, materia.id, promedio);
      await borrarCopiaFirma(miCuenta, materia.id).catch(() => {});
      setDatos({
        ...datos,
        firmaGuardada: promedio,
        asistencia: sinMarcarTeoria ? { usuario_id: datos.asistencia?.usuario_id ?? '', materia_id: materia.id, componente: 'teoria', ...ASISTENCIA_SUPUESTA } : datos.asistencia,
        asistenciaLab: sinMarcarLab ? { usuario_id: datos.asistenciaLab?.usuario_id ?? '', materia_id: materia.id, componente: 'laboratorio', ...ASISTENCIA_SUPUESTA } : datos.asistenciaLab,
      });
      vibrar('exito');
      setMsgFirma({ tipo: 'exito', texto: `Listo. Tu firma en ${materia.nombre} es ${pct(promedio)}.` });
      // Si la materia tiene clases en la agenda, preguntar si ya terminaron.
      // Una materia aprobada ya no tiene clases visibles: no se pregunta.
      if (datos.estadoMateria !== 'aprobada') setClasesEnAgenda(await clasesEnAgendaDe(materia.id));
    } catch (e) {
      setMsgFirma({ tipo: 'error', texto: textoError(e, 'No se pudo guardar la firma.') });
    } finally {
      setGuardandoFirma(false);
    }
  };

  const actualizarAsistencia = (componente: ComponenteDb, a: AsistenciaDb) => {
    setDatos({ ...datos, ...(componente === 'teoria' ? { asistencia: a } : { asistenciaLab: a }) });
  };

  return (
    <Pantalla>
      <BarraSuperior titulo="Parciales" onVolver={volver} />
      <AvisoSinConexion texto={sinConexion && datos ? error : null} />

      <View style={{ backgroundColor: fondos.marino, borderRadius: radio.l + 4, padding: espacio.l, overflow: 'hidden', marginBottom: espacio.m }}>
        <Text style={{ ...texto.etiqueta, color: colores.blanco }}>{materia.nombre}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s, marginTop: espacio.s }}>
          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: sem === 'verde' ? '#FFFFFF' : sem === 'amarillo' ? '#E3EAF1' : sem === 'rojo' ? '#FF8F86' : colores.blanco }} />
          <Text style={{ ...texto.display, color: colores.blanco, fontSize: 28 }}>{tituloEstado}</Text>
        </View>
        <Text style={{ ...texto.cuerpo, color: colores.blanco, marginTop: espacio.xs }}>{resumenEstado}</Text>
        {!datos.reglaOficial && (
          <View style={{ flexDirection: 'row', gap: 6, marginTop: espacio.m, alignItems: 'center' }}>
            <Ionicons name="information-circle-outline" size={15} color={colores.blanco} />
            <Text style={{ ...texto.chico, color: colores.blanco, flex: 1 }}>{resultado.teoria.noAplica
              ? `Materia solo de laboratorio (Art. 35): ${regla.minimoLaboratorio ?? regla.minimoTeoria} % en laboratorio${regla.minimoAsistenciaLab != null ? ` y ${regla.minimoAsistenciaLab} % de asistencia a laboratorio` : ''}.`
              : conLab
                ? `Reglamento general de la FCQ: ${regla.minimoTeoria} % en teoría, ${regla.minimoLaboratorio ?? regla.minimoTeoria} % en laboratorio, ${regla.minimoAsistencia} % de asistencia a teoría${regla.minimoAsistenciaLab != null ? ` y ${regla.minimoAsistenciaLab} % de asistencia a laboratorio` : ''}.`
                : `Reglamento general de la FCQ: ${regla.minimoTeoria} % en teoría y ${regla.minimoAsistencia} % de asistencia a teoría.`}</Text>
          </View>
        )}
      </View>

      {avisoSinRespaldo && <Mensaje tipo="info" texto={avisoSinRespaldo} />}
      {/* Con la firma, lo que sigue es el final: cuánto necesitás, los llamados y registrar el resultado. */}
      {yaFirmada && msgFirma?.tipo !== 'exito' && (
        <Boton
          texto="Ver finales de esta materia"
          variante="secundario"
          icono="ribbon-outline"
          onPress={() => abrirPantalla(`/materia/${materia.id}?vista=finales`)}
          estilo={{ marginBottom: espacio.m }}
        />
      )}

      {datos.semestreOpuesto && (
        <Mensaje tipo="info" texto={datos.estadoMateria === 'firmada' && datos.recienRecursada
          ? 'Cursás esta materia en el semestre opuesto con tu firma conservada: no rendís parciales, vas directo a los finales. Tu laboratorio y tu asistencia siguen valiendo.'
          : datos.estadoMateria === 'firmada'
            ? 'Cursás esta materia en el semestre opuesto, sin recuperatorio. Tu laboratorio y tu asistencia siguen valiendo.'
            : 'Cursás esta materia en el semestre opuesto: rendís los parciales de nuevo y los finales, sin recuperatorio. Tu laboratorio y tu asistencia siguen valiendo.'} />
      )}
      <Seccion accion={{ texto: '+ Agregar', onPress: () => { setTipoNuevo(undefined); setEditando('nueva'); } }}>Evaluaciones</Seccion>
      {!yaFirmada && materia.tiene_laboratorio && !conLab && datos.evaluacionesDb.length > 0 && (
        <Tarjeta estilo={{ marginBottom: espacio.m }}>
          <Text style={s.filaDetalle}>Esta materia tiene laboratorio. Cargá tu nota para que cuente en la firma.</Text>
          <Boton texto="Agregar mi laboratorio" variante="secundario" compacto icono="flask-outline" onPress={() => { setTipoNuevo('laboratorio'); setEditando('nueva'); }} estilo={{ marginTop: espacio.s, alignSelf: 'flex-start' }} />
        </Tarjeta>
      )}
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        {datos.evaluacionesDb.length === 0 ? (
          <EstadoVacio
            icono="document-text-outline"
            titulo="Sin evaluaciones"
            texto={`Agregá tus parciales${materia.tiene_laboratorio ? ' y el laboratorio' : ' y, si tiene, el laboratorio'}. Todos pesan lo mismo: con tres parciales, cada uno vale un tercio.`}
            accion={{ texto: 'Agregar evaluación', onPress: () => { setTipoNuevo(undefined); setEditando('nueva'); } }}
          />
        ) : (
          datos.evaluacionesDb.map((e, i) => {
            const p = porcentajeEvaluacion(aEvaluacion(e));
            const reemplazado = regularizado && esParcialTeorico(e) && (!e.rendida || p == null);
            const ok = p != null && p >= (esRecuperatorio(e) ? ajustes().recuperacionMinimo : e.componente === 'laboratorio' ? regla.minimoLaboratorio ?? regla.minimoTeoria : regla.minimoTeoria);
            return (
              <Fila
                key={e.id}
                icono={ICONO_TIPO[tipoEvaluacion(e)]}
                titulo={e.nombre}
                detalle={esPredefinida(e) ? 'Toda cátedra toma al menos dos parciales. Tocá para cargar tu nota' : esRegularizacion(e) ? (regularizado ? 'Ocupó el lugar del parcial que faltaste' : MOTIVO_REGULARIZACION[datos.regularizacion.motivo ?? 'sin-nota']) : reemplazado ? 'Lo cubre tu regularización' : esRecuperatorio(e) ? (datos.recuperado ? 'Reemplazó tu parcial más bajo' : `No cuenta: hace falta ${ajustes().recuperacionMinimo} % y un promedio teórico de ${ajustes().recuperacionDesde} % a menos de ${regla.minimoTeoria} %`) : e.componente === 'laboratorio' ? `Pesa ${pct(Math.round(1000 / cantLab) / 10)} del laboratorio` : `Pesa ${pct(Math.round(1000 / cantTeoria) / 10)} del teórico`}
                derecha={
                  reemplazado ? (
                    <Insignia texto="Regularizado" color={colores.marino} fondo={fondos.grisFondo} />
                  ) : e.rendida && p != null ? (
                    <Text style={{ fontFamily: fuentes.bold, fontSize: 16, color: ok ? colores.verde : colores.amarillo }}>{pct(p)}</Text>
                  ) : (
                    <Insignia texto={e.falto && !e.rendida ? 'Faltaste' : 'Pendiente'} color={colores.gris} fondo={fondos.grisFondo} />
                  )
                }
                onPress={() => setEditando(e)}
                ultima={i === datos.evaluacionesDb.length - 1}
              />
            );
          })
        )}
      </Tarjeta>
      <Tarjeta>
        {!resultado.teoria.noAplica && <BloqueComponente titulo={combinado ? 'Nota final (teoría + laboratorio)' : 'Teoría'} r={resultado.teoria} yaFirmada={yaFirmada} />}
        {resultado.laboratorio && !resultado.teoria.noAplica && <View style={{ height: 1, backgroundColor: fondos.lineaSuave, marginVertical: espacio.m }} />}
        {resultado.laboratorio && <BloqueComponente titulo="Laboratorio" r={resultado.laboratorio} yaFirmada={yaFirmada} />}
        {!combinado && (
          <>
            <View style={{ height: 1, backgroundColor: fondos.lineaSuave, marginVertical: espacio.m }} />
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <Text style={s.filaTitulo}>{resultado.laboratorio && !resultado.teoria.noAplica ? 'Promedio de firma (teoría + lab) ÷ 2' : 'Promedio de firma'}</Text>
              <Text style={{ fontFamily: fuentes.bold, fontSize: 22, color: promedio == null ? colores.textoSuave : colores.marino }}>{pct(promedio)}</Text>
            </View>
            <Text style={s.filaDetalle}>
              {promedio == null
                ? yaFirmada
                  ? 'Con las notas que cargaste todavía no se puede recalcular. Tu firma sigue como la guardaste.'
                  : resultado.teoria.noAplica
                    ? `Aparece cuando cargás tu nota de laboratorio y llegás a ${regla.minimoLaboratorio ?? regla.minimoTeoria} %.`
                    : `Aparece cuando cargás todas las notas y llegás a ${regla.minimoTeoria} % en teoría${resultado.laboratorio ? ` y ${regla.minimoLaboratorio ?? regla.minimoTeoria} % en laboratorio` : ''}.`
                : datos.firmaGuardada != null
                  ? `Firma guardada: ${pct(datos.firmaGuardada)}.`
                  : 'Es el promedio que cuenta para el final.'}
            </Text>
          </>
        )}
      </Tarjeta>
      {!combinado && (
        <Boton
          texto={datos.firmaGuardada != null && datos.firmaGuardada === promedio ? 'Firma guardada' : 'Guardar firma'}
          icono="ribbon-outline"
          onPress={guardarMiFirma}
          cargando={guardandoFirma}
          deshabilitado={!puedeGuardar || datos.firmaGuardada === promedio}
        />
      )}
      {!combinado && !firmaConAsistencia && promedio != null && (
        <Mensaje tipo="info" texto="Con la asistencia que contaste no llegás al mínimo para guardar la firma." />
      )}
      {!combinado && puedeGuardar && (sinMarcarTeoria || sinMarcarLab) && datos.firmaGuardada !== promedio && (
        <Text style={[s.filaDetalle, { marginTop: -espacio.s }]}>Damos por cumplida la asistencia mínima.</Text>
      )}
      {msgFirma && <Mensaje texto={msgFirma.texto} tipo={msgFirma.tipo} />}
      {msgFirma?.tipo === 'exito' && (
        <Boton texto="Ver finales de esta materia" variante="secundario" icono="ribbon-outline" onPress={() => abrirPantalla(`/materia/${materia.id}?vista=finales`)} estilo={{ marginTop: espacio.s }} />
      )}

      {/* Art. 46 a): para optar al recuperatorio hay que haber cumplido la asistencia. */}
      {!combinado && !datos.semestreOpuesto && !datos.recuperado && !tieneRecuperatorio && !pendientesTeoria && puedeRecuperar(resultado.teoria) && sinFaltaDeAsistencia && (
        <Mensaje tipo="info" texto={`Tu promedio teórico está entre ${ajustes().recuperacionDesde} y ${regla.minimoTeoria} %: podés rendir el recuperatorio en el 1.er llamado de finales. Se registra en el historial del primer llamado y conservás tus finales. Si sacás ${ajustes().recuperacionMinimo} % o más, reemplaza tu parcial más bajo. Cargalo como "Recuperación (Recu)".`} />
      )}
      {regularizado && (
        <Mensaje tipo="exito" texto="Regularización aplicada: ocupa el lugar del parcial que faltaste. Se registra en el historial del llamado en que la rendiste y conservás tus finales." />
      )}
      {!regularizado && !datos.evaluacionesDb.some(esRegularizacion) && datos.evaluacionesDb.filter((e) => esParcialTeorico(e) && !e.rendida).length === 1 && (
        <Mensaje tipo="info" texto='Si faltás a ese parcial, no cuenta como cero: podés rendir la regularización en el 1.º o 2.º llamado de finales. Se registra en el historial de ese llamado y conservás tus finales. Cargala como "Regularización". Con dos faltas no se puede regularizar.' />
      )}
      {datos.recuperado && (
        <Mensaje tipo="exito" texto={`Recuperación aplicada: reemplazó tu parcial más bajo. Ahora necesitás un promedio de firma de ${ajustes().pgMinimoRecuperado} % o más.`} />
      )}

      {situacion.tipo === 'perdida' && (
        <>
          <Seccion>Volver a cursar</Seccion>
          <Tarjeta>
            <VolverACursar materiaId={materia.id} conLaboratorio={usaLaboratorio(datos.evaluacionesDb, materia.tiene_laboratorio)} anioPlan={datos.anioPlan} motivo={situacion.motivo} laboratorioDeNuevo={situacion.laboratorioDeNuevo} sinOpuesto={situacion.sinOpuesto} enOpuesto={datos.semestreOpuesto} onHecho={recargar} />
          </Tarjeta>
        </>
      )}

      {(!resultado.asistencia.noAplica || resultado.asistenciaLab) && <Seccion>Asistencia</Seccion>}
      {/* Solo de laboratorio (Art. 35): no hay clases de teoría, así que no se pide esa asistencia. */}
      {!resultado.asistencia.noAplica && (
        <TarjetaAsistencia
          titulo={conLab && regla.minimoAsistenciaLab != null ? 'Teoría' : 'Clases'}
          materiaId={materia.id}
          componente="teoria"
          valor={datos.asistencia}
          r={resultado.asistencia}
          onGuardado={(a) => actualizarAsistencia('teoria', a)}
          antesDeCambiar={antesDeCambiar}
          ayuda="¿Recursás en el semestre opuesto? Ya cumpliste la asistencia en tu cursada anterior: marcala."
        />
      )}
      {resultado.asistenciaLab && (
        <TarjetaAsistencia titulo="Laboratorio" materiaId={materia.id} componente="laboratorio" valor={datos.asistenciaLab} r={resultado.asistenciaLab} onGuardado={(a) => actualizarAsistencia('laboratorio', a)} antesDeCambiar={antesDeCambiar} />
      )}

      <FormEvaluacion
        visible={editando != null}
        evaluacion={editando === 'nueva' ? null : editando}
        evaluaciones={datos.evaluacionesDb}
        tipoNuevo={tipoNuevo}
        onCerrar={() => setEditando(null)}
        onGuardado={() => {
          setEditando(null);
          recargar();
        }}
        materiaId={materia.id}
        sinRecuperatorio={datos.semestreOpuesto}
        cursaOpuesto={datos.semestreOpuesto}
        nivel={materia.semestre}
        permiteFalte
        antesDeGuardar={antesDeCambiar}
        otrasRecuRegu={datos.evaluacionesDb.filter((e) => (esRecuperatorio(e) || esRegularizacion(e)) && e.rendida && (editando === 'nueva' || e.id !== editando?.id)).length}
      />

      <PreguntaFinClases
        materiaId={materia.id}
        nombre={materia.nombre}
        clases={clasesEnAgenda}
        onCerrar={() => setClasesEnAgenda(0)}
        onQuitada={() => setMsgFirma({ tipo: 'exito', texto: `Listo. Tu firma en ${materia.nombre} es ${pct(promedio)} y la quitamos de tu agenda.` })}
        onError={(texto) => setMsgFirma({ tipo: 'error', texto })}
      />
    </Pantalla>
  );
}

function BloqueComponente({ titulo, r, yaFirmada }: { titulo: string; r: ResultadoComponente; yaFirmada?: boolean }) {
  const color = r.asegurado ? colores.verde : r.imposible ? colores.rojo : r.actual != null && r.actual >= r.minimo ? colores.verde : colores.amarillo;
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text style={s.filaTitulo}>{titulo}</Text>
        <Text style={{ fontFamily: fuentes.bold, fontSize: 22, color: r.actual == null ? colores.textoSuave : color }}>{pct(r.actual)}</Text>
      </View>
      <BarraProgreso valor={r.actual} marca={r.minimoReglamento ?? r.minimo} color={r.actual == null ? colores.linea : color} fondo={fondos.lineaSuave} alto={10} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
        <Text style={s.filaDetalle}>Mínimo {pct(r.minimoReglamento ?? r.minimo)}{r.minimoReglamento != null ? ` - con recuperatorio alcanza un promedio general de ${ajustes().pgMinimoRecuperado} %` : ''}</Text>
        <Text style={[s.filaDetalle, { fontFamily: fuentes.semibold, color }]}>
          {r.asegurado ? 'Asegurado' : yaFirmada ? '' : r.imposible ? 'Ya no alcanza' : r.necesario != null ? `Necesitás ${pct(r.necesario)} en lo que falta` : ''}
        </Text>
      </View>
    </View>
  );
}

function TarjetaAsistencia({ titulo, materiaId, componente, valor, r, onGuardado, ayuda, antesDeCambiar }: {
  titulo: string; materiaId: string; componente: ComponenteDb; valor: AsistenciaDb | null; r: ResultadoAsistencia; onGuardado: (a: AsistenciaDb) => void; ayuda?: string;
  antesDeCambiar?: () => Promise<void>;
}) {
  const miCuenta = useCuenta();
  // Casilla "Cumplí la asistencia mínima" por defecto; contar las clases es opcional.
  const [contando, setContando] = useState(esAsistenciaContada(valor));
  // Las clases contadas, también las que quedaron guardadas debajo de la casilla marcada.
  const sinCasilla = asistenciaSinCasilla(valor);
  const contada = esAsistenciaContada(sinCasilla) ? sinCasilla : null;
  const [dictadas, setDictadas] = useState(contada?.clases_dictadas ?? 0);
  const [asistidas, setAsistidas] = useState(contada?.clases_asistidas ?? 0);
  const [totales, setTotales] = useState(contada?.clases_totales ?? 0);
  // Solo se guarda lo que el estudiante tocó (al pasar de la casilla a contar no se borra nada).
  const [tocado, setTocado] = useState(false);
  const [guardandoCasilla, setGuardandoCasilla] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendiente = useRef<(() => Promise<void>) | null>(null);
  // Guardados que todavía no terminaron: mientras haya alguno, lo guardado va detrás de lo que se ve.
  const enCurso = useRef(0);
  const cumplida = esAsistenciaCumplida(valor);

  const guardar = async (a: { clases_dictadas: number; clases_asistidas: number; clases_totales: number | null; origen: OrigenAsistencia | null }) => {
    enCurso.current += 1;
    try {
      await antesDeCambiar?.();
      await guardarAsistencia(miCuenta, materiaId, componente, a);
      setError(null);
      onGuardado({ usuario_id: valor?.usuario_id ?? '', materia_id: materiaId, componente, ...a });
    } finally {
      enCurso.current -= 1;
    }
  };

  // Contador: guarda solo, medio segundo después del último toque.
  useEffect(() => {
    if (!tocado) return;
    if (temporizador.current) clearTimeout(temporizador.current);
    const a = asistenciaContada(dictadas, asistidas, totales || null);
    pendiente.current = async () => {
      pendiente.current = null;
      try {
        await guardar(a);
      } catch (e) {
        setError(textoError(e, 'No se pudo guardar.'));
      }
    };
    temporizador.current = setTimeout(() => pendiente.current?.(), 500);
    return () => {
      if (temporizador.current) clearTimeout(temporizador.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dictadas, asistidas, totales, tocado]);

  // Lo guardado cambió por otro lado (por ejemplo, volvió a cursar y se borró): los contadores
  // muestran eso, si no hay nada tocado sin guardar. Si no, volvería la cuenta de la cursada anterior.
  useEffect(() => {
    if (pendiente.current || enCurso.current > 0) return;
    const n = { d: contada?.clases_dictadas ?? 0, a: contada?.clases_asistidas ?? 0, t: contada?.clases_totales ?? 0 };
    if (n.d === dictadas && n.a === asistidas && n.t === totales) return;
    // Sin toque: ponerlos al día no es un cambio del estudiante y no se vuelve a guardar.
    setTocado(false);
    setDictadas(n.d);
    setAsistidas(n.a);
    setTotales(n.t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contada?.clases_dictadas, contada?.clases_asistidas, contada?.clases_totales]);

  // Al cambiar de modo: guarda lo que quedó pendiente del contador y no vuelve a guardar sin un toque nuevo.
  const cambiarModo = async (contar: boolean) => {
    if (temporizador.current) clearTimeout(temporizador.current);
    setTocado(false);
    setContando(contar);
    await pendiente.current?.();
  };

  const marcar = async () => {
    vibrar();
    setGuardandoCasilla(true);
    try {
      // La casilla no pisa las clases contadas: al desmarcarla vuelven, y se muestran.
      const cargada = dictadas > 0 ? asistenciaContada(dictadas, asistidas, totales || null) : sinCasilla;
      await guardar(cumplida ? cargada ?? { ...ASISTENCIA_VACIA } : marcarCumplida(cargada));
      if (cumplida && dictadas > 0) setContando(true);
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar.'));
    } finally {
      setGuardandoCasilla(false);
    }
  };

  const cambiar = (f: () => void) => {
    setTocado(true);
    f();
  };

  const sem = coloresSemaforo[r.semaforo];
  return (
    <Tarjeta>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: espacio.m }}>
        <Text style={s.filaTitulo}>{titulo}</Text>
        {contando && cumplida ? (
          <Insignia texto={`Cumplida - mín. ${r.minimo} %`} color={sem.texto} fondo={sem.fondo} />
        ) : contando || porcentajeEscrito(valor) != null ? (
          <Insignia texto={r.porcentaje == null ? 'Sin datos' : `${pct(r.porcentaje)} - mín. ${r.minimo} %`} color={sem.texto} fondo={sem.fondo} />
        ) : (
          <Insignia texto={`Mínimo ${r.minimo} %`} color={colores.gris} fondo={fondos.grisFondo} />
        )}
      </View>
      {!contando ? (
        <>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: cumplida, disabled: guardandoCasilla }}
            disabled={guardandoCasilla}
            onPress={marcar}
            style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.m, paddingVertical: espacio.s }}
          >
            <View style={{ width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: cumplida ? colores.marinoFijo : colores.linea, backgroundColor: cumplida ? colores.marinoFijo : fondos.superficieBlanca, alignItems: 'center', justifyContent: 'center' }}>
              {cumplida && <Ionicons name="checkmark" size={18} color={colores.blanco} />}
            </View>
            <Text style={[s.cuerpo, { flex: 1 }]}>Cumplí la asistencia mínima</Text>
          </Pressable>
          {esAsistenciaSupuesta(valor) && (
            <Text style={[s.filaDetalle, { marginTop: 4 }]}>No la cargaste: al guardar la firma la dimos por cumplida. Marcala o contá tus clases si querés dejarla registrada.</Text>
          )}
          {porcentajeEscrito(valor) != null && (
            <Text style={[s.filaDetalle, { marginTop: 4 }]}>Pusiste {pct(porcentajeEscrito(valor))} de asistencia en la pantalla de la materia.</Text>
          )}
          {ayuda ? <Text style={[s.filaDetalle, { marginTop: 4 }]}>{ayuda}</Text> : null}
          <Enlace texto="Prefiero contar mis clases" onPress={() => cambiarModo(true)} />
        </>
      ) : (
        <>
          <FilaContador texto="Clases dictadas" valor={dictadas} onCambio={(n) => cambiar(() => { setDictadas(n); if (asistidas > n) setAsistidas(n); })} />
          <FilaContador texto="Fuiste a" valor={asistidas} onCambio={(n) => cambiar(() => setAsistidas(n))} max={dictadas} />
          <FilaContador texto="Total del semestre" ayuda="Opcional, para saber cuántas faltas te quedan" valor={totales} onCambio={(n) => cambiar(() => setTotales(n))} />
          {r.faltasDisponibles != null && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s, backgroundColor: sem.fondo, borderRadius: radio.m, padding: espacio.m, marginTop: espacio.s }}>
              <Ionicons name={r.faltasDisponibles < 0 ? 'alert-circle' : 'calendar-clear'} size={18} color={sem.texto} />
              <Text style={{ fontFamily: fuentes.semibold, fontSize: 14, color: sem.texto, flex: 1 }}>
                {r.faltasDisponibles < 0
                  ? `Te pasaste por ${-r.faltasDisponibles} ${-r.faltasDisponibles === 1 ? 'falta' : 'faltas'}`
                  : r.faltasDisponibles === 0
                    ? 'No podés faltar más'
                    : `Podés faltar ${r.faltasDisponibles} ${r.faltasDisponibles === 1 ? 'clase' : 'clases'} más`}
              </Text>
            </View>
          )}
          <Enlace texto="Mejor marco solo que la cumplí" onPress={() => cambiarModo(false)} />
        </>
      )}
      <Mensaje texto={error} />
    </Tarjeta>
  );
}

function FilaContador({ texto: t, ayuda, valor, onCambio, max }: { texto: string; ayuda?: string; valor: number; onCambio: (n: number) => void; max?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: espacio.s, gap: espacio.m }}>
      <View style={{ flex: 1 }}>
        <Text style={s.cuerpo}>{t}</Text>
        {ayuda ? <Text style={s.filaDetalle}>{ayuda}</Text> : null}
      </View>
      <Contador valor={valor} onCambio={onCambio} max={max} etiqueta={t} />
    </View>
  );
}
