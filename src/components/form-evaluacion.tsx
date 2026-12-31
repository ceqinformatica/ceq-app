/**
 * Hoja para agregar o editar una evaluación (rediseño de Josie, 2026-11-26):
 * tipo en una lista (Parcial, Laboratorio, Recu, Regu), y para el Recu y la
 * Regu el semestre del llamado (normal u opuesto) y el llamado que usó. Se usa
 * en la pestaña Parciales de la materia y en la pantalla de Parciales.
 */
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Text, View, type TextInput } from 'react-native';
import { confirmarAccion } from '../lib/confirmar';
import { cargarFinales, guardarParcial, borrarParcial, nuevoId, tipoEvaluacion, type NuevaEvaluacion, type TipoEvaluacion } from '../datos/academico';
import { cargarExamenesPasadosDe } from '../datos/agenda';
import { DIAS_EXAMEN_DE_LA_CURSADA, pendienteDelExamen } from '../lib/como-te-fue';
import { hoyPy } from '../lib/calendario';
import { textoError } from '../lib/errores';
import { esSemestreOpuesto, nombreSemestre, periodoAnterior, periodoDe, periodoSiguiente } from '../lib/finales';
import { esPredefinida, pareceNota1a5 } from '../lib/firma-carga';
import { esRecuperatorio, esRegularizacion } from '../lib/reglamento-fcq';
import type { EvaluacionDb } from '../lib/tipos-db';
import { espacio } from '../tema';
import { pct } from './academico';
import { Confirmacion } from './Confirmacion';
import { Boton, Campo, Enlace, Hoja, Mensaje, Opcion, s, Segmentado } from './ui';
import { useCuenta } from './useCuenta';
import { Despliega } from './cambio';

export const ICONO_TIPO: Record<TipoEvaluacion, 'document-text-outline' | 'create-outline' | 'flask-outline' | 'refresh-outline' | 'swap-horizontal-outline'> = {
  parcial: 'document-text-outline',
  tp: 'create-outline',
  laboratorio: 'flask-outline',
  recuperatorio: 'refresh-outline',
  regularizacion: 'swap-horizontal-outline',
};

// Solo parciales y laboratorio: los trabajos prácticos se sacaron porque cada
// docente los cuenta distinto.
const TIPOS: { valor: TipoEvaluacion; texto: string; nombre: string }[] = [
  { valor: 'parcial', texto: 'Parcial', nombre: '' },
  { valor: 'laboratorio', texto: 'Laboratorio', nombre: 'Laboratorio' },
  { valor: 'recuperatorio', texto: 'Recuperación (Recu)', nombre: 'Recuperatorio' },
  { valor: 'regularizacion', texto: 'Regularización (Regu)', nombre: 'Regularización' },
];

const ESPERA_TECLADO_MS = 400;

