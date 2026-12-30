import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { nombreNivel, pct, SelectorEstado, type VistaMateria } from '../../components/academico';
import { FechasDeLaMateria } from '../../components/fechas-de-la-materia';
import { BarraProgreso } from '../../components/graficos';
import { TarjetaFinales } from '../../components/finales';
import { FormEvaluacion, ICONO_TIPO } from '../../components/form-evaluacion';
import { VolverACursar } from '../../components/volver-a-cursar';
import { BotonGlosario } from '../../components/Glosario';
import { clasesEnAgendaDe, PreguntaFinClases } from '../../components/pregunta-fin-clases';
import { AsistenciaConteo, type EstadoPendiente } from '../../components/asistencia-conteo';
import { ApuntesMateria } from '../../components/apuntes-materia';
import { Confirmacion } from '../../components/Confirmacion';
import { aplicarDeshacer, borrarCopiaFirma, guardarCopiaFirma, leerCopiaFirma } from '../../datos/deshacer-firma';
import { pasoAntesDeCambiar, planDeshacer, type CopiaFirma } from '../../lib/deshacer-firma';
import { trasErrorDeLectura } from '../../lib/relectura';
import { esRecuperatorio, esRegularizacion, puedeRecuperar } from '../../lib/reglamento-fcq';
import { esSeminario } from '../../lib/finales';
import { AvisoSinConexion, BarraSuperior, Boton, Campo, Cargando, Enlace, EstadoVacio, Fila, Hoja, Mensaje, Pantalla, s, Seccion, Segmentado, Tarjeta } from '../../components/ui';
import { useSesion } from '../../context/SesionProvider';
import { aAsistencia, aEvaluacion, cargarFirmas, firmaLeida, motivoNoPuedeFirmar, tipoEvaluacion, cargarMalla, deshacerRecursada, guardarAsistencia, guardarEstadoMateria, guardarFirma, REGLA_POR_DEFECTO, reglaDe, tieneLab, usaLaboratorio, leerFirma, type DatosFirma } from '../../datos/academico';
import { asistenciaPosible, porcentajeEvaluacion, promedioFirma } from '../../lib/firma';
import { type SituacionFirma } from '../../lib/volver-a-cursar';
import type { AsistenciaDb, EvaluacionDb } from '../../lib/tipos-db';
import { ASISTENCIA_SUPUESTA, asistenciaEnUnaLinea, asistenciaSinMarcar, esSinClases, esSoloLaboratorio, loQueSePierde } from '../../lib/firma-carga';
import { promedioGeneralFcq } from '../../lib/reglamento-fcq';
import { pendienteDelExamen } from '../../lib/como-te-fue';
import { usarDatos } from '../../datos/usarDatos';
import { cumpleRequisito, requisitosFaltantes, seDesbloquean, type EstadoMateria } from '../../lib/progreso';
import { colores, coloresEstado, espacio, fondos, fuentes, radio, texto } from '../../tema';
import { Parte, vibrar } from '../../components/movimiento';
import { Cambia, Despliega, ESCONDIDO, Filas } from '../../components/cambio';
import { abrirPantalla, NombreQueLlega, TituloQueLlega, volverA } from '../../components/Transformacion';
import { useTema } from '../../context/TemaProvider';
import { esErrorDeRed, textoError } from '../../lib/errores';
import { confirmarAccion } from '../../lib/confirmar';
import { type ResumenFirma } from '../../lib/resumen-firma';
import { fechaLarga } from '../../lib/fin-semestre';
import { conLimiteDeTiempo, muestraDeshacerRecursada, textoAlDejarAprobada, vistaAlCambiarEstado, vistaDeParciales } from '../../lib/ficha-avisos';
import { useCuenta } from '../../components/useCuenta';

const volver = () => volverA('/carrera');

const TEXTO_PIERDE_FIRMA = 'Al guardar como Pendiente se borra la firma que tenés cargada (el % y el semestre en que firmaste). Para volver a marcarla vas a tener que cargarla de nuevo.';
const TEXTO_PIERDE_RESPALDO = 'Al guardar se borra la firma de tu cursada anterior, la que guardamos cuando marcaste que la volvías a cursar. Si querés recuperarla, tocá Deshacer en vez de cambiar el estado.';
const TEXTO_PIERDE_SEMESTRE = 'Al guardar como Cursando se borra el semestre en que firmaste. Si la volvés a cursar, tu firma anterior no se guarda.';
const TEXTOS_PIERDE = { firma: TEXTO_PIERDE_FIRMA, respaldo: TEXTO_PIERDE_RESPALDO, semestre: TEXTO_PIERDE_SEMESTRE } as const;

