/**
 * Finales de una materia (rediseño de Josie, 2026-11-25): un resumen de
 * cómo va ("Mis finales", "Resultado pendiente", "Recursada pendiente"…),
 * los aplazos registrados, el botón para registrar el resultado de una mesa
 * y el historial de todo lo que rindió.
 *
 * Cada resultado se carga en una hoja: semestre, llamado y qué pasó en esa
 * mesa (rendí y tengo la nota, rendí y espero la nota, estuve ausente). Con
 * el promedio de firma guardado, el final se carga en porcentaje y la nota
 * sale sola (0,4 × firma + 0,6 × final, Art. 57); si no, la nota directa.
 *
 * El Recu y la Regu se cargan en "Parciales y firma": acá aparecen en el historial
 * y no gastan un final. Con tres aplazos en la cursada (Art. 62) o la firma
 * vencida hay que volver a cursar: el botón pasa a "Recursar materia" (se
 * puede deshacer desde la materia). En esos dos casos el Art. 62 pide cursar
 * de nuevo teoría y práctica; si a la persona le confirmaron que le conservan
 * el laboratorio, lo puede elegir.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { borrarResultadoFinal, cargarFinales, finalesYa, guardarResultadoFinal, recursarMateria, type DatosResultado } from '../datos/academico';
import { sinOpuestoEnPlan, VolverACursar } from './volver-a-cursar';
import {
  APLAZOS_PARA_RECURSAR, aplazosDeLaCursada, finalesSinUbicar, LLAMADOS_POR_MATERIA, llamadosRestantes, llamadosUsados, nombreLlamado, nombreSemestre, notaDelLlamado, periodoDe,
  esFinalRendido, esSemestreOpuesto, otroPeriodoConLugar, textoSemestreElegido, periodoDelOpuesto, numeroSemestre, periodosParaFinales, puedeSerDeAntes, semestreOpuesto as calcularOpuesto, tituloResultado, tituloSemestre, vigenciaPorConfirmar,
} from '../lib/finales';
import { ajustes } from '../lib/ajustes-reglamento';
import { calificacionFinal, CONCEPTO, finalesNecesarios, finalNecesario, type Nota } from '../lib/reglamento-fcq';
import type { ExamenFinalDb } from '../lib/tipos-db';
import { colores, espacio, fondos, fuentes, radio } from '../tema';
import { pct } from './academico';
import { Boton, Campo, Enlace, Fila, Hoja, Insignia, Mensaje, Opcion, s, Seccion, Segmentado, Tarjeta } from './ui';
import { vibrar } from './movimiento';
import { CampoFechaHora, leerTextoFecha, textoFecha } from './fecha';
import { esErrorDeRed, textoError } from '../lib/errores';
import { avisoSinConexion } from '../lib/cache';
import { esDeEstaCuenta, guardarCache, leerCache, sellar } from '../datos/cache';
import { useCuenta } from './useCuenta';
import { abrirPantalla } from './Transformacion';
import { Despliega, Filas } from './cambio';

/** Porcentaje con dos decimales: junto al límite de aprobación, uno solo engaña (65,84 se vería 65,8). */
const pct2 = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2).replace('.', ',').replace(/0$/, '')} %`;

/** null si está vacío; NaN si no es un número (se marca como inválido, no como vacío). */
const num = (t: string) => (t.trim() === '' ? null : Number(t.replace(',', '.').trim()));

const firmaValida = (t: string) => {
  const f = num(t);
  return f != null && Number.isFinite(f) && f >= 0 && f <= 100;
};

const fechaValida = (t: string) => {
  if (!t.trim()) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t.trim())) return false;
  const d = new Date(`${t.trim()}T12:00:00`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t.trim();
};

const esParcialEnFinales = (f: Pick<ExamenFinalDb, 'tipo'>) => f.tipo === 'recuperatorio' || f.tipo === 'regularizacion';

/** Del más nuevo al más viejo. */
const ordenHistorial = (a: ExamenFinalDb, b: ExamenFinalDb) =>
  (b.periodo ?? '').localeCompare(a.periodo ?? '') || (b.llamado ?? 0) - (a.llamado ?? 0) || b.created_at.localeCompare(a.created_at);

type QuePaso = 'nota' | 'aplazo' | 'espera' | 'ausente';
/** Hoja de resultado: null cerrada; `fila` null para uno nuevo. */
/** otroSemestre: se pidió un semestre distinto del que está lleno (M17). */
type HojaAbierta = { fila: ExamenFinalDb | null; otroSemestre?: string } | null;

export function TarjetaFinales({ actualizando = false, sinConexion = false, materiaId, conLaboratorio = true, nivel, firma: firmaGuardadaEnMateria, firmaEstimada, aprobada, firmada, loQueLleva, avisoFirma, fechas, onGuardado, onSoloNota, onIrAParciales, semestreOpuesto, anioPlan, periodoFirma, onGuardarFirma }: {
  /** La materia en pantalla es de antes de algo que guardaste y se está actualizando: no se registra encima. */
  actualizando?: boolean;
  /** Sin red: lo de antes no se puede actualizar todavía. */
  sinConexion?: boolean;
  materiaId: string;
  /** La materia tiene laboratorio: si no, al recursar no se habla de conservarlo. */
  conLaboratorio?: boolean;
  /** Guarda la firma escrita acá. Falla con el motivo si las notas no la respaldan. */
  onGuardarFirma: (firma: number) => Promise<void>;
  /** Nivel de la materia: define si un semestre es el normal (el suyo) o el opuesto. */
  nivel?: number | null;
  /** Cursa en el semestre opuesto: sin Recu y con los llamados que le quedan. */
  semestreOpuesto?: boolean;
  anioPlan?: number | null;
  /** Semestre en que firmó (para ofrecer los semestres de finales). */
  periodoFirma?: string | null;
  /** Promedio de firma guardado (0 a 100), o null. */
  firma: number | null;
  /** Firma calculada con las notas cargadas, todavía sin guardar. */
  firmaEstimada?: number | null;
  /** El promedio de lo que lleva, aunque todavía no alcance para la firma: solo para calcular cuánto necesitaría. */
  loQueLleva?: number | null;
  /** Por ejemplo, que con lo que lleva todavía no firma. */
  avisoFirma?: string;
  /** Las fechas de final publicadas: van entre lo que necesitás y tus intentos. */
  fechas?: ReactNode;
  /** Ya aprobada: no se ofrece volver a cursar. */
  aprobada?: boolean;
  /** La materia está firmada: en el semestre opuesto conserva la firma y sus parciales. */
  firmada?: boolean;
  /** Después de guardar: recargar la materia (estado y nota). */
  onGuardado: (firma: number | null) => void;
  /** Aprobada sin los finales: cargar solo la nota (fila al final). */
  onSoloNota?: () => void;
  /** Abre "Parciales y firma" de esta misma materia. */
  onIrAParciales?: () => void;
}) {
  // La firma recién guardada acá aparece al toque, sin esperar la recarga.
  const [firmaNueva, setFirmaNueva] = useState<number | null>(null);
  const firma = firmaGuardadaEnMateria ?? firmaNueva ?? firmaEstimada ?? null;
  // Sin firma y sin estar firmada: se arma en "Parciales y firma". Ya firmada (o con laboratorio combinado) se puede escribir el porcentaje acá.
  const irAParciales = firma == null && !!onIrAParciales && !firmada;
  const esEstimada = firmaGuardadaEnMateria == null && firmaNueva == null && firmaEstimada != null;
  const [todos, setTodos] = useState<ExamenFinalDb[] | null>(() => finalesYa(materiaId));
  const [msg, setMsg] = useState<{ texto: string; tipo: 'error' | 'exito' } | null>(null);
  const [hoja, setHoja] = useState<HojaAbierta>(null);
  const [hojaFirma, setHojaFirma] = useState(false);
  const [hojaRecursar, setHojaRecursar] = useState<'obligatoria' | 'elegir' | null>(null);
  // Aviso cuando los 3 llamados de este semestre ya están cargados.
  const [hojaLlena, setHojaLlena] = useState(false);
  // Un final de antes de recursar: no se edita, pero sí se puede eliminar.
  const [anteriorAbierto, setAnteriorAbierto] = useState<ExamenFinalDb | null>(null);

  // Error al leer los finales: un solo estado con Reintentar (no "Cargando…" junto a un error).
  // Sin conexión se muestra lo último guardado en el celular, con su fecha, y no se registra nada nuevo.
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [reintentando, setReintentando] = useState(false);
  const [errorDeRed, setErrorDeRed] = useState(false);
  const recargar = useCallback(
    () => {
      const sello = sellar();
      return cargarFinales(materiaId).then(
        (f) => {
          // Llegó tarde, con otra cuenta abierta: no se muestra ni se guarda.
          if (!esDeEstaCuenta(sello)) return;
          setTodos(f);
          setErrorCarga(null);
          setErrorDeRed(false);
          void guardarCache(`finales:${materiaId}`, f, sello);
        },
        async (e) => {
          const red = esErrorDeRed(e);
          const guardado = red ? await leerCache<ExamenFinalDb[]>(`finales:${materiaId}`) : null;
          if (!esDeEstaCuenta(sello)) return;
          setErrorDeRed(red);
          if (guardado) {
            setTodos((t) => t ?? guardado.valor);
            setErrorCarga(avisoSinConexion(guardado.guardado));
          } else setErrorCarga(textoError(e, 'No se pudieron cargar los finales.'));
        },
      );
    },
    [materiaId],
  );
  const reintentar = async () => {
    setReintentando(true);
    await recargar();
    setReintentando(false);
  };
  useEffect(() => {
    recargar();
  }, [recargar]);

  // Solo los de la cursada actual se editan; los de antes de recursar quedan como dato.
  const finales = useMemo(() => todos?.filter((f) => !f.cursada_anterior) ?? [], [todos]);
  const anteriores = useMemo(() => [...(todos?.filter((f) => f.cursada_anterior) ?? [])].sort(ordenHistorial), [todos]);
  const historial = useMemo(() => [...finales].sort(ordenHistorial), [finales]);
  const cursada = aplazosDeLaCursada(finales);
  // Art. 49 y 62: la firma vence tras dos periodos en que se OFRECE la
  // materia. La app no sabe cuándo se ofreció: solo pide confirmarlo.
  const porConfirmar = !aprobada && !cursada.debeRecursar ? vigenciaPorConfirmar(finales, periodoDe()) : null;
  const recursar = !aprobada && cursada.debeRecursar;
  // Importados del extracto sin semestre ni llamado: el saldo queda sin calcular.
  const sinUbicar = finalesSinUbicar(finales);
  const restantes = llamadosRestantes(finales);
  const pendiente = historial.find((f) => f.tipo === 'pendiente') ?? null;
  const opuesto = calcularOpuesto({ finales, aprobada, sinOpuestoEnPlan: sinOpuestoEnPlan(anioPlan) });
  // Con la firma, o si todavía no la tiene, con lo que lleva.
  const paraCalcular = firma ?? loQueLleva ?? null;
  const usados = llamadosUsados(finales);
  // Los 3 llamados de este semestre ya tienen algo cargado (aplazo, nota, ausente, pendiente, Recu o Regu).
  // En la recursada del semestre opuesto los finales nuevos cuentan en el semestre opuesto, no en el de antes.
  const periodoNuevo = semestreOpuesto ? periodoDelOpuesto(nivel, periodoDe()) : periodoDe();
  const delSemestre = useMemo(
    () => Array.from({ length: LLAMADOS_POR_MATERIA }, (_, i) => finales.find((f) => f.periodo === periodoNuevo && f.llamado === i + 1)).filter((f): f is ExamenFinalDb => !!f),
    [finales, periodoNuevo],
  );
  const semestreLleno = delSemestre.length === LLAMADOS_POR_MATERIA;
  // Si todavía puede, el botón dice "Tomar semestre opuesto"; en el opuesto (o sin finales para él), "Volver a cursar la materia".
  const ofreceOpuesto = opuesto.puede && !semestreOpuesto;
  const textoOtraCursada = ofreceOpuesto ? 'Tomar semestre opuesto' : 'Volver a cursar la materia';
  const abrirOtraCursada = () => {
    setHojaLlena(false);
    // Abrir lo siguiente cuando esta ventana ya se cerró (en iOS dos Modal juntos fallan).
    setTimeout(() => setHojaRecursar('elegir'), 350);
  };
  const grupos = useMemo(() => agruparPorSemestre(historial, nivel, aprobada), [historial, nivel, aprobada]);

  const titulo = aprobada
    ? 'Tus finales'
    : recursar
      ? 'Recursada pendiente'
      : porConfirmar
        ? 'Revisá la vigencia de tu firma'
        : pendiente
        ? 'Resultado pendiente'
        : 'Tus intentos';

  const alGuardar = (texto: string) => {
    setHoja(null);
    vibrar('exito');
    setMsg({ tipo: 'exito', texto });
    recargar();
    onGuardado(firma);
  };

  const puedeRegistrar = todos != null && !errorCarga && !aprobada && !recursar && !pendiente && !actualizando;
  // Sin firma no se rinde el final (Art. 43): no se muestran "3 de 3 disponibles"
  // como si ya estuviera habilitado. Registrar sirve para un final de antes (historial).
  const sinFirma = todos != null && !aprobada && !recursar && !firmada && firma == null && usados === 0 && sinUbicar.length === 0 && !pendiente;

  // Sin datos para mostrar: solo el error y Reintentar.
  if (todos == null && errorCarga) {
    return (
      <Tarjeta>
        <Text style={{ fontFamily: fuentes.semibold, fontSize: 17, color: colores.texto }}>No pudimos cargar tus finales</Text>
        <Mensaje tipo="error" texto={errorCarga} />
        <Boton texto="Reintentar" icono="refresh" variante="secundario" compacto cargando={reintentando} onPress={reintentar} estilo={{ marginTop: espacio.s, alignSelf: 'flex-start' }} />
      </Tarjeta>
    );
  }

  return (
    <>
      {todos != null && errorCarga && (
        <View style={{ marginBottom: espacio.s }}>
          <Mensaje tipo="info" texto={errorDeRed ? `${errorCarga} Hasta que vuelva la conexión no se pueden registrar finales.` : `No pudimos actualizar tus finales: ${errorCarga} Hasta actualizarlos no se pueden registrar finales.`} />
          <Boton texto="Reintentar" icono="refresh" variante="fantasma" compacto cargando={reintentando} onPress={reintentar} estilo={{ alignSelf: 'flex-start' }} />
        </View>
      )}
      {!aprobada && !recursar && (
        <CuantoNecesitas
          firma={paraCalcular}
          estado={firma == null ? 'lleva' : esEstimada ? 'sin-guardar' : 'guardada'}
          aviso={firma == null ? avisoFirma : undefined}
          irAParciales={irAParciales}
          onFirma={() => (irAParciales ? onIrAParciales!() : setHojaFirma(true))}
          onEscribirFirma={() => setHojaFirma(true)}
        />
      )}
      {!aprobada && !recursar && fechas}
      <Seccion>{titulo}</Seccion>
      <Tarjeta>
        {aprobada ? (
          <>
            <Text style={{ fontFamily: fuentes.semibold, fontSize: 17, color: colores.texto }}>Materia aprobada</Text>
            <Text style={[s.filaDetalle, { marginTop: 2 }]}>Tus finales quedan en el historial.</Text>
          </>
        ) : sinFirma ? (
          <Text style={s.filaDetalle}>{`Cuando firmes vas a poder rendir el final, con hasta ${LLAMADOS_POR_MATERIA} intentos. Si ya rendiste uno antes, registralo para tu historial.`}</Text>
        ) : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espacio.s }}>
              <Text style={{ flex: 1, fontFamily: fuentes.semibold, fontSize: 17, color: colores.texto }}>
                {todos == null ? 'Cargando tus finales…'
                  : recursar ? `Tenés ${APLAZOS_PARA_RECURSAR} aplazos`
                  : restantes == null ? 'Intentos sin calcular'
                  : restantes === 0 ? 'No te quedan intentos'
                  : `Te ${restantes === 1 ? 'queda' : 'quedan'} ${restantes} de ${LLAMADOS_POR_MATERIA}`}
              </Text>
              {pendiente && !recursar && <Insignia texto="Esperás una nota" />}
            </View>
            <BarrasLlamados finales={finales} />
            {todos != null && (recursar || restantes == null) && (
              <Text style={[s.filaDetalle, { marginTop: espacio.s }]}>
                {recursar
                  ? `Con ${APLAZOS_PARA_RECURSAR} aplazos hay que cursarla de nuevo${conLaboratorio ? ', teoría y laboratorio' : ''} (Art. 62).`
                  : `${sinUbicar.length === 1 ? 'Falta ubicar un final' : 'Faltan ubicar finales'}: sin semestre y llamado no calculamos cuántos te quedan.`}
              </Text>
            )}
            {!recursar && cursada.aplazos > 0 && opuesto.puede && <Text style={[s.filaDetalle, { marginTop: espacio.s }]}>También podés rendir en semestre opuesto.</Text>}
          </>
        )}
      </Tarjeta>

      {/* Ya aprobada no hace falta ubicar nada: no quedan finales por contar. */}
      {!aprobada && sinUbicar.length > 0 && (
        <Mensaje
          tipo="info"
          texto={`${sinUbicar.length === 1 ? 'Falta ubicar 1 final' : `Faltan ubicar ${sinUbicar.length} finales`}: ${sinUbicar.length === 1 ? 'no tiene' : 'no tienen'} semestre ni llamado. Tocalo en el historial y elegí cuándo lo rendiste, o marcá que es de cuando cursaste la materia antes. La nota ya cuenta en tu promedio.`}
        />
      )}
      {!aprobada && !recursar && sinUbicar.length === 0 && cursada.aplazos === LLAMADOS_POR_MATERIA - 1 && (
        <Mensaje tipo="info" texto="Si volvés a aplazar, te corresponde recursar la materia completa." />
      )}
      {porConfirmar && (
        <>
          <Mensaje
            tipo="info"
            texto={`Según tus registros usaste llamados en ${porConfirmar.periodos.map(nombreSemestre).join(' y ').toLowerCase()} sin aprobar. La firma vence después de dos periodos en que se ofrece la materia (Art. 49 y 62), y eso no lo sabemos: confirmalo en Secretaría Académica. Si te dijeron que venció, recursá desde acá.`}
          />
          {!errorCarga && <Enlace ancho texto="Me confirmaron que venció: volver a cursar" onPress={() => setHojaRecursar('obligatoria')} />}
        </>
      )}
      {recursar && !errorCarga && <Boton texto="Recursar materia" onPress={() => setHojaRecursar('obligatoria')} estilo={{ marginTop: espacio.m }} />}
      {msg && <Mensaje texto={msg.texto} tipo={msg.tipo} />}

      {!aprobada && !recursar && !errorCarga && pendiente && <Boton texto="Completar nota" icono="create-outline" onPress={() => setHoja({ fila: pendiente })} estilo={{ marginTop: espacio.m }} />}
      {actualizando && todos != null && !errorCarga && !aprobada && !recursar && !pendiente && (
        <Text style={[s.filaDetalle, { marginTop: espacio.m }]} accessibilityLiveRegion="polite">{sinConexion ? 'Sin conexión: lo que ves es de antes de tu último cambio. Cuando vuelva la red vas a poder registrar.' : 'Actualizando tus datos… En un momento podés registrar.'}</Text>
      )}
      {puedeRegistrar && <Boton texto="Registrar un final" icono="add" onPress={() => (semestreLleno ? setHojaLlena(true) : setHoja({ fila: null }))} estilo={{ marginTop: espacio.m }} />}
      {/* Única alternativa a "Registrar un final": quien solo sabe su nota final. */}
      {todos != null && !errorCarga && !aprobada && !recursar && onSoloNota && !actualizando && <Enlace ancho texto="Solo sé mi nota final" onPress={onSoloNota} />}

      {/* Sin nada registrado no hay historial que mostrar. */}
      {(historial.length > 0 || anteriores.length > 0) && <Seccion>Historial</Seccion>}
      {grupos.map((g) => (
        <View key={g.periodo ?? 'sin'}>
          <View style={{ marginTop: espacio.m, marginBottom: espacio.xs, marginLeft: 4 }}>
            <Text style={{ fontFamily: fuentes.bold, fontSize: 16, color: colores.texto }} accessibilityRole="header">{g.titulo}</Text>
            <Text style={s.filaDetalle}>{g.detalle}</Text>
          </View>
          <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
            <Filas>{g.filas.map((f, i) => (
              <FilaResultado
                key={f.id}
                f={f}
                ultima={i === g.filas.length - 1}
                conLinea={i < g.filas.length - 1}
                aprobada={aprobada}
                // El Recu y la Regu se cambian desde "Parciales y firma".
                onPress={() => (esParcialEnFinales(f) ? (onIrAParciales ? onIrAParciales() : abrirPantalla(`/firma/${materiaId}`)) : errorCarga ? undefined : setHoja({ fila: f }))}
                soloLectura={!!errorCarga && !esParcialEnFinales(f)}
              />
            ))}</Filas>
          </Tarjeta>
        </View>
      ))}
      {anteriores.length > 0 && (
        <View>
          <View style={{ marginTop: espacio.m, marginBottom: espacio.xs, marginLeft: 4 }}>
            <Text style={{ fontFamily: fuentes.bold, fontSize: 16, color: colores.texto }} accessibilityRole="header">Cuando cursaste antes</Text>
            <Text style={s.filaDetalle}>Las notas siguen en tu promedio. No gastan los llamados de ahora. Tocá una para eliminarla si la cargaste por error.</Text>
          </View>
          <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
            <Filas>{anteriores.map((f, i) => (
              <FilaResultado key={f.id} f={f} ultima={i === anteriores.length - 1} conLinea={i < anteriores.length - 1} onPress={errorCarga ? undefined : () => setAnteriorAbierto(f)} soloLectura={!!errorCarga} />
            ))}</Filas>
          </Tarjeta>
        </View>
      )}

      {/* Con algún aplazo se puede elegir volver a cursar antes, por ejemplo en el semestre opuesto. */}
      {!aprobada && !recursar && !porConfirmar && !errorCarga && cursada.aplazos > 0 && (
        <Boton texto={textoOtraCursada} icono="refresh-outline" variante="secundario" onPress={() => setHojaRecursar('elegir')} estilo={{ marginTop: espacio.m }} />
      )}

      <Hoja visible={hojaLlena} titulo="Ya cargaste este semestre" onCerrar={() => setHojaLlena(false)}>
        <Text style={[s.cuerpo, { marginBottom: espacio.m }]}>
          Ya tenés cargados los {LLAMADOS_POR_MATERIA} llamados del {nombreSemestre(periodoNuevo).toLowerCase()}. ¿Querés modificar alguno?
        </Text>
        <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
          {delSemestre.map((f, i) => (
            <FilaResultado
              key={f.id}
              f={f}
              ultima={i === delSemestre.length - 1}
              conLinea={false}
              onPress={() => {
                setHojaLlena(false);
                // Abrir lo siguiente cuando esta ventana ya se cerró (en iOS dos Modal juntos fallan).
                setTimeout(() => (esParcialEnFinales(f) ? (onIrAParciales ? onIrAParciales() : abrirPantalla(`/firma/${materiaId}`)) : setHoja({ fila: f })), 350);
              }}
            />
          ))}
        </Tarjeta>
        <Enlace
          ancho
          texto="Cargar un resultado en otro semestre"
          onPress={() => {
            setHojaLlena(false);
            setTimeout(() => setHoja({ fila: null, otroSemestre: periodoNuevo }), 350);
          }}
        />
        <View style={{ flexDirection: 'row', gap: espacio.s, marginTop: espacio.s }}>
          {!aprobada && !recursar && !porConfirmar && !errorCarga && cursada.aplazos > 0 && (
            <Boton texto={ofreceOpuesto ? 'Tomar opuesto' : 'Volver a cursar'} variante="secundario" onPress={abrirOtraCursada} estilo={{ flex: 2 }} />
          )}
          <Boton texto="Listo" variante="fantasma" onPress={() => setHojaLlena(false)} estilo={{ flex: 1 }} />
        </View>
        <View style={{ height: espacio.l }} />
      </Hoja>

      <HojaAnterior
        fila={anteriorAbierto}
        materiaId={materiaId}
        onCerrar={() => setAnteriorAbierto(null)}
        onBorrado={(m) => {
          setAnteriorAbierto(null);
          alGuardar(m);
        }}
      />

      <HojaResultado
        abierta={hoja}
        materiaId={materiaId}
        finales={finales}
        firma={firma}
        semestreOpuesto={semestreOpuesto}
        nivel={nivel}
        periodoFirma={periodoFirma}
        onCerrar={() => setHoja(null)}
        onGuardado={alGuardar}
      />

      <HojaFirma
        visible={hojaFirma}
        guardarFirma={onGuardarFirma}
        firma={firma}
        onCerrar={() => setHojaFirma(false)}
        onGuardada={(f) => {
          setFirmaNueva(f);
          setHojaFirma(false);
          setMsg({ tipo: 'exito', texto: `Listo. Tu firma es ${pct(f)}.` });
          onGuardado(f);
        }}
      />

      <Hoja visible={hojaRecursar === 'obligatoria'} titulo="¿Recursar materia?" onCerrar={() => setHojaRecursar(null)}>
        <ConfirmarRecursada
          materiaId={materiaId}
          conLaboratorio={conLaboratorio}
          onCancelar={() => setHojaRecursar(null)}
          onHecho={() => {
            setHojaRecursar(null);
            setFirmaNueva(null);
            onGuardado(null);
          }}
        />
      </Hoja>
      <Hoja visible={hojaRecursar === 'elegir'} titulo="Volver a cursar" onCerrar={() => setHojaRecursar(null)}>
        <VolverACursar
          materiaId={materiaId}
          conLaboratorio={conLaboratorio}
          anioPlan={anioPlan}
          conFirma={firmada}
          enOpuesto={!!semestreOpuesto}
          onHecho={() => {
            setHojaRecursar(null);
            setFirmaNueva(null);
            onGuardado(null);
          }}
        />
        <View style={{ height: espacio.l }} />
      </Hoja>
    </>
  );
}

/** Un semestre del historial, con su título explícito (normal u opuesto). */
interface GrupoSemestre { periodo: string | null; titulo: string; detalle: string; filas: ExamenFinalDb[] }

/** Agrupa por semestre (el más nuevo primero). Normal u opuesto sale del nivel de la materia; sin nivel, de lo guardado. */
function agruparPorSemestre(historial: ExamenFinalDb[], nivel: number | null | undefined, aprobada?: boolean): GrupoSemestre[] {
  const mapa = new Map<string | null, ExamenFinalDb[]>();
  for (const f of historial) mapa.set(f.periodo ?? null, [...(mapa.get(f.periodo ?? null) ?? []), f]);
  const grupos: GrupoSemestre[] = [...mapa.entries()].map(([periodo, filas]) => {
    if (periodo == null) {
      const importados = filas.some((f) => f.origen === 'extracto');
      if (aprobada) return { periodo, titulo: importados ? 'Importados del extracto' : 'Sin semestre', detalle: 'Sin semestre ni llamado: ya cuentan en tu promedio.', filas };
      return { periodo, titulo: 'Falta ubicar', detalle: importados ? 'Falta ubicarlos - importados del extracto' : 'Falta ubicarlos: sin semestre ni llamado', filas };
    }
    const opuesto = esSemestreOpuesto(nivel, periodo) ?? (filas.some((f) => f.semestre_opuesto) ? true : null);
    return { periodo, titulo: tituloSemestre(periodo, opuesto), detalle: numeroSemestre(periodo), filas };
  });
  // Los semestres del más nuevo al más viejo; los importados sin semestre, al final.
  return grupos.sort((a, b) => (a.periodo == null ? 1 : 0) - (b.periodo == null ? 1 : 0) || (b.periodo ?? '').localeCompare(a.periodo ?? ''));
}

/** Lo primero de "Final": cuánto hay que sacar para aprobar con 2 y, si se pide, para las otras notas. Abajo, la firma con la que se calcula. */
function CuantoNecesitas({ firma, estado, aviso, irAParciales, onFirma, onEscribirFirma }: {
  firma: number | null;
  /** 'lleva': todavía no hay firma, es el promedio de lo cargado. */
  estado: 'guardada' | 'sin-guardar' | 'lleva';
  aviso?: string;
  irAParciales: boolean;
  onFirma: () => void;
  onEscribirFirma: () => void;
}) {
  const [verOtras, setVerOtras] = useState(false);
  if (firma == null) {
    return (
      <Tarjeta>
        <Text style={{ fontFamily: fuentes.semibold, fontSize: 17, color: colores.texto }}>¿Cuánto necesitás en el final?</Text>
        <Text style={[s.filaDetalle, { marginTop: 2 }]}>{irAParciales ? 'Lo calculamos con tus parciales o con tu porcentaje de firma.' : 'Escribí con qué porcentaje firmaste y te lo calculamos.'}</Text>
        <View style={{ marginTop: espacio.s }}>
          {irAParciales && <Enlace icono="document-text-outline" texto="Cargar mis parciales" onPress={onFirma} />}
          <Enlace icono="create-outline" texto={irAParciales ? 'Ya sé mi porcentaje de firma' : 'Cargar mi firma'} onPress={onEscribirFirma} />
        </View>
      </Tarjeta>
    );
  }
  const tabla = finalesNecesarios(firma);
  const paraDos = tabla[0].necesario;
  return (
    <Tarjeta>
      <Text style={s.filaDetalle}>Para aprobar con 2</Text>
      <Text style={{ fontFamily: fuentes.bold, fontSize: 26, lineHeight: 34, letterSpacing: -0.8, color: colores.texto }}>{paraDos == null ? 'No alcanza' : `Necesitás ${pct2(paraDos)}`}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: espacio.s }}>
        <Text style={s.filaDetalle}>{paraDos == null ? `con una firma de ${pct(firma)}` : 'en el final'}</Text>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: verOtras }} onPress={() => setVerOtras(!verOtras)} hitSlop={12} style={({ pressed }) => ({ paddingVertical: 4, opacity: pressed ? 0.6 : 1 })}>
          <Text style={{ fontFamily: fuentes.semibold, fontSize: 14, color: colores.marino }}>{verOtras ? 'Ocultar las otras notas' : 'Ver las otras notas'}</Text>
        </Pressable>
      </View>
      <Despliega abierto={verOtras}>{verOtras && (
        <View style={{ marginTop: espacio.s }}>
          {tabla.map(({ nota, necesario }) => (
            <FilaNota key={nota} nota={nota} texto={necesario == null ? 'No alcanza' : `${pct2(necesario)} o más`} apagada={necesario == null} />
          ))}
          <Text style={[s.filaDetalle, { marginTop: espacio.s }]}>
            {`Con menos de ${ajustes().finalMinimo}\u00a0% en el final es aplazo. Tu nota es ${ajustes().pesoFirma}\u00a0% de la firma y ${ajustes().pesoFinal}\u00a0% del final.`}
          </Text>
        </View>
      )}</Despliega>
      {aviso && <Text style={[s.filaDetalle, { marginTop: espacio.s }]}>{aviso}</Text>}
      <View style={{ height: 1, backgroundColor: colores.lineaSuave, marginTop: espacio.m }} />
      <Fila
        titulo={estado === 'lleva' ? 'Con lo que llevás' : 'Tu firma'}
        detalle={estado === 'guardada' ? undefined : estado === 'lleva' ? 'Cambia con cada parcial que cargues' : 'Calculada con tus parciales, sin guardar'}
        derecha={(
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s }}>
            <Text style={{ fontFamily: fuentes.semibold, fontSize: 16, color: colores.marino }}>{pct(firma)}</Text>
            <Ionicons name="chevron-forward" size={16} color={colores.textoTenue} />
          </View>
        )}
        etiqueta={`${estado === 'lleva' ? 'Con lo que llevás' : 'Tu firma'}: ${pct(firma)}. ${irAParciales ? 'Ir a Parciales y firma' : estado === 'sin-guardar' ? 'Guardarla' : 'Cambiar'}`}
        onPress={onFirma}
        ultima
      />
      {estado === 'lleva' && <Enlace icono="create-outline" texto="Ya sé mi porcentaje de firma" onPress={onEscribirFirma} />}
    </Tarjeta>
  );
}

/** Tres barritas, una por llamado: rojo si fue aplazo, azul si se usó, vacía si queda libre. */
function BarrasLlamados({ finales }: { finales: ExamenFinalDb[] }) {
  const usados = finales.filter((f) => f.llamado != null && esFinalRendido(f.tipo)).sort((a, b) => (a.periodo ?? '').localeCompare(b.periodo ?? '') || (a.llamado ?? 0) - (b.llamado ?? 0));
  return (
    <View style={{ flexDirection: 'row', gap: espacio.s, marginTop: espacio.m }} accessible={false}>
      {Array.from({ length: LLAMADOS_POR_MATERIA }, (_, i) => {
        const f = usados[i];
        const color = !f ? fondos.cielo : (f.tipo ?? 'final') === 'final' && (f.nota ?? 1) < 2 ? colores.rojo : colores.marino;
        return <View key={i} style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: color, borderWidth: f ? 0 : 1.5, borderColor: colores.marino }} />;
      })}
    </View>
  );
}

function FilaResultado({ f, ultima, conLinea, onPress, soloLectura, aprobada }: { /** Ya aprobada: no se pide ubicar el final. */ aprobada?: boolean; f: ExamenFinalDb; ultima: boolean; conLinea: boolean; onPress?: () => void; soloLectura?: boolean }) {
  const aplazo = (f.tipo ?? 'final') === 'final' && (f.nota ?? 1) < 2;
  const hueco = f.tipo === 'pendiente' || f.tipo === 'ausente';
  const partes = [
    f.llamado ? nombreLlamado(f.llamado) : null,
    f.tipo === 'ausente' ? 'No consume un llamado' : null,
    f.llamado == null ? (f.periodo ? 'Sin llamado' : aprobada ? (f.origen === 'extracto' ? 'Importado del extracto' : 'Sin semestre ni llamado') : f.origen === 'extracto' ? 'Falta ubicar este final - importado del extracto' : 'Falta ubicar este final') : null,
  ].filter(Boolean);
  const titulo = tituloResultado(f);
  return (
    <Pressable
      accessibilityRole={soloLectura ? undefined : 'button'}
      accessibilityLabel={`${titulo}. ${partes.join(', ')}${f.tipo === 'pendiente' ? '. Completar nota' : ''}`}
      disabled={soloLectura}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'flex-start', gap: espacio.m, paddingVertical: espacio.m,
        borderBottomWidth: ultima ? 0 : 1, borderBottomColor: colores.lineaSuave, opacity: pressed ? 0.7 : 1,
      })}
    >
      <View style={{ width: 12, alignItems: 'center', alignSelf: 'stretch' }}>
        <View style={{ width: 12, height: 12, marginTop: 5, borderRadius: 6, backgroundColor: hueco ? 'transparent' : aplazo ? colores.rojo : colores.textoSuave, borderWidth: hueco ? 2.5 : 0, borderColor: colores.textoSuave }} />
        {conLinea && <View style={{ position: 'absolute', top: 22, bottom: -espacio.m - 1, width: 2, backgroundColor: colores.lineaSuave }} />}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fuentes.semibold, fontSize: 16, color: colores.texto }}>{titulo}</Text>
        <Text style={[s.filaDetalle, { marginTop: 2 }]}>{partes.join('. ')}</Text>
        {f.tipo === 'pendiente' && <View style={{ alignSelf: 'flex-start', marginTop: espacio.xs }}><Insignia texto="Completar nota" icono="create-outline" fondo={fondos.cielo} /></View>}
      </View>
      {!soloLectura && <Ionicons name="chevron-forward" size={18} color={colores.textoSuave} style={{ marginTop: 5 }} />}
    </Pressable>
  );
}

/** Un final de una cursada anterior: se ve y se puede eliminar (deja de contar en el promedio). */
function HojaAnterior({ fila, materiaId, onCerrar, onBorrado }: { fila: ExamenFinalDb | null; materiaId: string; onCerrar: () => void; onBorrado: (mensaje: string) => void }) {
  const miCuenta = useCuenta();
  const [confirmando, setConfirmando] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setConfirmando(false);
    setError(null);
  }, [fila]);
  const borrar = async () => {
    if (!fila) return;
    setBorrando(true);
    setError(null);
    try {
      await borrarResultadoFinal(miCuenta, materiaId, fila);
      onBorrado('Listo, lo quitamos del historial y de tu promedio.');
    } catch (e) {
      setError(textoError(e, 'No se pudo borrar.'));
    } finally {
      setBorrando(false);
    }
  };
  const esParcial = fila != null && esParcialEnFinales(fila);
  return (
    <Hoja visible={fila != null} titulo="Final de antes" onCerrar={onCerrar}>
      {fila && (
        <>
          <Text style={{ fontFamily: fuentes.semibold, fontSize: 17, color: colores.texto }}>{tituloResultado(fila)}</Text>
          <Text style={[s.filaDetalle, { marginTop: 2, marginBottom: espacio.m }]}>De cuando cursaste antes. Cuenta en tu promedio, pero no gasta los llamados de ahora.</Text>
          {esParcial && <Mensaje tipo="info" texto="El Recu y la Regu quedan como registro de la cursada anterior." />}
          {!esParcial && (fila.nota ?? 0) >= 2 && <Mensaje tipo="info" texto={fila.origen === 'extracto' ? 'Con esta nota aprobaste la materia. Si quedó acá por error, eliminala y volvé a importar tu extracto: la materia vuelve a figurar aprobada.' : 'Con esta nota aprobaste la materia. Si quedó acá por error, eliminala y registrala de nuevo.'} />}
          <Mensaje texto={error} />
          {!esParcial && !confirmando && <Boton texto="Eliminar" variante="peligro" icono="trash-outline" onPress={() => setConfirmando(true)} />}
          {!esParcial && confirmando && (
            <View>
              <Mensaje tipo="info" texto={`¿Eliminar "${tituloResultado(fila)}" del historial? Dejará de contar en tu promedio. No se puede deshacer.`} />
              <Boton texto="Sí, eliminar" variante="peligro" icono="trash-outline" onPress={borrar} cargando={borrando} />
              <Boton texto="No, conservarlo" variante="fantasma" onPress={() => setConfirmando(false)} deshabilitado={borrando} estilo={{ marginTop: espacio.s }} />
            </View>
          )}
        </>
      )}
      <View style={{ height: espacio.l }} />
    </Hoja>
  );
}

/** Hoja para registrar (o corregir) el resultado de una mesa. */
function HojaResultado({ abierta, materiaId, finales, firma, semestreOpuesto, nivel, periodoFirma, onCerrar, onGuardado }: {
  abierta: HojaAbierta;
  nivel?: number | null;
  materiaId: string;
  finales: ExamenFinalDb[];
  firma: number | null;
  semestreOpuesto?: boolean;
  periodoFirma?: string | null;
  onCerrar: () => void;
  onGuardado: (mensaje: string) => void;
}) {
  const miCuenta = useCuenta();
  const fila = abierta?.fila ?? null;
  // Con la recursada en el opuesto, el semestre "de ahora" es el opuesto.
  const periodoNuevo = semestreOpuesto ? periodoDelOpuesto(nivel, periodoDe()) : periodoDe();
  const [periodo, setPeriodo] = useState(periodoNuevo);
  const [llamado, setLlamado] = useState<1 | 2 | 3>(1);
  const [quePaso, setQuePaso] = useState<QuePaso>('nota');
  const [valor, setValor] = useState('');
  // Nota directa aunque haya firma (por ejemplo, si no sabe el porcentaje).
  const [conNota, setConNota] = useState(false);
  const [fecha, setFecha] = useState('');
  const [eligiendoSemestre, setEligiendoSemestre] = useState(false);
  // "Otro semestre": el que eligió la app sola, para decirlo (sexta revisión).
  const [elegidoSolo, setElegidoSolo] = useState<string | null>(null);
  // "No recuerdo el llamado": se guarda la nota sin semestre ni llamado.
  const [noRecuerdo, setNoRecuerdo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // "Eliminar" pide una segunda confirmación: borra el final del historial.
  const [confirmandoBorrar, setConfirmandoBorrar] = useState(false);

  // Al abrir: lo de la fila que se corrige, o el primer llamado libre de este semestre.
  useEffect(() => {
    if (!abierta) return;
    const f = abierta.fila;
    // Un importado sin ubicar arranca en el semestre de su fecha.
    // "Otro semestre": el más nuevo con lugar que no sea el lleno; si no hay, se elige a mano.
    const otro = !f && abierta.otroSemestre
      ? otroPeriodoConLugar(periodosParaFinales(periodoFirma, periodoDe(), [periodoNuevo, ...finales.map((x) => x.periodo).filter((x): x is string => !!x)]), abierta.otroSemestre, finales)
      : null;
    const p = f?.periodo ?? (f?.fecha && fechaValida(f.fecha) ? periodoDe(new Date(`${f.fecha}T12:00:00`)) : otro ?? periodoNuevo);
    setPeriodo(p);
    const libre = ([1, 2, 3] as const).find((n) => !finales.some((x) => x.periodo === p && x.llamado === n)) ?? 1;
    setLlamado(f?.llamado === 1 || f?.llamado === 2 || f?.llamado === 3 ? f.llamado : libre);
    setQuePaso(f?.tipo === 'ausente' ? 'ausente' : 'nota');
    const usaPct = firma != null && f?.porcentaje != null;
    // Nota primero: quien sabe que sacó 4 no tiene que descubrir el enlace del porcentaje.
    setConNota(!usaPct);
    setValor(f && (f.tipo ?? 'final') === 'final' ? String(usaPct ? Number(f.porcentaje) : f.nota) : '');
    setFecha(f?.fecha ?? '');
    setEligiendoSemestre(!f && !!abierta.otroSemestre && !otro);
    setElegidoSolo(!f && otro ? otro : null);
    // Un final cargado a mano sin ubicar se edita sin inventarle semestre ni llamado; los importados arrancan para ubicarse.
    setNoRecuerdo(!!f && f.llamado == null && f.periodo == null && (f.tipo ?? 'final') === 'final' && f.origen !== 'extracto');
    setConfirmandoBorrar(false);
    setError(null);
    // Solo al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierta]);

  const periodos = [...new Set([periodo, ...periodosParaFinales(periodoFirma, periodoDe(), [periodoNuevo, ...finales.map((f) => f.periodo).filter((p): p is string => !!p)])])].sort().reverse();
  // Solo una nota rendida puede quedar sin ubicar, y solo si es nueva o ya estaba sin ubicar.
  const puedeNoRecordar = (quePaso === 'nota' || quePaso === 'aplazo') && (fila == null || fila.llamado == null);
  const sinUbicar = noRecuerdo && puedeNoRecordar;
  const ocupado = sinUbicar ? null : finales.find((f) => f.periodo === periodo && f.llamado === llamado && f.id !== fila?.id) ?? null;
  const conPorcentaje = firma != null && !conNota;
  const v = quePaso === 'nota' ? num(valor) : null;
  const valorValido = v != null && Number.isFinite(v) && (conPorcentaje ? v >= 0 && v <= 100 : Number.isInteger(v) && v >= 1 && v <= 5);
  const nota = quePaso === 'aplazo' ? 1 : valorValido ? notaDelLlamado(firma, conPorcentaje ? v : null, conPorcentaje ? null : v, calificacionFinal) : null;
  const conNotaFinal = quePaso === 'nota' || quePaso === 'aplazo';
  const rendimiento = conPorcentaje && valorValido ? calificacionFinal(firma!, v!).rendimiento : null;
  // Los 3 finales son de la materia, en semestre normal u opuesto (estar ausente no gasta uno).
  const otros = finales.filter((f) => f.id !== fila?.id && f.id !== ocupado?.id);
  const pasaDeLlamados = quePaso !== 'ausente' && (sinUbicar ? otros.filter((f) => !f.cursada_anterior && esFinalRendido(f.tipo)).length : llamadosUsados(otros)) + 1 > LLAMADOS_POR_MATERIA;
  const yaAprobo = otros.some((f) => !f.cursada_anterior && (f.tipo ?? 'final') === 'final' && f.nota != null && f.nota >= 2);
  // Dos aprobaciones en la misma cursada se contradicen: no se guarda la segunda (se corrige la que ya está).
  const filaYaAprobada = fila != null && (fila.tipo ?? 'final') === 'final' && fila.nota != null && fila.nota >= 2;
  const segundaAprobacion = yaAprobo && !filaYaAprobada && quePaso === 'nota' && nota != null && nota >= 2;
  // La fecha y el semestre elegido no pueden quedar a más de un año de distancia sin avisar (no frena: puede ser un caso real).
  const anioSemestre = !sinUbicar ? Number(/^(\d{4})-/.exec(periodo ?? '')?.[1]) : NaN;
  const anioFecha = fechaValida(fecha) && fecha.trim() ? Number(fecha.trim().slice(0, 4)) : NaN;
  const fechaLejos = Number.isFinite(anioSemestre) && Number.isFinite(anioFecha) && Math.abs(anioFecha - anioSemestre) > 1;
  const valido = (quePaso !== 'nota' || valorValido) && fechaValida(fecha) && !(ocupado && esParcialEnFinales(ocupado)) && !pasaDeLlamados && !segundaAprobacion;

  const motivoNoGuardar = segundaAprobacion
    ? 'Esta materia ya tiene una nota aprobada. Corregí esa nota en el historial en lugar de cargar otra.'
    : quePaso === 'nota' && !valorValido
    ? (conPorcentaje ? 'Escribí tu porcentaje del final (0 a 100) para guardar.' : 'Escribí tu nota (1 a 5) para guardar.')
    : null;

  const guardar = async () => {
    if (!valido) return;
    setGuardando(true);
    setError(null);
    // El semestre opuesto queda guardado en el intento: si se corrige sin
    // cambiar de semestre se conserva; uno nuevo lo toma de la materia.
    const opuestoGuardado = sinUbicar ? false : esSemestreOpuesto(nivel, periodo) ?? (fila && fila.periodo === periodo ? !!fila.semestre_opuesto : !!semestreOpuesto && periodo === periodoNuevo);
    const base = { periodo: sinUbicar ? null : periodo, llamado: sinUbicar ? null : llamado, fecha: fecha.trim() || null, semestre_opuesto: opuestoGuardado };
    const cargado: DatosResultado = conNotaFinal
      ? { ...base, tipo: 'final', nota: nota!, porcentaje: quePaso === 'nota' && conPorcentaje ? v : null }
      : { ...base, tipo: quePaso === 'espera' ? 'pendiente' : 'ausente', nota: null, porcentaje: null };
    try {
      await guardarResultadoFinal(miCuenta, materiaId, fila, cargado, ocupado);
      onGuardado(
        // Sin ubicar, el aviso de arriba ya explica qué falta: acá solo se confirma, para no repetir.
        conNotaFinal && nota != null && nota >= 2
          ? `Guardado. Aprobaste con ${nota} (${CONCEPTO[nota as Nota]}).`
          : conNotaFinal ? (sinUbicar ? 'Guardado.' : 'Guardado: la nota 1 cuenta en tu promedio y gasta un llamado.')
          : quePaso === 'espera' ? 'Guardado. Cuando salga la nota, tocá "Completar nota".' : 'Guardado.',
      );
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar.'));
    } finally {
      setGuardando(false);
    }
  };

  const deCursadaAnterior = async () => {
    if (!fila) return;
    setGuardando(true);
    setError(null);
    try {
      await guardarResultadoFinal(miCuenta, materiaId, fila, { cursadaAnterior: true });
      onGuardado('Listo: queda como de cuando cursaste antes y no gasta un final de esta.');
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar.'));
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async () => {
    if (!fila) return;
    setGuardando(true);
    setError(null);
    try {
      await borrarResultadoFinal(miCuenta, materiaId, fila);
      onGuardado('Listo, lo quitamos del historial.');
    } catch (e) {
      setError(textoError(e, 'No se pudo borrar.'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Hoja
      visible={abierta != null}
      titulo={fila?.tipo === 'pendiente' ? 'Completar nota' : fila ? 'Editar resultado' : 'Registrar resultado'}
      onCerrar={onCerrar}
      pie={
        <>
          {!valido && motivoNoGuardar ? <Text style={[s.filaDetalle, { textAlign: 'center', marginBottom: espacio.xs }]}>{motivoNoGuardar}</Text> : null}
          <Boton texto="Guardar" icono="checkmark" onPress={guardar} cargando={guardando} deshabilitado={!valido} />
        </>
      }
    >
      {!sinUbicar && (
        <>
        {(() => {
          const op = esSemestreOpuesto(nivel, periodo) ?? (semestreOpuesto && periodo === periodoNuevo ? true : null);
          const aclaracion = op == null ? null : op ? 'Semestre opuesto: no es el semestre en que esta materia se dicta normalmente.' : 'Semestre en que esta materia se dicta normalmente.';
          const cambiable = periodos.length > 1;
          const avisoElegido = elegidoSolo != null && periodo === elegidoSolo && abierta?.otroSemestre ? textoSemestreElegido(elegidoSolo, abierta.otroSemestre) : null;
          const contenido = (
            <>
              <Ionicons name="calendar-outline" size={20} color={colores.textoSuave} />
              <View style={{ flex: 1 }}>
                <Text style={s.filaDetalle}>{periodo === periodoNuevo ? 'Este semestre' : 'Semestre'}</Text>
                <Text style={{ fontFamily: fuentes.semibold, fontSize: 16, color: colores.texto }}>{nombreSemestre(periodo)}</Text>
                {aclaracion ? <Text style={[s.filaDetalle, { marginTop: 2 }]}>{aclaracion}</Text> : null}
              </View>
              {cambiable && <Ionicons name={eligiendoSemestre ? 'chevron-up' : 'chevron-down'} size={18} color={colores.textoSuave} />}
            </>
          );
          // Con un solo semestre posible no hay nada que tocar: se muestra como dato, no como fila.
          return cambiable ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Semestre: ${nombreSemestre(periodo)}. ${avisoElegido ? `${avisoElegido} ` : ''}Cambiar`}
              accessibilityState={{ expanded: eligiendoSemestre }}
              onPress={() => setEligiendoSemestre(!eligiendoSemestre)}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: espacio.s, minHeight: 52, paddingHorizontal: espacio.m, paddingVertical: espacio.s, borderRadius: radio.l, backgroundColor: fondos.relleno, marginBottom: espacio.s, opacity: pressed ? 0.6 : 1 })}
            >
              {contenido}
            </Pressable>
          ) : (
            <View accessible accessibilityLabel={`Semestre: ${nombreSemestre(periodo)}${aclaracion ? `. ${aclaracion}` : ''}${avisoElegido ? `. ${avisoElegido}` : ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s, marginBottom: espacio.s }}>
              {contenido}
            </View>
          );
        })()}
        {elegidoSolo != null && periodo === elegidoSolo && abierta?.otroSemestre && !eligiendoSemestre && (
          <Text style={[s.filaDetalle, { marginTop: -espacio.xs, marginBottom: espacio.s }]} accessibilityLiveRegion="polite">
            {textoSemestreElegido(elegidoSolo, abierta.otroSemestre)}
          </Text>
        )}
        <Despliega abierto={eligiendoSemestre}>{eligiendoSemestre && (
          <View style={{ marginBottom: espacio.s }}>
            {periodos.map((p) => (
              <Opcion
                key={p}
                texto={nombreSemestre(p)}
                detalle={p === periodoNuevo ? 'Este semestre' : undefined}
                elegida={p === periodo}
                onPress={() => {
                  setPeriodo(p);
                  setEligiendoSemestre(false);
                  // Elegido a mano: ya no lo eligió la app.
                  setElegidoSolo(null);
                }}
              />
            ))}
          </View>
        )}</Despliega>

        <Text style={[s.etiqueta, { marginTop: espacio.s }]}>Llamado (fecha de examen del semestre)</Text>
        <Text style={[s.filaDetalle, { marginBottom: espacio.xs }]}>Tenés hasta 3 finales por materia.</Text>
        <Segmentado
          opciones={([1, 2, 3] as const).map((n) => ({ valor: String(n) as '1' | '2' | '3', texto: nombreLlamado(n) }))}
          valor={String(llamado) as '1' | '2' | '3'}
          onCambio={(t) => setLlamado(Number(t) as 1 | 2 | 3)}
          // El llamado que ocupa un Recu o una Regu no se ofrece: se cambia desde "Parciales y firma".
          deshabilitadas={(['1', '2', '3'] as const).filter((n) => finales.some((f) => f.periodo === periodo && f.llamado === Number(n) && f.id !== fila?.id && esParcialEnFinales(f)))}
        />
        {ocupado && esParcialEnFinales(ocupado) && (
          <Mensaje texto={`Ese llamado lo usaste para ${ocupado.tipo === 'recuperatorio' ? 'el recuperatorio (Recu)' : 'la regularización (Regu)'}. Elegí otro, o cambialo desde "Parciales y firma".`} />
        )}
        {ocupado && !esParcialEnFinales(ocupado) && (
          <Mensaje tipo="info" texto={`En ese llamado ya tenés "${tituloResultado(ocupado)}". Al guardar se reemplaza.`} />
        )}
        </>
      )}
      {sinUbicar && (
        <>
          <Mensaje tipo="info" texto="Falta ubicar este final. Lo guardamos sin semestre ni llamado: la nota cuenta en tu promedio, pero no calculamos cuántos finales te quedan hasta que lo ubiques." />
          <View style={{ marginBottom: espacio.m }}>
            <Enlace ancho texto="Prefiero elegir el semestre y el llamado" onPress={() => setNoRecuerdo(false)} />
          </View>
        </>
      )}

      <Text style={[s.etiqueta, { marginBottom: espacio.s }]}>¿Qué pasó en ese examen?</Text>
      <Opcion texto="Aplacé (saqué 1)" detalle="Se guarda un 1: gasta un final y baja tu promedio." elegida={quePaso === 'aplazo'} onPress={() => setQuePaso('aplazo')} />
      <Opcion texto="Rendí y tengo la nota" detalle={firma != null ? 'Cargá la nota que sacaste o tu porcentaje.' : 'Cargá la nota que sacaste.'} elegida={quePaso === 'nota'} onPress={() => setQuePaso('nota')} />
      {quePaso === 'nota' && (
        <View style={{ marginBottom: espacio.s }}>
          {firma != null && (
            <Segmentado
              opciones={[{ valor: 'nota', texto: 'Cargar la nota' }, { valor: 'porcentaje', texto: 'Cargar el porcentaje' }]}
              valor={conPorcentaje ? 'porcentaje' : 'nota'}
              onCambio={(m) => {
                setConNota(m === 'nota');
                setValor('');
              }}
              estilo={{ marginTop: espacio.s }}
            />
          )}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: espacio.m, marginTop: espacio.s }}>
            <Campo
              etiqueta={conPorcentaje ? '¿Cuánto sacaste en el final? (%)' : 'Nota (1 a 5)'}
              value={valor}
              onChangeText={setValor}
              keyboardType="decimal-pad"
              placeholder={conPorcentaje ? 'Ej. 75' : 'Ej. 4'}
              maxLength={5}
              estilo={{ flex: 1, marginBottom: 0 }}
            />
            <View style={{ width: 96, alignItems: 'flex-end', paddingBottom: 4 }}>
              {nota != null ? (
                <>
                  <Text style={{ fontFamily: fuentes.bold, fontSize: 24, color: nota >= 2 ? colores.verde : colores.rojo }}>{nota}</Text>
                  <Text style={s.filaDetalle}>{CONCEPTO[nota as Nota]}</Text>
                </>
              ) : valor.trim() && !valorValido ? (
                <Text style={[s.filaDetalle, { color: colores.rojo }]}>{conPorcentaje ? 'De 0 a 100' : 'De 1 a 5'}</Text>
              ) : null}
            </View>
          </View>
          {rendimiento != null && <Text style={[s.filaDetalle, { marginTop: 4 }]}>Porcentaje total {pct2(rendimiento)} ({ajustes().pesoFirma} % firma + {ajustes().pesoFinal} % final)</Text>}
        </View>
      )}
      <Opcion texto="Rendí y espero la nota" elegida={quePaso === 'espera'} onPress={() => setQuePaso('espera')} />
      <Opcion texto="No rendí" detalle="No es aplazo ni gasta uno de tus 3 finales." elegida={quePaso === 'ausente'} onPress={() => setQuePaso('ausente')} />

      {nota != null && (quePaso === 'aplazo' || quePaso === 'nota') && (
        <Mensaje
          tipo="info"
          texto={nota >= 2
            ? `Se guardará tu nota ${nota}: la materia queda aprobada y cuenta en tu promedio.`
            : `Se guardará un 1 en tu historial${sinUbicar ? '' : ', usará un llamado'} y contará en tu promedio con aplazos.`}
        />
      )}

      <CampoFechaHora
        etiqueta="Fecha del examen (opcional)"
        modo="date"
        valor={fecha && fechaValida(fecha) ? textoFecha(new Date(`${fecha}T12:00:00`)) : ''}
        onCambio={(txt) => {
          const d = leerTextoFecha(txt);
          setFecha(d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '');
        }}
        placeholder="Elegir fecha"
        opcional
        estilo={{ marginTop: espacio.m }}
      />
      {pasaDeLlamados && <Mensaje texto={`Ya registraste los ${LLAMADOS_POR_MATERIA} finales de esta cursada (en semestre normal u opuesto son los mismos). Si uno está mal, corregilo o eliminalo.`} />}
      {fechaLejos && <Mensaje tipo="info" texto={`La fecha (${fecha.trim().slice(0, 4)}) queda lejos del semestre que elegiste (${periodo}). Revisá que estén bien los dos.`} />}
      {yaAprobo && quePaso !== 'ausente' && <Mensaje tipo={segundaAprobacion ? 'error' : 'info'} texto={segundaAprobacion ? 'Ya tenés un final aprobado en esta materia: no se puede cargar otra aprobación. Corregí la que ya está.' : 'Ya tenés un final aprobado en esta materia. ¿Seguro que rendiste este?'} />}
      {!sinUbicar && puedeNoRecordar && <Enlace ancho icono="help-circle-outline" texto="No recuerdo el semestre o el llamado" onPress={() => setNoRecuerdo(true)} />}
      <Mensaje texto={error} />
      {puedeSerDeAntes(fila) && (
        <Boton texto="Es de cuando cursé la materia antes" variante="fantasma" icono="time-outline" onPress={deCursadaAnterior} deshabilitado={guardando} estilo={{ marginTop: espacio.s }} />
      )}
      {fila && !confirmandoBorrar && <Boton texto="Eliminar" variante="peligro" icono="trash-outline" onPress={() => setConfirmandoBorrar(true)} deshabilitado={guardando} estilo={{ marginTop: espacio.s }} />}
      {fila && confirmandoBorrar && (
        <View style={{ marginTop: espacio.s }}>
          <Mensaje tipo="info" texto={`¿Eliminar "${tituloResultado(fila)}" del historial? ${fila.cursada_anterior ? 'Dejará de contar en tu promedio. ' : fila.tipo === 'ausente' ? '' : fila.tipo === 'pendiente' ? 'Se libera el final que usaba. ' : 'Dejará de contar en tu promedio y en tus finales usados. '}No se puede deshacer.`} />
          <Boton texto="Sí, eliminar" variante="peligro" icono="trash-outline" onPress={borrar} cargando={guardando} />
          <Boton texto="No, conservarlo" variante="fantasma" onPress={() => setConfirmandoBorrar(false)} deshabilitado={guardando} estilo={{ marginTop: espacio.s }} />
        </View>
      )}
      <View style={{ height: espacio.l }} />
    </Hoja>
  );
}

/** Cargar o corregir el promedio de firma: con él la nota del final sale sola. */
function HojaFirma({ visible, firma, onCerrar, onGuardada, guardarFirma }: {
  visible: boolean; firma: number | null; onCerrar: () => void; onGuardada: (f: number) => void; guardarFirma: (f: number) => Promise<void>;
}) {
  const [txt, setTxt] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!visible) return;
    setTxt(firma != null ? String(firma) : '');
    setError(null);
  }, [visible, firma]);
  const f = num(txt);
  const necesario = firmaValida(txt) ? finalNecesario(Math.round(f! + 1e-9)) : null;

  const guardar = async () => {
    if (!firmaValida(txt)) return;
    setGuardando(true);
    setError(null);
    try {
      // La firma es un entero: desde 0,5 se redondea para arriba (90,5 → 91).
      const entera = Math.round(f! + 1e-9);
      await guardarFirma(entera);
      onGuardada(entera);
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar la firma.'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Hoja visible={visible} titulo="Tu firma" onCerrar={onCerrar} pie={<Boton texto="Guardar" icono="checkmark" onPress={guardar} cargando={guardando} deshabilitado={!firmaValida(txt)} />}>
      <Campo etiqueta="Promedio de firma (%)" value={txt} onChangeText={setTxt} keyboardType="decimal-pad" placeholder="Ej. 72" />
      <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>
        {firmaValida(txt)
          ? necesario == null ? 'Con esta firma no alcanza para aprobar el final.' : `Para aprobar necesitás ${pct2(necesario)} en el final.`
          : 'Con tu firma, en cada final ponés el porcentaje y la nota sale sola.'}
      </Text>
      <Mensaje texto={error} />
    </Hoja>
  );
}

/**
 * Con 3 aplazos o la firma vencida: volver a cursar. El Art. 62 pide teoría y
 * práctica de nuevo; el laboratorio se conserva solo si se lo confirmaron.
 */
function ConfirmarRecursada({ materiaId, conLaboratorio, onCancelar, onHecho }: { materiaId: string; conLaboratorio: boolean; onCancelar: () => void; onHecho: () => void }) {
  const miCuenta = useCuenta();
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conservaLab, setConservaLab] = useState(false);
  const todo = conLaboratorio && !conservaLab;
  return (
    <View>
      {conLaboratorio && (
        <View style={{ marginBottom: espacio.m }}>
          <Opcion texto="Teoría y laboratorio de nuevo" detalle="Es lo que pide el Art. 62 con 3 aplazos o la firma vencida." elegida={!conservaLab} onPress={() => setConservaLab(false)} />
          <Opcion texto="Me confirmaron que conservo el laboratorio" detalle="Elegilo solo si te lo dijeron en Dirección Académica." elegida={conservaLab} onPress={() => setConservaLab(true)} />
        </View>
      )}
      <Text style={[s.cuerpo, { marginBottom: espacio.l }]}>
        {todo
          ? 'Empezás la materia de nuevo: se borran tus parciales, tu laboratorio, tu asistencia y tu firma.'
          : `Empezás una nueva cursada de teoría: se borran tus parciales, tu asistencia de teoría y tu firma.${conLaboratorio ? ' Tu laboratorio se conserva.' : ''}`} Tus finales anteriores quedan en el historial y los aplazos siguen contando en tu promedio. Si te equivocás, lo podés deshacer desde la materia.
      </Text>
      <Mensaje texto={error} />
      <Boton
        texto="Confirmar recursada"
        cargando={guardando}
        onPress={async () => {
          setGuardando(true);
          setError(null);
          try {
            await recursarMateria(miCuenta, materiaId, todo);
            vibrar('exito');
            onHecho();
          } catch (e) {
            setError(textoError(e, 'No se pudo marcar para volver a cursar.'));
          } finally {
            setGuardando(false);
          }
        }}
      />
      <Boton texto="Cancelar" variante="fantasma" onPress={onCancelar} estilo={{ marginTop: espacio.s }} />
      <View style={{ height: espacio.l }} />
    </View>
  );
}

/**
 * Cuánto necesita en el final para sacar 1, 2, 3, 4 o 5, con su firma
 * (Art. 57: 0,4 × firma + 0,6 × final, y el final tiene que llegar a 60 %).
 * Con `estimada`, la firma sale de lo que lleva cargado y todavía puede cambiar.
 */
export function TarjetaNotaNecesaria({ firma, estimada, aviso, sinDatos, onGuardarFirma }: {
  firma: number | null;
  estimada?: boolean;
  /** Por ejemplo, que con lo que lleva todavía no firma. */
  aviso?: string;
  /** Texto cuando todavía no hay con qué calcular. */
  sinDatos?: string;
  /** Firmada sin promedio guardado: deja escribir con cuánto firmó. */
  onGuardarFirma?: (firma: number) => Promise<void>;
}) {
  const [firmaTxt, setFirmaTxt] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tabla = firma != null ? finalesNecesarios(firma) : [];
  const paraDos = tabla[0]?.necesario ?? null;

  const guardar = async () => {
    const f = num(firmaTxt);
    if (!onGuardarFirma || f == null || !Number.isFinite(f) || f < 0 || f > 100) return;
    setGuardando(true);
    setError(null);
    try {
      await onGuardarFirma(Math.round(f + 1e-9));
      setFirmaTxt('');
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar la firma.'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Tarjeta>
      {firma == null ? (
        onGuardarFirma ? (
          <>
            <View style={{ flexDirection: 'row', gap: espacio.s, alignItems: 'flex-end' }}>
              <Campo etiqueta="¿Con cuánto firmaste? (%)" value={firmaTxt} onChangeText={setFirmaTxt} keyboardType="decimal-pad" placeholder="Ej. 72" estilo={{ flex: 1, marginBottom: 0 }} />
              <Boton texto="Guardar" compacto onPress={guardar} deshabilitado={!firmaValida(firmaTxt)} cargando={guardando} />
            </View>
            <Text style={[s.filaDetalle, { marginTop: 6 }]}>Con tu firma te decimos cuánto necesitás en el final para cada nota.</Text>
            {error && <Mensaje texto={error} />}
          </>
        ) : (
          <Text style={s.filaDetalle}>{sinDatos ?? 'Todavía no hay datos para calcularlo.'}</Text>
        )
      ) : (
        <>
          <Text style={{ fontFamily: fuentes.semibold, fontSize: 16, color: colores.marino }}>
            {estimada ? `Con lo que llevás: ${pct(firma)}` : `Tu firma: ${pct(firma)}`}
          </Text>
          <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>
            {estimada
              ? 'Es tu promedio de ahora; cambia con cada parcial que cargues.'
              : `Tu nota final es ${ajustes().pesoFirma} % de la firma y ${ajustes().pesoFinal} % del final.`}
          </Text>
          {aviso && <Mensaje tipo="info" texto={aviso} />}
          <Text style={[s.etiqueta, { marginBottom: espacio.xs }]}>Porcentaje que tenés que sacar en el examen final (sobre 100) para tener cada nota:</Text>
          <FilaNota nota={1} texto={paraDos == null ? 'Con cualquier porcentaje' : `Menos de ${pct2(paraDos)} en el final`} apagada />
          {tabla.map(({ nota, necesario }) => (
            <FilaNota key={nota} nota={nota} texto={necesario == null ? 'No alcanza' : `${pct2(necesario)} o más en el final`} apagada={necesario == null} />
          ))}
          <Text style={[s.filaDetalle, { marginTop: espacio.s }]}>
            El final tiene que llegar al {ajustes().finalMinimo} % para contar; con menos es aplazo.
          </Text>
        </>
      )}
    </Tarjeta>
  );
}

function FilaNota({ nota, texto, apagada }: { nota: Nota; texto: string; apagada?: boolean }) {
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.m, paddingVertical: espacio.s, borderBottomWidth: nota === 5 ? 0 : 1, borderBottomColor: colores.lineaSuave }}
      accessible
      accessibilityLabel={`Para sacar ${nota}, ${CONCEPTO[nota]}: ${texto}`}
    >
      <View style={{ width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: nota >= 2 ? fondos.verdeFondo : fondos.rojoFondo }}>
        <Text style={{ fontFamily: fuentes.bold, fontSize: 15, color: nota >= 2 ? colores.verde : colores.rojo }}>{nota}</Text>
      </View>
      <Text style={[s.filaDetalle, { flex: 1 }]}>{CONCEPTO[nota]}</Text>
      <Text style={{ fontFamily: fuentes.semibold, fontSize: 15, color: apagada ? colores.textoSuave : colores.texto }}>{texto}</Text>
    </View>
  );
}