export function FormEvaluacion({ visible, evaluacion, evaluaciones, conNota, materiaId, onCerrar, onGuardado, sinRecuperatorio, otrasRecuRegu, cursaOpuesto, tipoNuevo, permiteFalte, nivel, antesDeGuardar }: {
  /** Nivel de la materia: con él, normal u opuesto sale del semestre elegido. */
  nivel?: number | null;
  /** Todas las de la materia, para saber a cuál corresponde un examen de la agenda que ya pasó. */
  evaluaciones: readonly EvaluacionDb[];
  /** Se abre para cargar la nota ("¿Cómo te fue?"): arranca en "Sí, tengo la nota". */
  conNota?: boolean;
  visible: boolean; evaluacion: EvaluacionDb | null; materiaId: string; onCerrar: () => void;
  /** `falto`: marcó que faltó a un parcial (el que sigue es cargar la Regu). */
  onGuardado: (opciones?: { falto?: boolean }) => void;
  /** Antes de guardar o borrar (con la firma guardada, deja una copia para poder deshacer). */
  antesDeGuardar?: () => Promise<void>;
  /** Tipo con el que arranca una evaluación nueva (por ejemplo, la Regu o el Recu directos). */
  tipoNuevo?: TipoEvaluacion;
  /** Ofrece "Falté" (solo donde quien abre la hoja sigue con la Regu). */
  permiteFalte?: boolean;
  /** Otras evaluaciones de Recu o Regu ya rendidas: se usa uno solo por cursada. */
  otrasRecuRegu: number;
  /** Semestre opuesto: no hay examen de recuperación (Art. 23). */
  sinRecuperatorio?: boolean;
  /** Cursa la materia en el semestre opuesto: la Regu arranca en "Opuesto". */
  cursaOpuesto?: boolean;
}) {
  const miCuenta = useCuenta();
  const [nombre, setNombre] = useState('');
  const [tipo, setTipo] = useState<TipoEvaluacion>('parcial');
  const [modo, setModo] = useState<'porcentaje' | 'puntaje'>('porcentaje');
  const [porcentaje, setPorcentaje] = useState('');
  const [obtenido, setObtenido] = useState('');
  const [total, setTotal] = useState('');
  const [rendida, setRendida] = useState<'si' | 'no' | 'falte'>('si');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Escribió un número del 1 al 5 como porcentaje: antes de guardar se pregunta si no era la nota.
  const [preguntandoNota, setPreguntandoNota] = useState(false);
  // Recu y Regu usan un llamado de finales: en qué semestre, si es normal u opuesto, y cuál.
  const [periodo, setPeriodo] = useState(periodoDe());
  const [opuesto, setOpuesto] = useState(false);
  const [llamado, setLlamado] = useState<1 | 2>(1);
  const [eligiendoSemestre, setEligiendoSemestre] = useState(false);
  // Hasta saber si ya había un Recu o una Regu en Finales, no se guarda (se movería sin querer).
  const [finalesLeidos, setFinalesLeidos] = useState(false);
  const usaLlamado = tipo === 'recuperatorio' || tipo === 'regularizacion';
  // El Recu solo se rinde en el 1.er llamado y en semestre normal.
  const llamadoUsado: 1 | 2 = tipo === 'recuperatorio' ? 1 : llamado;
  // Si se conoce el nivel, normal u opuesto lo define el semestre elegido (no se pregunta dos veces).
  const opuestoDelPeriodo = esSemestreOpuesto(nivel, periodo);
  const opuestoUsado = tipo === 'recuperatorio' ? false : opuestoDelPeriodo ?? opuesto;
  const masViejo = periodoAnterior(periodoAnterior(periodoDe()));
  // ID estable mientras el formulario está abierto: si se corta la red y se
  // reintenta, se actualiza la misma evaluación en vez de crear otra.
  const idEstable = useRef('');
  // Exámenes de esta materia que ya pasaron en la agenda. Es un extra: si no cargan, el formulario abre como siempre.
  const examenesPasados = useRef<string[]>([]);
  useEffect(() => {
    let vivo = true;
    examenesPasados.current = [];
    cargarExamenesPasadosDe(materiaId, DIAS_EXAMEN_DE_LA_CURSADA).then((t) => { if (vivo) examenesPasados.current = t; }).catch(() => {});
    return () => { vivo = false; };
  }, [materiaId]);
  const campoNota = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (!visible) return;
    const e = evaluacion;
    // Sin nota y con la fecha ya pasada: arranca listo para escribirla.
    const listaParaNota = !!e && !e.rendida && !e.falto
      && (conNota || (e.fecha ? e.fecha.slice(0, 10) < hoyPy() : examenesPasados.current.some((t) => pendienteDelExamen(t, evaluaciones)?.id === e.id)));
    idEstable.current = e && !esPredefinida(e) ? e.id : nuevoId();
    setNombre(e?.nombre ?? TIPOS.find((x) => x.valor === tipoNuevo)?.nombre ?? '');
    setTipo(e ? (tipoEvaluacion(e) === 'tp' ? 'parcial' : tipoEvaluacion(e)) : tipoNuevo ?? 'parcial');
    setModo(e && e.porcentaje == null && e.puntaje_total != null ? 'puntaje' : 'porcentaje');
    setPorcentaje(e?.porcentaje != null ? String(Number(e.porcentaje)) : '');
    setObtenido(e?.puntaje_obtenido != null ? String(Number(e.puntaje_obtenido)) : '');
    setTotal(e?.puntaje_total != null ? String(Number(e.puntaje_total)) : '');
    setRendida(e && !e.rendida ? (e.falto && permiteFalte ? 'falte' : listaParaNota ? 'si' : 'no') : 'si');
    setError(null);
    setPreguntandoNota(false);
    setPeriodo(periodoDe());
    setOpuesto(!!cursaOpuesto);
    setLlamado(1);
    setEligiendoSemestre(false);
    setFinalesLeidos(false);
    // Si ya había un Recu o una Regu en Finales, arranca con ese semestre y llamado.
    let vivo = true;
    cargarFinales(materiaId)
      .then((fs) => {
        const usado = fs.find((f) => !f.cursada_anterior && (f.tipo === 'recuperatorio' || f.tipo === 'regularizacion'));
        if (!vivo) return;
        setFinalesLeidos(true);
        if (!usado) return;
        if (usado.periodo) setPeriodo(usado.periodo);
        if (usado.llamado === 1 || usado.llamado === 2) setLlamado(usado.llamado);
        setOpuesto(!!usado.semestre_opuesto);
      })
      .catch(() => vivo && setFinalesLeidos(true));
    // El teclado se abre cuando la hoja terminó de subir: antes, en Android, a veces no aparece.
    const espera = listaParaNota ? setTimeout(() => campoNota.current?.focus(), ESPERA_TECLADO_MS) : undefined;
    return () => {
      vivo = false;
      if (espera) clearTimeout(espera);
    };
  }, [visible, evaluacion, materiaId, cursaOpuesto, tipoNuevo]);

  const num = (t: string) => (t.trim() === '' ? null : Number(t.replace(',', '.')));
  const valido =
    nombre.trim().length > 0 &&
    (rendida !== 'si' ||
      (modo === 'porcentaje' ? Number.isFinite(num(porcentaje)) && num(porcentaje)! >= 0 && num(porcentaje)! <= 100 : Number.isFinite(num(obtenido)) && Number.isFinite(num(total)) && num(total)! > 0 && num(obtenido)! >= 0 && num(obtenido)! <= num(total)!));

  const vistaPrevia = modo === 'puntaje' && num(obtenido) != null && num(total) ? (num(obtenido)! / num(total)!) * 100 : null;

  const dudosa = rendida === 'si' && modo === 'porcentaje' && pareceNota1a5(num(porcentaje));

  const eraRecuORegu = evaluacion != null && (esRecuperatorio(evaluacion) || esRegularizacion(evaluacion));
  const registraLlamado = usaLlamado && rendida === 'si';

  const guardar = async () => {
    // Recu o Regu: uno solo por cursada (antes de guardar nada).
    if (registraLlamado && otrasRecuRegu > 0) {
      setError('Ya cargaste un Recu o una Regu rendido en esta cursada: se usa uno solo. Editá ese en vez de agregar otro.');
      return;
    }
    setGuardando(true);
    setError(null);
    const datos: NuevaEvaluacion = {
      // El recuperatorio se reconoce por el nombre.
      nombre:
        tipo === 'recuperatorio' && !esRecuperatorio({ nombre, componente: 'teoria' }) ? 'Recuperatorio'
          : tipo === 'regularizacion' && !esRegularizacion({ nombre, componente: 'teoria' }) ? 'Regularización'
            : nombre.trim(),
      componente: tipo === 'laboratorio' ? 'laboratorio' : 'teoria',
      // Los pesos se reparten solos (todas iguales); se guarda 1 para cada una.
      ponderacion: 1,
      porcentaje: rendida === 'si' && modo === 'porcentaje' ? num(porcentaje) : null,
      puntaje_obtenido: rendida === 'si' && modo === 'puntaje' ? num(obtenido) : null,
      puntaje_total: modo === 'puntaje' ? num(total) : null,
      rendida: rendida === 'si',
      // Desde pantallas sin la opción "Falté" se conserva lo que ya tenía.
      falto: tipo === 'parcial' && (rendida === 'falte' || (!permiteFalte && rendida === 'no' && !!evaluacion?.falto)),
      fecha: evaluacion?.fecha ?? null,
    };
    try {
      await antesDeGuardar?.();
      // La nota y el llamado en Finales van juntos (una transacción): si algo
      // falla no queda ninguno de los dos a medias.
      await guardarParcial(
        miCuenta, materiaId,
        idEstable.current,
        datos,
        registraLlamado ? { tipo: tipo as 'recuperatorio' | 'regularizacion', periodo, llamado: llamadoUsado, semestre_opuesto: opuestoUsado } : null,
        // Si dejó de ser un Recu o Regu rendido, el llamado se libera.
        !registraLlamado && eraRecuORegu && otrasRecuRegu === 0,
      );
      onGuardado(permiteFalte && tipo === 'parcial' && rendida === 'falte' ? { falto: true } : undefined);
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar. Probá de nuevo: no se duplica nada.'));
    } finally {
      setGuardando(false);
    }
  };

  const preguntarOGuardar = () => {
    if (!dudosa) return void guardar();
    // Con el teclado abierto, en pantallas chicas taparía los botones de la pregunta.
    Keyboard.dismiss();
    setPreguntandoNota(true);
  };

  const borrar = async () => {
    if (!evaluacion) return;
    setGuardando(true);
    try {
      await antesDeGuardar?.();
      // Sin Recu ni Regu cargado, el llamado deja de estar en Finales (en la misma transacción).
      await borrarParcial(miCuenta, materiaId, evaluacion.id, eraRecuORegu && otrasRecuRegu === 0);
      onGuardado();
    } catch (e) {
      setError(textoError(e, 'No se pudo borrar.'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Hoja
      visible={visible}
      titulo={evaluacion && !esPredefinida(evaluacion) ? 'Editar evaluación' : evaluacion ? evaluacion.nombre : 'Nueva evaluación'}
      onCerrar={onCerrar}
      pie={
        <>
          {/* El error va junto al botón: en el cuerpo quedaba debajo de los campos y había que bajar para verlo. */}
          <Mensaje texto={error} />
          <Boton texto="Guardar" icono="checkmark" onPress={preguntarOGuardar} cargando={guardando} deshabilitado={!valido || (usaLlamado && !finalesLeidos)} />
        </>
      }
    >
      <Text style={[s.etiqueta, { marginBottom: espacio.s }]}>Tipo</Text>
      <View style={{ marginBottom: espacio.s }}>
        {TIPOS.filter((t) => !sinRecuperatorio || t.valor !== 'recuperatorio' || tipo === 'recuperatorio').map((t) => (
          <Opcion
            key={t.valor}
            texto={t.texto}
            icono={ICONO_TIPO[t.valor]}
            elegida={tipo === t.valor}
            onPress={() => {
              // Sugiere el nombre si el actual es uno de los sugeridos o está vacío.
              if (!nombre.trim() || TIPOS.some((x) => x.nombre && x.nombre === nombre.trim())) setNombre(t.nombre);
              setTipo(t.valor);
            }}
          />
        ))}
      </View>
      {usaLlamado && (
        <View style={{ marginBottom: espacio.s }}>
          <Text style={[s.etiqueta, { marginBottom: espacio.s }]}>Semestre del llamado</Text>
          {/* El Recu no se rinde en semestre opuesto (Josie, 2026-11-26): solo la Regu elige. */}
          {tipo === 'regularizacion' && opuestoDelPeriodo == null && (
            <Segmentado
              opciones={[{ valor: 'normal', texto: 'Normal' }, { valor: 'opuesto', texto: 'Opuesto' }]}
              valor={opuestoUsado ? 'opuesto' : 'normal'}
              onCambio={(v) => setOpuesto(v === 'opuesto')}
              estilo={{ marginBottom: espacio.xs }}
            />
          )}
          {tipo === 'regularizacion' && opuestoDelPeriodo == null && (
            <Text style={[s.filaDetalle, { marginBottom: espacio.xs }]}>Normal: el semestre en que se dicta la materia. Opuesto: el otro semestre del año.</Text>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s, marginBottom: espacio.m, flexWrap: 'wrap' }}>
            <Text style={s.filaDetalle}>{nombreSemestre(periodo)}{tipo === 'regularizacion' && opuestoDelPeriodo != null ? `, ${opuestoDelPeriodo ? 'semestre opuesto' : 'semestre normal'} para esta materia` : ''}</Text>
            <Enlace texto={eligiendoSemestre ? 'Listo' : 'Cambiar'} onPress={() => setEligiendoSemestre(!eligiendoSemestre)} />
          </View>
          <Despliega abierto={eligiendoSemestre}>{eligiendoSemestre && (
            <View style={{ flexDirection: 'row', gap: espacio.s, marginTop: -espacio.s, marginBottom: espacio.m }}>
              <Boton texto="Anterior" variante="secundario" compacto icono="chevron-back" deshabilitado={periodo <= masViejo} onPress={() => setPeriodo(periodoAnterior(periodo))} estilo={{ flex: 1 }} />
              <Boton texto="Siguiente" variante="secundario" compacto deshabilitado={periodo >= periodoDe()} onPress={() => setPeriodo(periodoSiguiente(periodo))} estilo={{ flex: 1 }} />
            </View>
          )}</Despliega>
          <Text style={[s.etiqueta, { marginBottom: espacio.s }]}>Llamado utilizado</Text>
          <Text style={[s.filaDetalle, { marginBottom: espacio.xs }]}>Un llamado es cada fecha de examen final del periodo.</Text>
          <Segmentado
            opciones={[{ valor: '1', texto: 'Primer llamado' }, { valor: '2', texto: 'Segundo llamado' }]}
            valor={String(llamadoUsado) as '1' | '2'}
            onCambio={(v) => setLlamado(v === '2' ? 2 : 1)}
            deshabilitadas={tipo === 'recuperatorio' ? ['2'] : undefined}
            estilo={{ marginBottom: espacio.xs }}
          />
          <Text style={s.filaDetalle}>
            {tipo === 'recuperatorio'
              ? 'El Recu se rinde solo en el primer llamado y no en semestre opuesto. Al guardar, aparecerá en el historial de "Final" como parcial. Conservás tus oportunidades de final.'
              : 'Al guardar, aparecerá en el historial de "Final" como parcial. Conservás tus oportunidades de final.'}
          </Text>
        </View>
      )}
      <Campo etiqueta="Nombre" value={nombre} onChangeText={setNombre} placeholder={tipo === 'laboratorio' ? 'Laboratorio' : tipo === 'recuperatorio' ? 'Recuperatorio' : 'Ej. Primer parcial'} />
      <Text style={[s.etiqueta, { marginBottom: espacio.s }]}>¿Ya la rendiste?</Text>
      <Segmentado
        opciones={permiteFalte && tipo === 'parcial'
          ? [{ valor: 'si', texto: 'Sí, ya sé cuánto' }, { valor: 'no', texto: 'Todavía no' }, { valor: 'falte', texto: 'Falté' }]
          : [{ valor: 'si', texto: 'Sí, ya sé cuánto' }, { valor: 'no', texto: 'Todavía no' }]}
        valor={permiteFalte && tipo === 'parcial' ? rendida : rendida === 'falte' ? 'no' : rendida}
        onCambio={setRendida}
      />
      {permiteFalte && rendida === 'falte' && tipo === 'parcial' && (
        <Text style={[s.filaDetalle, { marginTop: espacio.xs }]}>Al guardar, vas a poder cargar tu Regu (regularización) debajo de tus parciales.</Text>
      )}
      <Despliega abierto={rendida === 'si'}>{rendida === 'si' && (
        <>
          {modo === 'porcentaje' ? (
            <Campo ref={campoNota} etiqueta="Sacaste (%)" value={porcentaje} onChangeText={setPorcentaje} keyboardType="decimal-pad" placeholder="Ej. 72" estilo={{ marginBottom: espacio.xs }} />
          ) : (
            <View style={{ flexDirection: 'row', gap: espacio.m }}>
              <Campo ref={campoNota} etiqueta="Puntos que sacaste" value={obtenido} onChangeText={setObtenido} keyboardType="decimal-pad" placeholder="Ej. 36" estilo={{ flex: 1, marginBottom: espacio.xs }} />
              <Campo etiqueta="De un total de" value={total} onChangeText={setTotal} keyboardType="decimal-pad" placeholder="Ej. 50" estilo={{ flex: 1, marginBottom: espacio.xs }} />
            </View>
          )}
          {/* Quien no sabe el porcentaje carga los puntos y la app lo calcula. */}
          <View style={{ marginBottom: espacio.m }}>
            <Enlace
              texto={modo === 'porcentaje' ? 'Sé los puntos, no el porcentaje' : 'Sé el porcentaje'}
              onPress={() => setModo(modo === 'porcentaje' ? 'puntaje' : 'porcentaje')}
            />
          </View>
          {vistaPrevia != null && Number.isFinite(vistaPrevia) && <Mensaje tipo="info" texto={`Equivale a ${pct(Math.round(vistaPrevia * 10) / 10)}`} />}
        </>
      )}</Despliega>
      {evaluacion && !esPredefinida(evaluacion) && <Boton texto="Eliminar" variante="peligro" icono="trash-outline" onPress={() => confirmarAccion('¿Eliminar esta evaluación?', 'Se borra lo que cargaste. No se puede deshacer.', 'Eliminar', borrar)} deshabilitado={guardando} estilo={{ marginTop: espacio.s }} />}
      <Confirmacion
        visible={preguntandoNota}
        titulo={`¿Sacaste ${pct(num(porcentaje))}?`}
        detalle={`Acá va el porcentaje, de 0 a 100, no un número del 1 al 5. Si ${porcentaje.trim()} no es tu porcentaje, cancelá y cargá tu porcentaje o tus puntos.`}
        textoBoton={`Sí, saqué ${pct(num(porcentaje))}`}
        icono="help"
        onConfirmar={() => { setPreguntandoNota(false); void guardar(); }}
        onCancelar={() => setPreguntandoNota(false)}
      />
      <View style={{ height: espacio.l }} />
    </Hoja>
  );
}