export default function DetalleMateria() {
  const miCuenta = useCuenta();
  useTema();
  // vista=finales: se llega desde los parciales ("Ver finales de esta materia") y abre la parte "Final".
  // nota=<título del examen>: se llega desde "¿Cómo te fue?" y abre esa evaluación lista para escribir la nota.
  const { id, vista: vistaPedida, nota: notaPedida } = useLocalSearchParams<{ id: string; vista?: string; nota?: string }>();
  const { perfil } = useSesion();
  const planId = perfil?.plan_id ?? '';
  const { datos: malla, cargando, error, setDatos, recargar, sinConexion, desactualizado } = usarDatos(() => cargarMalla(planId, perfil?.carrera_id), [planId, perfil?.carrera_id], { cache: `malla:${planId}` });

  const materia = malla?.materiasDb.find((m) => m.id === id);
  const actual = malla?.estados.get(id ?? '');
  const [estado, setEstado] = useState<EstadoMateria>('pendiente');
  const [notaTxt, setNotaTxt] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [confirmarDeshacer, setConfirmarDeshacer] = useState(false);
  // Cómo quedó "Deshacer" la recursada. Va aparte de `msg` para que no se pierda al cambiar de pestaña.
  const [estadoDeshacer, setEstadoDeshacer] = useState<{ fase: 'guardando' | 'revisando' } | { fase: 'error' | 'hecho'; texto: string } | null>(null);
  // Después de registrar la firma: clases de la materia en la agenda (para preguntar si terminaron).
  const [clasesEnAgenda, setClasesEnAgenda] = useState(0);
  // Lo que se avisa al quitarla de la agenda (las materias que se desbloquearon).
  const [trasQuitar, setTrasQuitar] = useState('');
  // Cambia cuando se borran finales desde acá: la tarjeta de finales se vuelve a cargar.
  const [versionFinales, setVersionFinales] = useState(0);
  const [msg, setMsg] = useState<{ texto: string; tipo: 'error' | 'exito' } | null>(null);
  // Qué parte se ve: 'finales' es "Final"; lo demás es "Parciales y firma" con el estado de la materia (no se guarda solo).
  const [vista, setVista] = useState<VistaMateria>('pendiente');
  // En Finales: aprobada sin cargar los finales, solo con la nota.
  const [soloNota, setSoloNota] = useState(false);
  // Muestra las opciones Pendiente/Cursando bajo la línea de estado.
  const [cambiandoEstado, setCambiandoEstado] = useState(false);
  const [confirmarFirmaManual, setConfirmarFirmaManual] = useState(false);
  const [borrador, setBorrador] = useState<EstadoMateria>('pendiente');
  // Firma sin promedio guardado: la que lleva según sus parciales.
  const [firmaEstimada, setFirmaEstimada] = useState<{ id: string; valor: number | null; aviso?: string; error?: boolean; resumen?: ResumenFirma; puede?: boolean; faltaAsistencia?: boolean; sinMarcar?: ('teoria' | 'laboratorio')[]; puedeRecu?: boolean; completa?: boolean; situacion?: SituacionFirma } | null>(null);
  const [hojaRecursar, setHojaRecursar] = useState(false);

  const seminario = materia ? esSeminario(materia.nombre) : false;
  const sinFinalesCargados = !(malla?.intentos ?? []).some((i) => i.materiaId === id);
  // ?vista=finales se usa una sola vez, cuando ya cargó la materia; después se borra del
  // enlace para que un cambio de estado no vuelva a llevar a Finales.
  const vistaPedidaUsada = useRef(false);
  const hayMalla = malla != null;
  useEffect(() => {
    const e = actual?.estado ?? 'pendiente';
    const irAFinales = vistaPedida === 'finales' && hayMalla && e !== 'pendiente' && !vistaPedidaUsada.current;
    // Cursando puede ser la malla vieja del celular (recién firmada): el pedido vale también para los datos nuevos que lleguen.
    if (irAFinales && e !== 'cursando') {
      vistaPedidaUsada.current = true;
      router.setParams({ vista: undefined });
    }
    setEstado(e);
    setVista((antes) => vistaAlCambiarEstado({ antes, estado: e, seminario, irAFinales, vieneAPonerNota: !!notaPedida }));
    // Aprobada sin finales cargados (por ejemplo, marcada en bloque): se ve su nota.
    setSoloNota(e === 'aprobada' && sinFinalesCargados);
    setNotaTxt(actual?.notaFinal != null ? String(actual.notaFinal) : '');
    // Solo al cambiar el estado guardado: cargar un aplazo en Finales no tiene que sacarla de ahí.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actual?.estado, actual?.notaFinal, seminario, hayMalla]);

  // Hasta que la persona elige, la parte que corresponde se pone sin animar (una aprobada abre en "Final").
  const [eligioVista, setEligioVista] = useState(false);
  const cambiarVista = (v: VistaMateria) => {
    setEligioVista(true);
    vistaPedidaUsada.current = true;
    setVista(v);
    setMsg(null);
    if (v === 'finales') {
      // Finales no cambia el estado: se aprueba al cargar un final aprobado.
      // Si estaba escribiendo solo la nota, sigue ahí.
      setEstado(soloNota ? 'aprobada' : actual?.estado ?? 'pendiente');
    } else setEstado(v);
  };
  const elegirSoloNota = (si: boolean) => {
    setEligioVista(true);
    setSoloNota(si);
    setEstado(si ? 'aprobada' : actual?.estado ?? 'pendiente');
  };


  const info = useMemo(() => {
    if (!malla || !id) return null;
    const nombre = (mid: string) => malla.materiasDb.find((m) => m.id === mid)?.nombre ?? 'Materia';
    const requisitos = malla.prerrequisitos.filter((p) => p.materiaId === id).map((p) => ({ ...p, nombre: nombre(p.requiereId), ok: cumpleRequisito(malla.estados.get(p.requiereId)?.estado, p.tipo) }));
    const habilita = malla.prerrequisitos.filter((p) => p.requiereId === id).map((p) => ({ ...p, nombre: nombre(p.materiaId) }));
    const faltan = requisitosFaltantes(id, malla.prerrequisitos, malla.estados).length;
    return { requisitos, habilita, faltan, nombre };
  }, [malla, id]);

  const firmaGuardada = actual?.promedioFirma ?? null;
  // La firma guardada aunque hoy se muestre como cursando (una nota bajó del mínimo):
  // con esa se ofrece Actualizar o Deshacer.
  // Solo si la materia figura firmada (o aprobada), o está como cursando porque las notas
  // dejaron de respaldar la firma: puesta a mano en Cursando no ofrece Actualizar.
  const conFirma = actual?.estado === 'firmada' || actual?.estado === 'aprobada' || actual?.estadoGuardado === 'firmada';
  const firmaRespaldo = conFirma ? firmaGuardada ?? actual?.promedioFirmaGuardado ?? null : null;
  const sinRespaldoHoy = firmaRespaldo != null && actual?.estado !== 'firmada' && actual?.estado !== 'aprobada';
  // Dos partes: "Parciales y firma" y "Final". La primera se esconde y no se desmonta: lo que estaba a medio cargar sigue ahí.
  const enFinal = vista === 'finales' && !seminario;
  // Con requisitos pendientes solo se ve qué falta para cursarla.
  const bloqueada = (info?.faltan ?? 0) > 0 && (actual?.estado ?? 'pendiente') === 'pendiente';
  const conNotas = !seminario && !bloqueada;
  const verParciales = conNotas && !enFinal;
  // Se calcula en las dos partes: con firma guardada sirve para avisar si dejó de coincidir, y "Final" la usa para decir cuánto necesitás.
  const estimar = conNotas;
  const [verRequisitos, setVerRequisitos] = useState(false);
  const [verAsistencia, setVerAsistencia] = useState(false);
  // Las evaluaciones cargadas, para la lista de "Tus notas".
  // Estados explícitos: cargando (null o de otra materia), lista, o error con reintento.
  // desactualizada: la última relectura falló y esto es lo de antes (se ve, pero no se usa para escribir).
  const [evaluaciones, setEvaluaciones] = useState<{ id: string; lista: EvaluacionDb[] | null; error?: string; desactualizada?: string; asistencia?: AsistenciaDb | null; asistenciaLab?: AsistenciaDb | null } | null>(null);
  const [intentoEvaluaciones, setIntentoEvaluaciones] = useState(0);
  // Reintentar tocado: gira hasta que la relectura termine (bien o mal).
  const [releyendo, setReleyendo] = useState(false);
  // Se guardó asistencia y la pantalla todavía no se volvió a leer: Guardar firma espera (sin cambiar textos).
  const [relecturaPendiente, setRelecturaPendiente] = useState(false);
  // Sube con cada guardado de asistencia: una lectura tomada antes no se aplica (traería lo de antes).
  const versionAsistencia = useRef(0);
  // Hoja de evaluación abierta: una para editar o 'nueva'.
  const [editando, setEditando] = useState<EvaluacionDb | 'nueva' | null>(null);
  const [conNota, setConNota] = useState(false);
  const notaPedidaUsada = useRef(false);
  useEffect(() => {
    if (!notaPedida || notaPedidaUsada.current || !verParciales || evaluaciones?.id !== id || !evaluaciones?.lista) return;
    // Una sola vez: después se borra del enlace, para que no se vuelva a abrir sola.
    notaPedidaUsada.current = true;
    router.setParams({ nota: undefined });
    const e = pendienteDelExamen(notaPedida, evaluaciones.lista);
    if (!e) return; // No se sabe cuál es: queda la lista a la vista, como siempre.
    setConNota(true);
    setEditando(e);
  }, [notaPedida, verParciales, evaluaciones, id]);
  // Con qué tipo arranca la evaluación nueva (Regu o Recu directos).
  const [tipoNuevo, setTipoNuevo] = useState<'regularizacion' | 'recuperatorio' | 'laboratorio' | undefined>(undefined);
  useEffect(() => {
    setConfirmarFirmaManual(false);
    setCambiandoEstado(false);
    setVerRequisitos(false);
    setVerAsistencia(false);
  }, [id]);
  const agregar = (tipo?: 'regularizacion' | 'recuperatorio' | 'laboratorio') => {
    // Solo de laboratorio (Art. 35): lo que se agrega es el laboratorio. Un
    // "Parcial" se guardaría como teoría y la materia volvería a pedirla.
    setTipoNuevo(tipo ?? (esSoloLaboratorio(materia) ? 'laboratorio' : undefined));
    setEditando('nueva');
  };

  // Con la firma guardada: copia de cómo estaban las notas y la asistencia antes
  // del primer cambio, para habilitar "Actualizar firma" y poder deshacer.
  // Queda en el celular: sigue ahí aunque se salga de la app.
  const [copia, setCopiaEstado] = useState<{ id: string; valor: CopiaFirma | null } | null>(null);
  // Cada cambio local de la copia sube la versión: una lectura del almacenamiento que empezó
  // antes no la pisa al llegar tarde.
  const versionCopia = useRef(0);
  const setCopia = (c: { id: string; valor: CopiaFirma | null }) => {
    versionCopia.current += 1;
    setCopiaEstado(c);
  };
  // Se vuelve a leer al volver a la pantalla: la copia también se hace desde el detalle de la firma.
  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      let vivo = true;
      const version = versionCopia.current;
      const poner = (v: CopiaFirma | null) => {
        if (vivo && versionCopia.current === version) setCopiaEstado({ id, valor: v });
      };
      leerCopiaFirma(id).then(poner).catch(() => poner(null));
      return () => {
        vivo = false;
      };
    }, [id]),
  );
  // Si la firma guardada cambió (o se borró) por otro lado, la copia ya no sirve:
  // no se usa, y el próximo cambio la reemplaza.
  const copiaGuardada = copia?.id === id ? copia.valor : null;
  const copiaActual = copiaGuardada && firmaRespaldo != null && malla && Math.abs(copiaGuardada.firma - firmaRespaldo) < 0.5 ? copiaGuardada : null;
  const antesDeCambiar = async () => {
    if (!id || firmaRespaldo == null || copiaActual) return;
    // Siempre se mira lo guardado antes de pisarlo: puede haber una copia hecha desde el detalle
    // de la firma, o desde un render anterior que esta función todavía no ve (la memoria se
    // actualiza en el acto al guardar la copia).
    const hay = await leerCopiaFirma(id).catch(() => null);
    const listaAlDia = evaluaciones?.id === id && !!evaluaciones.lista && !evaluaciones.desactualizada;
    const paso = pasoAntesDeCambiar({ firma: firmaRespaldo, copia: hay, listaAlDia });
    if (paso === 'nada') return;
    if (paso === 'usar-copia') {
      setCopia({ id, valor: hay });
      return;
    }
    let nueva: CopiaFirma;
    if (paso === 'armar-con-lista') {
      nueva = { firma: firmaRespaldo, evaluaciones: evaluaciones!.lista!, asistencia: evaluaciones!.asistencia ?? null, asistenciaLab: evaluaciones!.asistenciaLab ?? null };
    } else {
      // La lista en pantalla puede no estar al día: la copia sale de la base. Si no se puede
      // leer, el cambio no se hace (el formulario queda abierto y el campo conserva lo escrito).
      const f = malla ? await cargarFirmas([id], { materias: malla.materiasDb, reglas: malla.reglas }).then((m) => m.get(id)).catch(() => undefined) : undefined;
      if (!f) throw new Error('No pudimos leer tus parciales para poder deshacer este cambio. Revisá tu conexión y probá de nuevo.');
      setEvaluaciones({ id, lista: f.evaluacionesDb, asistencia: f.asistencia ?? null, asistenciaLab: f.asistenciaLab ?? null });
      nueva = { firma: firmaRespaldo, evaluaciones: f.evaluacionesDb, asistencia: f.asistencia ?? null, asistenciaLab: f.asistenciaLab ?? null };
    }
    setCopia({ id, valor: nueva });
    await guardarCopiaFirma(miCuenta, id, nueva);
  };
  const plan = copiaActual && evaluaciones?.id === id && evaluaciones.lista && !evaluaciones.desactualizada
    ? planDeshacer(copiaActual, { evaluaciones: evaluaciones.lista, asistencia: evaluaciones.asistencia ?? null, asistenciaLab: evaluaciones.asistenciaLab ?? null })
    : null;
  const [confirmarDeshacerCambios, setConfirmarDeshacerCambios] = useState(false);
  // Asistencia escrita que todavía no se guardó: mientras tanto no se guarda ni se deshace la firma.
  const [pendientes, setPendientes] = useState<Record<string, EstadoPendiente>>({});
  const asistenciaPendiente = relecturaPendiente || Object.values(pendientes).some((p) => p != null);
  const esperaDeError = Object.values(pendientes).includes('revisar');
  const textoPendiente = esperaDeError ? 'Tenés asistencia sin guardar: revisala en Asistencia, más abajo.' : 'Guardando tu asistencia…';
  const marcarPendiente = (comp: string) => (p: EstadoPendiente) => {
    pendientesRef.current[comp] = p;
    setPendientes((x) => ((x[comp] ?? null) === p ? x : { ...x, [comp]: p }));
  };
  // Tras guardar la asistencia, la pantalla se vuelve a leer (firma, avisos) solo cuando el estudiante deja de
  // tocar: así nada se mueve ni aparece mientras cuenta. Al salir de la pantalla se lee igual.
  const pendientesRef = useRef<Record<string, EstadoPendiente>>({});
  const relecturaAsistencia = useRef<ReturnType<typeof setTimeout> | null>(null);
  const relecturaPedida = useRef(false);
  const leerDeNuevo = useRef<() => void>(() => {});
  useEffect(() => {
    leerDeNuevo.current = () => {
      relecturaPedida.current = false;
      setIntentoEvaluaciones((n) => n + 1);
      recargar();
    };
  });
  const pedirRelecturaAsistencia = () => {
    relecturaPedida.current = true;
    if (relecturaAsistencia.current) clearTimeout(relecturaAsistencia.current);
    const esperar = () => {
      relecturaAsistencia.current = setTimeout(() => {
        relecturaAsistencia.current = null;
        if (Object.values(pendientesRef.current).some((p) => p === 'guardando')) esperar();
        else leerDeNuevo.current();
      }, 1500);
    };
    esperar();
  };
  useEffect(() => () => {
    if (relecturaAsistencia.current) clearTimeout(relecturaAsistencia.current);
    if (relecturaPedida.current) leerDeNuevo.current();
  }, []);
  const [deshaciendo, setDeshaciendo] = useState(false);
  const [msgDeshacer, setMsgDeshacer] = useState<string | null>(null);
  const deshacerCambios = async () => {
    if (!id || !plan) return;
    setDeshaciendo(true);
    setMsgDeshacer(null);
    try {
      await aplicarDeshacer(miCuenta, id, plan);
      await borrarCopiaFirma(miCuenta, id);
      setCopia({ id, valor: null });
      // Lo deshecho se lee antes de volver a habilitar los campos: si no, un cambio en ese
      // momento armaría la copia con la asistencia de antes de deshacer.
      // Va aparte: si solo falla la relectura, lo deshecho ya quedó y no se avisa como error de Deshacer.
      if (malla) {
        const deshecho = copiaActual;
        try {
          const f = (await cargarFirmas([id], { materias: malla.materiasDb, reglas: malla.reglas })).get(id);
          if (f) setEvaluaciones({ id, lista: f.evaluacionesDb, asistencia: f.asistencia ?? null, asistenciaLab: f.asistenciaLab ?? null });
        } catch {
          // Sin poder releer: lo que quedó en la base es lo de la copia que se acaba de restaurar.
          if (deshecho) setEvaluaciones({ id, lista: deshecho.evaluaciones, asistencia: deshecho.asistencia, asistenciaLab: deshecho.asistenciaLab });
        }
      }
      vibrar('exito');
      setConfirmarDeshacerCambios(false);
      setIntentoEvaluaciones((n) => n + 1);
      recargar();
    } catch (e) {
      setConfirmarDeshacerCambios(false);
      setMsgDeshacer(textoError(e, 'No se pudieron deshacer los cambios.'));
      // Pudo quedar a medias: se vuelve a leer lo que hay.
      setIntentoEvaluaciones((n) => n + 1);
    } finally {
      setDeshaciendo(false);
    }
  };

  useEffect(() => {
    if (!estimar || !malla || !id) return;
    let vivo = true;
    const version = versionAsistencia.current;
    setEvaluaciones((e) => (e?.id === id && e.error ? null : e));
    const mostrar = (f: DatosFirma | undefined) => {
      setEvaluaciones({ id, lista: f?.evaluacionesDb ?? [], asistencia: f?.asistencia ?? null, asistenciaLab: f?.asistenciaLab ?? null });
      if (!f) {
        if (estimar) setFirmaEstimada({ id, valor: null });
        return;
      }
      if (!estimar) return;
      const regla = reglaDe(malla.reglas, id) ?? REGLA_POR_DEFECTO;
      // La misma lectura que la lista de Firma, Parciales e Inicio. La asistencia sin marcar se anota al guardar la firma.
      const { r, alcanza, completa, situacion, paraElRecu, resumen } = leerFirma(f, regla, {
        tieneLaboratorio: materia?.tiene_laboratorio, estado: malla.estados.get(id)?.estado, semestreOpuesto: malla.estados.get(id)?.semestreOpuesto,
      });
      const sinMarcar: ('teoria' | 'laboratorio')[] = [];
      if (asistenciaSinMarcar(aAsistencia(f.asistencia))) sinMarcar.push('teoria');
      if (tieneLab(f.evaluacionesDb) && regla.minimoAsistenciaLab != null && asistenciaSinMarcar(aAsistencia(f.asistenciaLab))) sinMarcar.push('laboratorio');
      // Laboratorio combinado con la teoría: la calculadora tampoco saca un promedio de firma.
      if (tieneLab(f.evaluacionesDb) && regla.modoLaboratorio === 'combinado') {
        setFirmaEstimada({ id, valor: null, situacion, resumen });
        return;
      }
      // Con todo cargado, la firma; si falta algo, el promedio de lo que lleva.
      // Solo laboratorio (Art. 35): lo que lleva es la nota del laboratorio.
      const parcial = r.teoria.noAplica ? r.laboratorio?.actual ?? null : promedioGeneralFcq(r.teoria.actual, r.laboratorio?.actual ?? null, regla.pesoLabPromedio);
      const debajo = [r.teoria, r.laboratorio].filter((c) => c != null && c.actual != null && c.actual < c.minimo) as { minimo: number }[];
      const aviso = paraElRecu != null
        ? 'Con los parciales solos no llegás a la firma, pero todavía podés ir al Recu. Fijate en "Parciales y firma".'
        : r.teoria.imposible || r.laboratorio?.imposible
        ? 'Con lo que llevás ya no llegás a la firma. Fijate en "Parciales y firma" si te corresponde el Recu o la Regu.'
        : debajo.length
          ? `Con lo que llevás todavía no llegás a la firma (${[r.teoria.noAplica ? null : `teoría ${r.teoria.minimo} %`, r.laboratorio ? `laboratorio ${r.laboratorio.minimo} %` : null].filter(Boolean).join(', ')}). El cálculo es para cuando firmes.`
          : undefined;
      const prom = promedioFirma(r, { recuperado: f.recuperado, pesoLabPromedio: regla.pesoLabPromedio });
      setFirmaEstimada({ id, situacion, resumen, valor: prom ?? (parcial == null ? null : Math.round(parcial + 1e-9)), aviso, completa, puede: alcanza && prom != null, faltaAsistencia: !r.firma && prom != null, sinMarcar, puedeRecu: puedeRecuperar(r.teoria) && !r.firma && (r.laboratorio == null || (r.laboratorio.actual != null && r.laboratorio.actual >= r.laboratorio.minimo)) && [r.asistencia, r.asistenciaLab].every((a) => asistenciaPosible(a) && (a == null || !!a.noAplica || a.porcentaje != null)) });
    };
    // Lo que otra pantalla ya leyó, si nadie guardó nada desde entonces: se entra con los parciales puestos y no a medias.
    const leida = evaluaciones?.id === id ? null : firmaLeida(id);
    if (leida) mostrar(leida);
    cargarFirmas([id], { materias: malla.materiasDb, reglas: malla.reglas })
      .then((firmas) => {
        if (!vivo) return;
        setReleyendo(false);
        // Se guardó asistencia después de pedir esta lectura: ya no es lo último; la relectura diferida trae lo nuevo.
        if (version !== versionAsistencia.current) return;
        setRelecturaPendiente(false);
        mostrar(firmas.get(id));
      })
      .catch((e) => {
        if (!vivo) return;
        setReleyendo(false);
        if (version !== versionAsistencia.current) return;
        setRelecturaPendiente(false);
        // Si ya había notas cargadas de esta materia (una relectura tras guardar o deshacer,
        // por ejemplo sin conexión), se dejan como están: no se desmontan los campos ni se
        // pierde lo escrito. El error con Reintentar es solo para la primera carga.
        setEvaluaciones((prev) => trasErrorDeLectura(prev, id, (p) => p.lista != null, { id, lista: null, error: textoError(e, 'No pudimos cargar tus evaluaciones.') }, textoError(e, 'No pudimos actualizar tus parciales.')));
        // La firma calculada sí se descarta: con datos que pueden no estar al día no se ofrece guardarla.
        if (estimar) setFirmaEstimada({ id, valor: null, error: true });
      });
    return () => {
      vivo = false;
    };
  }, [estimar, malla, id, intentoEvaluaciones]);
  const notaNum = seminario || notaTxt.trim() === '' ? null : Number(notaTxt.replace(',', '.'));
  // Art. 58: la calificación final es un número entero de 2 a 5.
  const notaValida = notaNum == null || (Number.isInteger(notaNum) && notaNum >= 2 && notaNum <= 5);
  // Deja de estar aprobada con un final aprobado cargado: ese final se borra al guardar.
  // Deshacer la recursada. Sin conexión el pedido puede quedar colgado: a los 20 s se avisa
  // que no sabemos si se guardó, y "Reintentar" primero relee la materia (si ya se deshizo, no se repite).
  const LIMITE_DESHACER_MS = 20000;
  const hacerDeshacer = async () => {
    if (!materia) return;
    setEstadoDeshacer({ fase: 'guardando' });
    try {
      await conLimiteDeTiempo(deshacerRecursada(miCuenta, materia.id), LIMITE_DESHACER_MS);
      setConfirmarDeshacer(false);
      setEstadoDeshacer({ fase: 'hecho', texto: 'Listo, la materia volvió a como estaba.' });
      vibrar('exito');
      recargar();
    } catch (e) {
      setConfirmarDeshacer(false);
      // Un primer intento que llegó aunque no lo supimos: el servidor ya no tiene respaldo.
      if (/no hay nada para deshacer/i.test(textoError(e, ''))) {
        setEstadoDeshacer({ fase: 'hecho', texto: 'Ya estaba deshecho: el cambio se había guardado. La materia volvió a como estaba.' });
        recargar();
        return;
      }
      const red = esErrorDeRed(e);
      setEstadoDeshacer({
        fase: 'error',
        texto: red
          ? 'No sabemos si se deshizo: se cortó la conexión. Cuando vuelva, tocá Reintentar: primero revisamos cómo quedó la materia.'
          : textoError(e, 'No se pudo deshacer.'),
      });
    }
  };
  const reintentarDeshacer = async () => {
    setEstadoDeshacer({ fase: 'revisando' });
    try {
      const m = await conLimiteDeTiempo(cargarMalla(planId, perfil?.carrera_id), LIMITE_DESHACER_MS);
      setDatos(m);
      if (!m.estados.get(id ?? '')?.puedeDeshacerRecursada) {
        setEstadoDeshacer({ fase: 'hecho', texto: 'Ya estaba deshecho: el cambio se había guardado. La materia volvió a como estaba.' });
        return;
      }
    } catch (e) {
      setEstadoDeshacer({ fase: 'error', texto: esErrorDeRed(e) ? 'Seguimos sin conexión. Probá de nuevo cuando vuelva.' : textoError(e, 'No pudimos revisar cómo quedó la materia.') });
      return;
    }
    await hacerDeshacer();
  };

  const finalesAprobados = actual?.estado === 'aprobada' && estado !== 'aprobada'
    ? (malla?.intentos ?? []).filter((i) => i.materiaId === id && i.nota >= 2)
    : [];
  // Pasar a Pendiente o a Cursando puede borrar una firma: la que se ve, la
  // guardada detrás de "cursando" o la que quedó de respaldo al recursar.
  const pierde = loQueSePierde(actual, borrador);
  // Sacarla de Aprobada: la nota deja de contar (aunque no haya firma). Ese aviso reemplaza al de la firma.
  const avisoDejarAprobada = actual?.estado === 'aprobada' && borrador !== 'aprobada'
    ? textoAlDejarAprobada({
        nuevo: borrador,
        notaFinal: actual.notaFinal,
        finalesAprobados: (malla?.intentos ?? []).filter((i) => i.materiaId === id && i.nota >= 2).length,
        conFirma: actual.promedioFirma != null || !!actual.periodo,
      })
    : null;
  const avisoCambioEstado = [avisoDejarAprobada ?? (pierde && pierde !== 'respaldo' ? TEXTOS_PIERDE[pierde] : null), pierde === 'respaldo' ? TEXTOS_PIERDE.respaldo : null].filter(Boolean).join(' ') || null;
  const cambio = estado !== (actual?.estado ?? 'pendiente') || (estado === 'aprobada' && notaNum !== (actual?.notaFinal ?? null));

  // Guarda la firma (desde el botón de "Parciales y firma" o escribiéndola en "Final", que la pide en una ventana).
  const guardarFirmaAhora = async (f: number, desdeVentana = false) => {
    const yaFirmada = actual?.estado === 'firmada';
    // Con notas cargadas que no alcanzan, no se puede firmar a mano: se dice qué falta.
    // También escribiéndola en "Final": con asistencia sin guardar se espera.
    if (asistenciaPendiente) throw new Error(esperaDeError ? 'Tenés asistencia sin guardar: revisala en Asistencia, en "Parciales y firma", y probá de nuevo.' : 'Esperá a que se guarde tu asistencia y probá de nuevo.');
    const motivo = malla ? await motivoNoPuedeFirmar(id!, malla.reglas, materia?.tiene_laboratorio ?? false) : null;
    if (motivo) throw new Error(motivo);
    await guardarFirma(miCuenta, id!, f);
    // Firma nueva guardada: lo de antes ya no se deshace.
    setCopia({ id: id!, valor: null });
    await borrarCopiaFirma(miCuenta, id!).catch(() => {});
    recargar();
    // Recién firmada: si tiene clases en la agenda, preguntar si ya terminaron.
    if (!yaFirmada && actual?.estado !== 'aprobada') {
      setTrasQuitar('');
      // Si esta consulta falla, la firma ya quedó guardada: no mostrar error.
      const clases = await clasesEnAgendaDe(id!).catch(() => 0);
      // La otra ventana se cierra primero (en iOS dos ventanas juntas fallan).
      if (desdeVentana) setTimeout(() => setClasesEnAgenda(clases), 400);
      else setClasesEnAgenda(clases);
    }
  };
  const [guardandoFirmaDirecta, setGuardandoFirmaDirecta] = useState(false);
  const [msgFirmaDirecta, setMsgFirmaDirecta] = useState<string | null>(null);
  const guardarFirmaDirecta = async (f: number, sinMarcar: ('teoria' | 'laboratorio')[] = []) => {
    setGuardandoFirmaDirecta(true);
    setMsgFirmaDirecta(null);
    try {
      if (sinMarcar.length && malla) {
        // Se vuelve a leer: si la asistencia se escribió recién, no se pisa con la cumplida.
        const hoy = (await cargarFirmas([id!], { materias: malla.materiasDb, reglas: malla.reglas })).get(id!);
        const cambio = sinMarcar.some((comp) => !asistenciaSinMarcar(aAsistencia((comp === 'teoria' ? hoy?.asistencia : hoy?.asistenciaLab) ?? null)));
        if (cambio) {
          setIntentoEvaluaciones((n) => n + 1);
          throw new Error('Tu asistencia cambió recién. Revisá el resultado y volvé a tocar el botón.');
        }
        for (const comp of sinMarcar) await guardarAsistencia(miCuenta, id!, comp, { ...ASISTENCIA_SUPUESTA });
      }
      await guardarFirmaAhora(f);
      vibrar('exito');
    } catch (e) {
      setMsgFirmaDirecta(textoError(e, 'No se pudo guardar la firma.'));
    } finally {
      setGuardandoFirmaDirecta(false);
    }
  };
  const estadoElegido = estado;
  const notaElegida = notaNum;
  const guardar = async (over?: { estado: EstadoMateria; nota: number | null }): Promise<boolean> => {
    const estado = over?.estado ?? estadoElegido;
    const notaNum = over ? over.nota : notaElegida;
    if (!malla || !id) return false;
    // Aprobada pide la nota: sin ella la materia quedaría aprobada sin contar en el promedio.
    if (estado === 'aprobada' && notaNum == null && !seminario) {
      setMsg({ tipo: 'error', texto: 'Falta tu nota final (entera, de 2 a 5). Escribila para guardar la materia como aprobada.' });
      return false;
    }
    setGuardando(true);
    setMsg(null);
    try {
      if (estado === 'firmada') {
        const motivo = await motivoNoPuedeFirmar(id, malla.reglas, materia?.tiene_laboratorio ?? false);
        if (motivo) {
          setMsg({ tipo: 'error', texto: motivo });
          return false;
        }
      }
      const nuevos = seDesbloquean(id, estado, malla.prerrequisitos, malla.estados).map(info!.nombre);
      await guardarEstadoMateria(miCuenta, id, estado, notaNum);
      const estados = new Map(malla.estados);
      if (estado === 'pendiente') estados.delete(id);
      else estados.set(id, { estado, notaFinal: estado === 'aprobada' ? notaNum : null, promedioFirma: actual?.promedioFirma ?? null, periodo: actual?.periodo ?? null, semestreOpuesto: actual?.semestreOpuesto });
      setDatos({ ...malla, estados });
      // Se borraron finales aprobados: recarga para que el promedio quede al día.
      const borraFinales = actual?.estado === 'aprobada' && estado !== 'aprobada' && (malla.intentos ?? []).some((i) => i.materiaId === id && i.nota >= 2);
      if (borraFinales) {
        recargar();
        setVersionFinales((v) => v + 1);
      }
      vibrar('exito');
      const firmo = estado === 'firmada' && actual?.estado !== 'firmada' && actual?.estado !== 'aprobada';
      const desbloqueadas = nuevos.length ? ` Ahora podés cursar: ${nuevos.join(', ')}.` : '';
      setMsg({
        tipo: 'exito',
        texto: nuevos.length
          ? `${firmo ? 'Firma registrada' : 'Guardado'}. Ahora podés cursar: ${nuevos.join(', ')}.`
          : firmo ? `Firma registrada en ${materia?.nombre ?? 'la materia'}.` : 'Guardado.',
      });
      // Recién firmada: si tiene clases en la agenda, preguntar si ya terminaron.
      if (firmo) {
        setTrasQuitar(desbloqueadas);
        // Si esta consulta falla, el estado ya quedó guardado: no mostrar error.
        const clases = await clasesEnAgendaDe(id).catch(() => 0);
        // Desde la ventana de estado: se cierra primero (en iOS dos ventanas juntas fallan).
        if (over) {
          setCambiandoEstado(false);
          await new Promise((r) => setTimeout(r, 350));
        }
        setClasesEnAgenda(clases);
      }
      return true;
    } catch (e) {
      setMsg({ tipo: 'error', texto: textoError(e, 'No se pudo guardar.') });
      return false;
    } finally {
      setGuardando(false);
    }
  };

  if (cargando && !malla) return <Pantalla><BarraSuperior titulo="Materia" onVolver={volver}><NombreQueLlega estilo={[texto.titulo, { color: colores.texto }]} /></BarraSuperior><Cargando /></Pantalla>;
  if (!materia || !info) {
    return (
      <Pantalla>
        <BarraSuperior titulo="Materia" onVolver={volver} />
        <EstadoVacio icono="help-circle-outline" titulo="No encontramos esta materia" texto={error ?? undefined} />
      </Pantalla>
    );
  }

  // La insignia muestra lo guardado, no lo que se está eligiendo abajo.
  const guardado = actual?.estado ?? 'pendiente';
  const claveEstado = guardado === 'pendiente' && info.faltan ? 'bloqueada' : guardado;
  const c = coloresEstado[claveEstado];

  // La cuenta de la firma de esta materia (de otra, o con error, no se usa).
  const f = firmaEstimada?.id === materia.id && !firmaEstimada.error ? firmaEstimada : null;
  const listas = evaluaciones?.id === materia.id ? evaluaciones.lista : null;
  const puedeFirmar = !!f && f.valor != null && !!f.puede;
  // Con firma guardada: si cambió una nota o la asistencia se ofrece actualizarla.
  const distinta = firmaRespaldo != null && !!f?.completa && f.valor != null && Math.abs(f.valor - firmaRespaldo) >= 0.5;
  const cambioFirma = !!plan?.hayCambios || distinta;
  const botonFirma = !puedeFirmar ? null : firmaRespaldo == null ? `Guardar firma (${pct(f!.valor)})` : cambioFirma ? `Actualizar firma (${pct(f!.valor)})` : null;
  const soloLab = esSoloLaboratorio(materia);

  // Regu y Recu: solo cuando toca, y uno solo por cursada. Con un Recu rendido no se ofrece agregar la Regu
  // (la base la rechaza): si faltó a un parcial, se ofrece cambiar ese Recu a Regu.
  const teoricos = (listas ?? []).filter((e) => e.componente === 'teoria' && !esRecuperatorio(e) && !esRegularizacion(e));
  const hayRegu = (listas ?? []).some(esRegularizacion);
  const recuRendido = (listas ?? []).find((e) => esRecuperatorio(e) && e.rendida) ?? null;
  const faltos = teoricos.filter((e) => e.falto && !e.rendida).length;
  // Con dos ausencias no se puede regularizar (Art. 40): no se ofrece.
  const faltoAUno = faltos === 1;
  const recuAIntercambiar = !hayRegu && faltoAUno ? recuRendido : null;
  const recuRegu = hayRegu || recuRendido ? null
    : faltoAUno ? 'regu'
    : !(listas ?? []).some(esRecuperatorio) && teoricos.every((e) => e.rendida) && !actual?.semestreOpuesto && f?.puedeRecu ? 'recu'
    : null;
  /** Los parciales primero, después el Recu o la Regu, y al final el laboratorio. */
  const orden = (e: EvaluacionDb) => (e.componente === 'laboratorio' ? 2 : esRegularizacion(e) || esRecuperatorio(e) ? 1 : 0);

  /** Lo primero de "Parciales y firma": cómo está la firma y qué falta. */
  const resumen: ResumenFirma = firmaRespaldo != null
    ? {
        titulo: `Tu firma: ${pct(firmaRespaldo)}`,
        barras: [],
        detalle: asistenciaPendiente && esperaDeError ? textoPendiente
          : !cambioFirma ? (sinRespaldoHoy ? 'Hoy no la respaldan tus parciales.' : null)
          : puedeFirmar ? 'Cambiaste un puntaje o tu asistencia: podés actualizarla.'
          : !f ? 'Calculando tu firma con los cambios…'
          : f.faltaAsistencia ? 'Con la asistencia que pusiste no llegás al mínimo.'
          : f.valor == null || !f.completa ? 'Para actualizarla, cargá todo lo que rendiste.'
          : 'Con tus parciales de hoy no llegás a la firma.',
      }
    : guardado === 'firmada' || guardado === 'aprobada'
      ? { titulo: guardado === 'firmada' ? 'Ya firmaste esta materia' : 'Ya aprobaste esta materia', barras: f?.resumen?.barras ?? [], detalle: puedeFirmar ? 'Con tus parciales ya podés guardar con cuánto firmaste.' : 'Si cargás tus parciales, calculamos con cuánto firmaste.' }
      : f?.resumen
        // Laboratorio y teoría en una sola nota: la app no saca el porcentaje, así que se marca a mano.
        ? { ...f.resumen, detalle: asistenciaPendiente && esperaDeError ? textoPendiente : f.puede == null && f.resumen.titulo === 'Ya llegás a la firma' ? 'Cuando firmes, cambiá el estado de la materia arriba.' : f.resumen.detalle }
        : { titulo: firmaEstimada?.id === materia.id && firmaEstimada.error ? 'No pudimos calcular tu firma ahora' : f ? 'Todavía no cargaste parciales' : 'Calculando tu firma…', barras: [], detalle: firmaEstimada?.id === materia.id && firmaEstimada.error ? 'Revisá tu conexión y probá de nuevo.' : null };

  const nombreEstado = claveEstado === 'firmada' ? 'Firmada' : c.nombre;
  const valorALaDerecha = (texto: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s }}>
      <Text style={{ fontFamily: fuentes.semibold, fontSize: 15, color: colores.marino }}>{texto}</Text>
      <Ionicons name="chevron-forward" size={16} color={colores.textoTenue} />
    </View>
  );
  const requisitos = (
    <>
      <Seccion>Prerrequisitos</Seccion>
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        {info.requisitos.length === 0 ? (
          <Fila icono="sparkles-outline" titulo="Sin prerrequisitos" detalle="Podés cursarla cuando quieras." ultima />
        ) : (
          info.requisitos.map((r, i) => (
            <Fila
              key={r.requiereId}
              icono={r.ok ? 'checkmark' : 'lock-closed'}
              colorIcono={r.ok ? colores.verde : colores.gris}
              fondoIcono={r.ok ? fondos.verdeFondo : fondos.grisFondo}
              titulo={r.nombre}
              detalle={`Tenerla ${r.tipo}`}
              onPress={() => abrirPantalla(`/materia/${r.requiereId}`)}
              ultima={i === info.requisitos.length - 1}
            />
          ))
        )}
      </Tarjeta>

      {info.habilita.length > 0 && (
        <>
          <Seccion>Te habilita para</Seccion>
          <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
            {info.habilita.map((h, i) => (
              <Fila
                key={h.materiaId}
                icono="arrow-forward"
                titulo={h.nombre}
                detalle={`Pide esta materia ${h.tipo}`}
                onPress={() => abrirPantalla(`/materia/${h.materiaId}`)}
                ultima={i === info.habilita.length - 1}
              />
            ))}
          </Tarjeta>
        </>
      )}
    </>
  );

  return (
    <>
    <Pantalla>
      <BarraSuperior titulo={nombreNivel(materia.semestre)} onVolver={volver} derecha={<BotonGlosario />}>
        <TituloQueLlega lugar="grande" estilo={[texto.titulo, { color: colores.texto }]}>{materia.nombre}</TituloQueLlega>
        <Parte>
        <Text style={[s.filaDetalle, { marginTop: 2 }]}>
          {[materia.codigo, materia.horas ? `${materia.horas} horas` : null, materia.creditos ? `${materia.creditos} créditos` : null, materia.tiene_laboratorio ? 'con laboratorio' : null, materia.grupo_optativa_id ? 'optativa' : null].filter(Boolean).join(' - ')}
        </Text>
        {/* El estado se cambia tocándolo. Los seminarios lo eligen abajo. */}
        <Pressable
          disabled={seminario}
          onPress={() => { setBorrador(actual?.estado ?? 'pendiente'); setMsg(null); setCambiandoEstado(true); }}
          accessibilityRole={seminario ? 'text' : 'button'}
          accessibilityLabel={`Estado: ${nombreEstado}${seminario ? '' : '. Cambiar'}`}
          hitSlop={8}
          style={({ pressed }) => ({ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34, paddingHorizontal: espacio.m, marginTop: espacio.s, borderRadius: radio.pill, backgroundColor: fondos.superficieBlanca, opacity: pressed ? 0.6 : 1 })}
        >
          <Text style={{ fontFamily: fuentes.semibold, fontSize: 14, color: colores.marino }}>{nombreEstado}</Text>
          {!seminario && <Ionicons name="chevron-down" size={15} color={colores.marino} />}
        </Pressable>
        </Parte>
      </BarraSuperior>
      <AvisoSinConexion texto={sinConexion && malla ? error : null} />

      {/* Los apuntes de esta materia, siempre arriba de todo. */}
      <ApuntesMateria materiaId={materia.id} />

      {seminario ? (
        <>
          <Seccion>¿Cómo vas con esta materia?</Seccion>
          <SelectorEstado valor={vista} onCambio={cambiarVista} sinFirma bloqueada={bloqueada} />
          <Mensaje tipo="info" texto="Los seminarios no llevan nota: se aprueban o no. No tienen firma ni final y no cuentan para tu promedio." />
        </>
      ) : (
        <>
          <Segmentado<'firma' | 'final'>
            opciones={[{ valor: 'firma', texto: 'Parciales y firma' }, { valor: 'final', texto: 'Final' }]}
            valor={enFinal ? 'final' : 'firma'}
            // Deshacer y los avisos no cambian al ir y volver: cada parte respeta el estado guardado.
            onCambio={(v) => { if ((v === 'final') !== enFinal) cambiarVista(v === 'final' ? 'finales' : vistaDeParciales(actual?.estado)); }}
            deshabilitadas={bloqueada ? ['final'] : []}
            estilo={{ marginBottom: espacio.m }}
          />
          {/* Ventana desde abajo: el estado solo cambia al tocar "Listo" (cerrar sin Listo lo descarta). */}
          <Hoja
            visible={cambiandoEstado}
            titulo="Estado de la materia"
            onCerrar={() => setCambiandoEstado(false)}
            pie={(
              <Boton
                texto="Listo"
                icono="checkmark"
                cargando={guardando}
                deshabilitado={borrador === (actual?.estado ?? 'pendiente') || borrador === 'aprobada'}
                onPress={() => {
                  // Solo se cierra si se guardó: si falla, queda la elección y el error.
                  const hacer = async () => {
                    if (await guardar({ estado: borrador, nota: borrador === 'aprobada' ? actual?.notaFinal ?? null : null })) setCambiandoEstado(false);
                  };
                  // Si se borra una firma (el % o el semestre) o deja de contar una nota, se pide confirmación.
                  if (avisoCambioEstado) {
                    const a = ({ pendiente: 'Pendiente', cursando: 'Cursando', firmada: 'Firmada', aprobada: 'Aprobada' } as const)[borrador];
                    confirmarAccion(`¿Pasar la materia a ${a}?`, avisoCambioEstado, `Pasar a ${a}`, () => { void hacer(); });
                  } else void hacer();
                }}
              />
            )}
          >
            <SelectorEstado valor={borrador} onCambio={(v) => { if (v !== 'finales') setBorrador(v); }} opciones={['pendiente', 'cursando', 'firmada', 'aprobada']} nombreFirma="Firma" bloqueada={bloqueada} />
            {borrador === 'aprobada' && (
              <>
                {/* La nota se carga en un solo lugar: Final. Acá solo se marca el estado. */}
                <Text style={[s.filaDetalle, { marginTop: espacio.m }]}>Una materia queda aprobada al cargar tu nota en Final: así cuenta en el promedio.</Text>
                <Enlace
                  texto="Cargar mi nota en Final"
                  onPress={() => {
                    setCambiandoEstado(false);
                    cambiarVista('finales');
                  }}
                />
              </>
            )}
            {avisoCambioEstado && <Mensaje tipo="info" texto={avisoCambioEstado} />}
            {msg?.tipo === 'error' && <Mensaje texto={msg.texto} tipo="error" />}
          </Hoja>
        </>
      )}

      {bloqueada && <Mensaje tipo="info" texto={`Te ${info.faltan === 1 ? 'falta 1 requisito' : `faltan ${info.faltan} requisitos`} para cursarla.`} />}
      {/* Un solo cálculo para el aviso y el botón (auditoría externa): si con las notas de ahora
          ya se puede guardar la firma, el aviso de "faltan datos" no se muestra. */}
      {!!actual?.avisoFirmaSinRespaldo && !puedeFirmar && <Mensaje tipo="info" texto={actual.avisoFirmaSinRespaldo} />}
      {seminario && (
        <>
          {finalesAprobados.length > 0 && (
            <Mensaje
              tipo="info"
              texto={`Al guardar se borra ${finalesAprobados.length === 1 ? `el final aprobado que cargaste (nota ${finalesAprobados[0].nota})` : 'los finales aprobados que cargaste'} y deja de contar en tu promedio. Los aplazos se conservan.`}
            />
          )}
          {cambio && <Boton texto="Guardar" icono="checkmark" onPress={() => guardar()} cargando={guardando} estilo={{ marginTop: espacio.m }} />}
        </>
      )}
      {msg && <Mensaje texto={msg.texto} tipo={msg.tipo} />}

      {muestraDeshacerRecursada(actual) && actual && (
        <Tarjeta estilo={{ marginTop: espacio.m }}>
          <Text style={s.cuerpo}>{actual.estado === 'firmada'
              ? 'Quedaste en el semestre opuesto con tu firma conservada: no rendís parciales, vas directo a los finales.'
              : `Marcaste que volvés a cursar esta materia${actual.semestreOpuesto ? ' en el semestre opuesto' : ''}.`}</Text>
          <Text style={[s.filaDetalle, { marginTop: 4 }]}>
            {actual.estado === 'firmada'
              ? '¿Fue un error? Lo podés deshacer mientras no cargues finales nuevos.'
              : '¿Fue un error? Lo podés deshacer mientras no cargues parciales, asistencia ni finales nuevos.'}
          </Text>
          {estadoDeshacer?.fase === 'error' ? (
            <>
              <Mensaje tipo="error" texto={estadoDeshacer.texto} />
              <Boton
                texto="Reintentar"
                icono="refresh"
                variante="secundario"
                compacto
                estilo={{ marginTop: espacio.s, alignSelf: 'flex-start' }}
                onPress={reintentarDeshacer}
              />
            </>
          ) : (
            <Boton
              texto={estadoDeshacer?.fase === 'revisando' ? 'Revisando cómo quedó…' : 'Deshacer'}
              icono="arrow-undo"
              variante="secundario"
              compacto
              cargando={estadoDeshacer?.fase === 'guardando' || estadoDeshacer?.fase === 'revisando'}
              estilo={{ marginTop: espacio.s, alignSelf: 'flex-start' }}
              onPress={() => setConfirmarDeshacer(true)}
            />
          )}
          <Confirmacion
            visible={confirmarDeshacer}
            titulo="¿Deshacer la recursada?"
            detalle="La materia vuelve a como estaba antes, con tu firma, tus parciales y tus finales."
            textoBoton="Deshacer"
            icono="arrow-undo"
            cargando={estadoDeshacer?.fase === 'guardando'}
            onConfirmar={() => { void hacerDeshacer(); }}
            onCancelar={() => setConfirmarDeshacer(false)}
          />
        </Tarjeta>
      )}
      {estadoDeshacer?.fase === 'hecho' && <Mensaje tipo="exito" texto={estadoDeshacer.texto} />}

      <Cambia alInstante={!eligioVista} clave={!enFinal ? 'parciales' : soloNota ? 'nota' : 'final'}>
      {/* Final: cuánto necesitás, las fechas, tus intentos y registrar. Con un final aprobado la materia queda aprobada sola. */}
      {enFinal && !soloNota && (
        <>
          <TarjetaFinales
            actualizando={desactualizado}
            sinConexion={sinConexion}
            conLaboratorio={usaLaboratorio(evaluaciones?.id === materia.id ? evaluaciones.lista ?? [] : [], materia.tiene_laboratorio)}
            onGuardarFirma={(f) => guardarFirmaAhora(f, true)}
            key={versionFinales}
            materiaId={materia.id}
            nivel={materia.semestre}
            periodoFirma={actual?.periodo}
            semestreOpuesto={actual?.semestreOpuesto}
            anioPlan={malla?.plan?.anio}
            firma={firmaGuardada}
            firmaEstimada={firmaEstimada?.id === materia.id && !firmaEstimada.error && firmaEstimada.puede ? firmaEstimada.valor : null}
            loQueLleva={firmaEstimada?.id === materia.id && !firmaEstimada.error ? firmaEstimada.valor : null}
            avisoFirma={firmaEstimada?.id === materia.id ? firmaEstimada.aviso : undefined}
            fechas={<FechasDeLaMateria materiaId={materia.id} />}
            aprobada={actual?.estado === 'aprobada'}
            firmada={actual?.estado === 'firmada'}
            onGuardado={() => { setEstadoDeshacer(null); recargar(); }}
            onSoloNota={sinFinalesCargados ? () => elegirSoloNota(true) : undefined}
            onIrAParciales={() => cambiarVista(vistaDeParciales(actual?.estado))}
          />
        </>
      )}
      {enFinal && soloNota && (
        <>
          <Campo
            etiqueta="Nota final (2 a 5)"
            value={notaTxt}
            onChangeText={setNotaTxt}
            keyboardType="number-pad"
            maxLength={4}
            placeholder="Ej. 4"
            estilo={{ marginTop: espacio.m }}
          />
          {!notaValida && <Mensaje texto="La nota final es un número entero de 2 a 5." />}
          {notaNum == null && <Text style={[s.filaDetalle, { marginTop: espacio.xs }]}>Escribí tu nota final (entera, de 2 a 5) para poder guardar.</Text>}
          <Mensaje
            tipo="info"
            texto="La materia queda aprobada con esa nota y cuenta en tu promedio, pero no se registra ningún final rendido: no suma intentos ni aparece en tus finales. Si querés llevar esa cuenta, registrá cada final."
          />
          <Boton texto="Guardar" icono="checkmark" onPress={() => guardar()} cargando={guardando} deshabilitado={!cambio || !notaValida || notaNum == null} />
          <Boton texto="Prefiero registrar cada final" variante="fantasma" compacto icono="create-outline" onPress={() => elegirSoloNota(false)} />
        </>
      )}

      <View style={enFinal ? ESCONDIDO : null}>
      {/* Pendiente: qué pide y qué habilita, a la vista. */}
      {guardado === 'pendiente' && requisitos}
      {conNotas && (
        <>
          <Tarjeta estilo={guardado === 'pendiente' ? { marginTop: espacio.m } : undefined}>
            <Text style={{ fontFamily: fuentes.bold, fontSize: 18, lineHeight: 24, letterSpacing: -0.4, color: colores.texto }} accessibilityLiveRegion="polite">{resumen.titulo}</Text>
            {resumen.barras.map((x) => (
              <View key={x.nombre ?? 'firma'} style={{ marginTop: espacio.s }} accessible accessibilityLabel={`${x.nombre ? `${x.nombre}: ` : ''}vas ${pct(x.vas)}, necesitás ${pct(x.necesitas)}`}>
                {x.nombre ? <Text style={[s.filaDetalle, { fontFamily: fuentes.semibold }]}>{x.nombre}</Text> : null}
                <BarraProgreso valor={x.necesitas > 0 ? (x.vas / x.necesitas) * 100 : 100} alto={10} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: espacio.s, marginTop: 4 }}>
                  <Text style={{ fontFamily: fuentes.semibold, fontSize: 14, color: colores.marino }}>{`Vas ${pct(x.vas)}`}</Text>
                  <Text style={[s.filaDetalle, { fontSize: 14 }]}>{`Necesitás ${pct(x.necesitas)}`}</Text>
                </View>
              </View>
            ))}
            {resumen.detalle ? <Text style={[s.filaDetalle, { marginTop: espacio.s }]}>{resumen.detalle}</Text> : null}
            {/* Con teoría y laboratorio, el promedio de los dos es la firma: se dice aparte. */}
            {firmaRespaldo == null && !puedeFirmar && resumen.barras.length > 1 && f?.valor != null && (
              <Text style={[s.filaDetalle, { marginTop: espacio.xs }]}>{`Tu firma hasta ahora: ${pct(f.valor)}.`}</Text>
            )}
            {botonFirma && (
              <>
                <Boton
                  texto={botonFirma}
                  icono="ribbon-outline"
                  onPress={() => { if (!asistenciaPendiente) guardarFirmaDirecta(f!.valor!, f!.sinMarcar); }}
                  cargando={guardandoFirmaDirecta}
                  deshabilitado={asistenciaPendiente}
                  estilo={{ marginTop: espacio.m }}
                />
                {!!f!.sinMarcar?.length && <Text style={[s.filaDetalle, { marginTop: espacio.xs }]}>Damos por cumplida la asistencia mínima.</Text>}
              </>
            )}
            {msgFirmaDirecta && <Mensaje tipo="error" texto={msgFirmaDirecta} />}
            {firmaRespaldo != null && (
              <>
                {plan?.hayCambios && (plan.deshacible ? (
                  <Boton
                    texto="Deshacer cambios"
                    icono="arrow-undo"
                    variante="suave"
                    onPress={() => setConfirmarDeshacerCambios(true)}
                    deshabilitado={guardandoFirmaDirecta || deshaciendo || asistenciaPendiente}
                    estilo={{ marginTop: espacio.s }}
                  />
                ) : (
                  <Text style={[s.filaDetalle, { marginTop: espacio.xs }]}>Este cambio incluye tu Recu o tu Regu: para deshacerlo, editá esa evaluación.</Text>
                ))}
                {msgDeshacer && <Mensaje tipo="error" texto={msgDeshacer} />}
                <Confirmacion
                  visible={confirmarDeshacerCambios}
                  titulo="¿Deshacer los cambios?"
                  detalle={`Tus parciales y tu asistencia vuelven a como estaban cuando guardaste tu firma de ${pct(copiaActual?.firma ?? firmaRespaldo)}.`}
                  textoBoton="Deshacer"
                  icono="arrow-undo"
                  cargando={deshaciendo}
                  onConfirmar={deshacerCambios}
                  onCancelar={() => setConfirmarDeshacerCambios(false)}
                />
              </>
            )}
          </Tarjeta>
          {/* Faltó a un parcial y no cargó la Regu: la firma guardada puede no ser la actual. */}
          {(firmaGuardada != null || actual?.estado === 'firmada') && faltos > 0 && !hayRegu && (
            <Mensaje tipo="info" texto={`Marcaste que faltaste a ${faltoAUno ? 'un parcial' : `${faltos} parciales`}: tu firma guardada${firmaGuardada != null ? ` (${pct(firmaGuardada)})` : ''} puede no ser la actual.${faltoAUno ? ' Cargá tu Regu para actualizarla.' : ''}`} />
          )}
          <Seccion>{materia.tiene_laboratorio ? 'Parciales y laboratorio' : 'Parciales'}</Seccion>
          {/* La última relectura falló: lo que se ve puede no estar al día, y la firma no se ofrece hasta releer. */}
          {evaluaciones?.id === materia.id && evaluaciones.desactualizada ? (
            <View style={{ marginBottom: espacio.s }}>
              <Mensaje tipo="info" texto={`${evaluaciones.desactualizada} Lo que ves puede no estar al día: hasta que se actualice no se puede guardar la firma ni deshacer cambios.`} />
              <Boton texto="Reintentar" variante="fantasma" compacto icono="refresh" cargando={releyendo} onPress={() => { setReleyendo(true); setIntentoEvaluaciones((n) => n + 1); }} estilo={{ alignSelf: 'flex-start' }} />
            </View>
          ) : null}
          <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
            {evaluaciones?.id !== materia.id ? (
              <Text style={[s.filaDetalle, { paddingVertical: espacio.m }]}>Cargando…</Text>
            ) : listas == null ? (
              <View style={{ paddingVertical: espacio.m }}>
                <Text style={s.filaDetalle}>{evaluaciones.error ?? 'No pudimos cargar tus evaluaciones.'}</Text>
                <Boton texto="Reintentar" variante="fantasma" compacto icono="refresh" onPress={() => setIntentoEvaluaciones((n) => n + 1)} estilo={{ marginTop: espacio.s }} />
              </View>
            ) : (
              <>
                {listas.length === 0 && !materia.tiene_laboratorio && (
                  <Text style={[s.filaDetalle, { paddingVertical: espacio.m }]}>{esSinClases(materia)
                    ? 'Esta materia no tiene parciales en el plan. Si te toman alguna evaluación, cargala acá.'
                    : 'Todavía no cargaste parciales.'}</Text>
                )}
                {/* Los parciales, el Recu o la Regu, y el laboratorio al final. */}
                <Filas>{[...listas].sort((x, y) => orden(x) - orden(y)).map((e) => {
                  const p = porcentajeEvaluacion(aEvaluacion(e));
                  const conValor = e.rendida && p != null;
                  const valor = conValor ? pct(Math.round(p * 10) / 10) : 'Cargar';
                  const detalle = [
                    e.componente === 'laboratorio' && !/lab/i.test(e.nombre) ? 'Laboratorio' : null,
                    conValor ? (e.fecha ? fechaLarga(e.fecha) : null) : e.falto ? 'Faltaste' : 'Sin cargar',
                  ].filter(Boolean).join(' - ');
                  return (
                    <Fila
                      key={e.id}
                      icono={ICONO_TIPO[tipoEvaluacion(e)]}
                      titulo={e.nombre}
                      detalle={detalle || undefined}
                      derecha={valorALaDerecha(valor)}
                      etiqueta={`${e.nombre}. ${detalle ? `${detalle}. ` : ''}${conValor ? `${valor}. Cambiar` : 'Cargar el puntaje'}`}
                      onPress={() => setEditando(e)}
                    />
                  );
                })}</Filas>
                {/* Solo cuando toca: ya vienen con el tipo elegido. */}
                {recuRegu === 'regu' && <Fila icono="swap-horizontal-outline" titulo="Regu (regularización)" detalle="Faltar no es un cero. Va en el 1.º o 2.º llamado" derecha={valorALaDerecha('Cargar')} etiqueta="Agregar mi Regu. Faltar a un parcial no es un cero: la Regu va en el primer o segundo llamado" onPress={() => agregar('regularizacion')} />}
                {recuRegu === 'recu' && <Fila icono="refresh-outline" titulo="Recu (recuperatorio)" detalle="Para llegar a la firma, en el 1.er llamado" derecha={valorALaDerecha('Cargar')} etiqueta="Agregar mi Recu. Con tus parciales no llegás a la firma, pero lo podés rendir en el primer llamado" onPress={() => agregar('recuperatorio')} />}
                {materia.tiene_laboratorio && !listas.some((e) => e.componente === 'laboratorio') && (
                  <Fila icono="flask-outline" titulo="Laboratorio" detalle="Sin cargar" derecha={valorALaDerecha('Cargar')} etiqueta="Laboratorio. Sin cargar. Cargar el puntaje" onPress={() => agregar('laboratorio')} />
                )}
                {/* Asistencia: una fila que se abre. Queda montada para no perder lo que se está contando. Sin cargar nada se da por cumplido el mínimo. */}
                {malla && (() => {
            const regla = reglaDe(malla.reglas, materia.id) ?? REGLA_POR_DEFECTO;
            const conLab = usaLaboratorio(listas, materia.tiene_laboratorio) && regla.minimoAsistenciaLab != null;
            if (soloLab && !conLab) return null;
            const alGuardar = (a: AsistenciaDb) => {
              setEvaluaciones((e) => (e?.id === materia.id ? { ...e, ...(a.componente === 'teoria' ? { asistencia: a } : { asistenciaLab: a }) } : e));
              // El estado de la materia (firma con o sin respaldo) depende de la asistencia: se vuelve a leer
              // cuando termina de tocar, no con cada guardado.
              versionAsistencia.current += 1;
              setRelecturaPendiente(true);
              pedirRelecturaAsistencia();
            };
            const abierta = verAsistencia || esperaDeError;
            const teoria = soloLab ? null : asistenciaEnUnaLinea(evaluaciones.asistencia);
            const lab = conLab ? asistenciaEnUnaLinea(evaluaciones.asistenciaLab) : null;
            const linea = !teoria && !lab ? 'Si no la cargás, damos por cumplido el mínimo'
              : !soloLab && conLab ? `Teoría: ${teoria ?? 'sin cargar'} - Laboratorio: ${lab ?? 'sin cargar'}`
              : (teoria ?? lab)!.replace(/^./, (x) => x.toUpperCase());
            return (
              <>
                <Fila icono="checkbox-outline" titulo="Asistencia" detalle={linea} abierta={abierta} etiqueta={`Asistencia. ${linea}`} onPress={() => setVerAsistencia(!abierta)} ultima />
                <Despliega abierto={abierta} montado estilo={{ paddingTop: espacio.s }}>
                {!soloLab && (
                  <AsistenciaConteo key={`teoria-${materia.id}`} titulo="Asistencia a teoría" materiaId={materia.id} componente="teoria" minimo={regla.minimoAsistencia} valor={evaluaciones.asistencia ?? null} antesDeCambiar={antesDeCambiar} onGuardado={alGuardar} onPendiente={marcarPendiente('teoria')} deshabilitado={guardandoFirmaDirecta || deshaciendo} />
                )}
                {conLab && (
                  <AsistenciaConteo key={`lab-${materia.id}`} titulo="Asistencia a laboratorio" materiaId={materia.id} componente="laboratorio" minimo={regla.minimoAsistenciaLab!} valor={evaluaciones.asistenciaLab ?? null} antesDeCambiar={antesDeCambiar} onGuardado={alGuardar} onPendiente={marcarPendiente('laboratorio')} deshabilitado={guardandoFirmaDirecta || deshaciendo} />
                )}
                </Despliega>
              </>
            );
                })()}
              </>
            )}
          </Tarjeta>
          {recuAIntercambiar && (
            <Tarjeta estilo={{ marginTop: espacio.m }}>
              <Text style={s.filaDetalle}>Faltaste a un parcial y ya cargaste un Recu. Se usa uno solo de los dos por cursada: si lo que rendiste fue la Regu, cambiá el tipo de esa evaluación.</Text>
              <Boton texto="Cambiar mi Recu a Regu" variante="suave" compacto icono="swap-horizontal-outline" onPress={() => { setTipoNuevo(undefined); setEditando(recuAIntercambiar); }} estilo={{ marginTop: espacio.s, alignSelf: 'flex-start' }} />
            </Tarjeta>
          )}
          {/* No llegó a la firma (o le quedaba la Regu o el Recu y no lo va a rendir): volver a cursar.
              Con datos viejos o asistencia sin guardar no se ofrece: borra notas (se puede deshacer). */}
          {(() => {
            const sit = firmaEstimada?.id === materia.id && !firmaEstimada.error ? firmaEstimada.situacion : null;
            if (!sit || sit.tipo === 'sigue' || evaluaciones?.id !== materia.id || !evaluaciones.lista || evaluaciones.desactualizada || desactualizado || sinConexion || asistenciaPendiente) return null;
            return (
              <Tarjeta estilo={{ marginTop: espacio.m }}>
                <Text style={s.filaDetalle}>{sit.tipo === 'perdida' ? sit.motivo : sit.texto}</Text>
                <Boton texto="Volver a cursar" variante={sit.tipo === 'perdida' ? 'secundario' : 'suave'} compacto icono="refresh-outline" onPress={() => setHojaRecursar(true)} estilo={{ marginTop: espacio.s, alignSelf: 'flex-start' }} />
                <Hoja visible={hojaRecursar} titulo="Volver a cursar" onCerrar={() => setHojaRecursar(false)}>
                  <VolverACursar
                    materiaId={materia.id}
                    conLaboratorio={usaLaboratorio(evaluaciones.lista, materia.tiene_laboratorio)}
                    laboratorioDeNuevo={sit.laboratorioDeNuevo}
                    sinOpuesto={sit.sinOpuesto}
                    anioPlan={malla?.plan?.anio}
                    enOpuesto={!!actual?.semestreOpuesto}
                    onHecho={() => {
                      setHojaRecursar(false);
                      setEstadoDeshacer(null);
                      // La firma guardada que ya no respaldaban las notas se fue con la recursada.
                      setCopia({ id: materia.id, valor: null });
                      void borrarCopiaFirma(miCuenta, materia.id).catch(() => {});
                      setVersionFinales((v) => v + 1);
                      setIntentoEvaluaciones((n) => n + 1);
                      recargar();
                    }}
                  />
                  <View style={{ height: espacio.l }} />
                </Hoja>
              </Tarjeta>
            );
          })()}
          {/* Un solo botón grande: si ya se puede guardar la firma, el principal es ese. */}
          {listas != null && <Boton texto="Agregar evaluación" icono="add" variante={botonFirma ? 'secundario' : 'primario'} onPress={() => agregar()} />}
          <FormEvaluacion
            visible={editando != null && !enFinal}
            evaluacion={editando === 'nueva' ? null : editando}
            evaluaciones={evaluaciones?.lista ?? []}
            conNota={conNota}
            materiaId={materia.id}
            nivel={materia.semestre}
            onCerrar={() => { setEditando(null); setConNota(false); }}
            tipoNuevo={tipoNuevo}
            permiteFalte
            antesDeGuardar={antesDeCambiar}
            onGuardado={(op) => {
              vibrar('exito');
              setIntentoEvaluaciones((n) => n + 1);
              // El estado y el aviso de "firma sin respaldo" salen de la malla:
              // se recarga para que no siga pidiendo una nota que ya se cargó.
              recargar();
              // Faltó a un parcial: se cierra y debajo aparece la fila de la Regu (sin abrir otro formulario).
              setEditando(null);
              setConNota(false);
            }}
            sinRecuperatorio={actual?.semestreOpuesto}
            cursaOpuesto={actual?.semestreOpuesto}
            otrasRecuRegu={(evaluaciones?.lista ?? []).filter((e) => (esRecuperatorio(e) || esRegularizacion(e)) && e.rendida && (editando === 'nueva' || e.id !== editando?.id)).length}
          />
          {/* Un solo botón de firma: "Guardar firma", en la tarjeta de arriba. Esto es solo para quien ya firmó y no cargó notas. */}
          {guardado !== 'firmada' && guardado !== 'aprobada' && !evaluaciones?.lista?.some((e) => e.rendida) && firmaEstimada?.id === materia.id && !(firmaGuardada == null && firmaEstimada?.id === materia.id && firmaEstimada.valor != null && !firmaEstimada.error && firmaEstimada.puede) && (
            confirmarFirmaManual ? (
              <Tarjeta estilo={{ marginTop: espacio.s }}>
                <Text style={s.cuerpo}>¿Ya firmaste esta materia?</Text>
                <Text style={[s.filaDetalle, { marginTop: 4 }]}>Se marca como firmada sin porcentaje. Después podés cargar con cuánto firmaste en Final.</Text>
                <View style={{ flexDirection: 'row', gap: espacio.s, marginTop: espacio.s }}>
                  <Boton texto="Cancelar" variante="secundario" compacto estilo={{ flex: 1 }} onPress={() => setConfirmarFirmaManual(false)} />
                  <Boton texto="Sí, ya firmé" icono="checkmark" compacto estilo={{ flex: 1 }} cargando={guardando} onPress={() => { setConfirmarFirmaManual(false); guardar({ estado: 'firmada', nota: null }); }} />
                </View>
              </Tarjeta>
            ) : (
              <Boton texto="Ya tengo la firma (sin cargar parciales)" icono="checkmark" variante="fantasma" compacto onPress={() => setConfirmarFirmaManual(true)} estilo={{ alignSelf: 'center', marginTop: espacio.s }} />
            )
          )}
        </>
      )}
      {guardado !== 'pendiente' && (
        <>
          <Tarjeta estilo={{ paddingVertical: espacio.xs, marginTop: espacio.m }}>
            <Fila titulo="Prerrequisitos y qué te habilita" abierta={verRequisitos} onPress={() => setVerRequisitos(!verRequisitos)} ultima />
          </Tarjeta>
          <Despliega abierto={verRequisitos}>{verRequisitos && requisitos}</Despliega>
        </>
      )}
      </View>
      </Cambia>

      <PreguntaFinClases
        materiaId={materia.id}
        nombre={materia.nombre}
        clases={clasesEnAgenda}
        onCerrar={() => setClasesEnAgenda(0)}
        onQuitada={() => setMsg({ tipo: 'exito', texto: `Firma registrada. Quitamos ${materia.nombre} de tu agenda.${trasQuitar}` })}
        onError={(texto) => setMsg({ tipo: 'error', texto })}
      />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: espacio.s }}>
        <Ionicons name="information-circle-outline" size={15} color={colores.textoSuave} />
        <Text style={[s.filaDetalle, { flex: 1, fontFamily: fuentes.regular }]}>Lo que marcás acá es solo tuyo y no reemplaza tu historial oficial.</Text>
      </View>
    </Pantalla>
    </>
  );
}
