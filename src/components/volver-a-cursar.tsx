/**
 * Volver a cursar una materia: en el semestre normal o en el semestre
 * opuesto (Res. 0108-00-2024, Art. 7 c, 23, 45 y 62).
 *
 * - Semestre normal: se cursa la teoría de nuevo (parciales y asistencia);
 *   el laboratorio se conserva (Art. 45) y los finales quedan en el historial.
 *   Con 3 aplazos (Art. 62) o el laboratorio desaprobado se cursa todo de nuevo.
 * - Semestre opuesto: sin recuperatorio (Art. 23). Con la firma ya registrada se
 *   conserva y no se rinden parciales; sin firma se anulan los parciales y se rinden de nuevo.
 *   El laboratorio y la asistencia siguen valiendo y los llamados que queden
 *   se comparten (son 3 por materia). Con 3 aplazos o la firma vencida no hay
 *   opuesto (Art. 62). El Recu y la Regu son parciales: no gastan un final.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { cargarFinales, cursarSemestreOpuesto, recursarMateria } from '../datos/academico';
import { aplazosDeLaCursada, semestreOpuesto, TEXTO_SIN_OPUESTO } from '../lib/finales';
import { textoError } from '../lib/errores';
import type { ExamenFinalDb } from '../lib/tipos-db';
import { colores, espacio, fondos, fuentes, radio } from '../tema';
import { Boton, Mensaje, s } from './ui';
import { vibrar } from './movimiento';
import { useCuenta } from './useCuenta';
import { abrirPantalla } from './Transformacion';

/**
 * El Art. 23 dejaba fuera del semestre opuesto a las materias del plan 2018,
 * pero según Josie una resolución posterior lo abre automáticamente para
 * cualquiera que se inscriba: no se oculta para ningún plan.
 */
export const sinOpuestoEnPlan = (_anioPlan: number | null | undefined) => false;

type Modo = 'normal' | 'opuesto';

export function VolverACursar({ materiaId, aprobada, anioPlan, motivo, conFirma, enOpuesto, conLaboratorio = true, laboratorioDeNuevo = false, sinOpuesto, onHecho }: {
  materiaId: string;
  /** La materia tiene laboratorio: si no, los textos no hablan de conservarlo. */
  conLaboratorio?: boolean;
  /** El laboratorio está desaprobado o le faltan prácticas: no hay promedio que conservar y se cursa de nuevo. */
  laboratorioDeNuevo?: boolean;
  /** Por qué no puede tomar el semestre opuesto según lo que cargó (Art. 7 c). */
  sinOpuesto?: string | null;
  /** La materia ya tiene la firma registrada: en el semestre opuesto se conserva. */
  conFirma?: boolean;
  /** Ya tomó el semestre opuesto: solo queda volver a cursar en el semestre normal. */
  enOpuesto?: boolean;
  aprobada?: boolean;
  anioPlan?: number | null;
  /** Por qué se ofrece volver a cursar (aparece arriba). */
  motivo?: string | null;
  onHecho: () => void;
}) {
  const miCuenta = useCuenta();
  const [finales, setFinales] = useState<ExamenFinalDb[] | null>(null);
  const [modo, setModo] = useState<Modo | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    cargarFinales(materiaId).then(setFinales).catch((e) => setError(textoError(e, 'No se pudieron cargar los finales.')));
  }, [materiaId]);

  const calculado = semestreOpuesto({ finales: finales ?? [], aprobada, sinOpuestoEnPlan: sinOpuestoEnPlan(anioPlan) });
  // Hasta saber cuántos finales rindió (o si no se pudieron cargar), el opuesto no se puede elegir.
  const opuesto = finales == null || enOpuesto || sinOpuesto ? { ...calculado, puede: false } : calculado;
  // Con 3 aplazos el Art. 62 pide teoría y práctica de nuevo; sin aprobar el laboratorio no hay nada que conservar.
  const conAplazos = aplazosDeLaCursada(finales ?? []).debeRecursar;
  const todoDeNuevo = conLaboratorio && (laboratorioDeNuevo || conAplazos);
  const conserva = conLaboratorio && !todoDeNuevo;

  const elegir = (m: Modo) => {
    vibrar();
    setModo(m);
    setConfirmar(false);
  };

  const hacer = async () => {
    if (!modo) return;
    if (!confirmar) {
      setConfirmar(true);
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      if (modo === 'opuesto') await cursarSemestreOpuesto(miCuenta, materiaId);
      else await recursarMateria(miCuenta, materiaId, todoDeNuevo);
      vibrar('exito');
      onHecho();
    } catch (e) {
      setError(textoError(e, 'No se pudo marcar para volver a cursar.'));
      setGuardando(false);
    }
  };

  return (
    <View>
      {motivo ? <Mensaje tipo="error" texto={motivo} /> : null}
      <Text style={[s.filaTitulo, { marginBottom: espacio.s }]}>¿Cómo la volvés a cursar?</Text>
      <Opcion
        titulo="Semestre normal"
        texto={todoDeNuevo
          ? `Cursás todo de nuevo, teoría y laboratorio${conAplazos ? ' (Art. 62)' : ', porque el laboratorio no está completo o aprobado'}. Tus finales quedan en el historial.`
          : `Cursás la teoría de nuevo: parciales y asistencia.${conserva ? ' Tu laboratorio se conserva (Art. 45) y tus' : ' Tus'} finales quedan en el historial.`}
        elegida={modo === 'normal'}
        onPress={() => elegir('normal')}
      />
      <Opcion
        titulo="Semestre opuesto"
        texto={opuesto.puede
          ? `${conFirma ? 'Conservás tu firma y no rendís parciales: vas directo a los finales, sin recuperatorio.' : 'Como no tenés la firma, rendís los parciales de nuevo y después los finales, sin recuperatorio.'} ${conLaboratorio ? 'Tu laboratorio y tu asistencia siguen valiendo' : 'Tu asistencia sigue valiendo'}. ${opuesto.llamadosRestantes === 1 ? 'Te queda 1 final' : `Te quedan ${opuesto.llamadosRestantes} finales`} de los 3.`
          : enOpuesto ? 'Ya estás cursando en el semestre opuesto. Si no aprobás, volvé a cursar en el semestre normal.' : finales == null ? 'Revisando tus finales…' : opuesto.motivo ? TEXTO_SIN_OPUESTO[opuesto.motivo] : sinOpuesto ?? ''}
        elegida={modo === 'opuesto'}
        deshabilitada={!opuesto.puede}
        onPress={() => elegir('opuesto')}
      />
      {modo === 'opuesto' && (
        <>
          <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>Necesitás tener las prácticas aprobadas y la asistencia cumplida (Art. 7 c). Se abre si alguien se inscribe: la inscripción se hace con un formulario en Mesa de Entrada.</Text>
          <Boton texto="Ver el trámite de semestre opuesto" icono="document-text-outline" variante="suave" compacto onPress={() => abrirPantalla('/tramite/clave:semestre-opuesto')} estilo={{ alignSelf: 'flex-start', marginBottom: espacio.s }} />
        </>
      )}
      {confirmar && (
        <Text style={[s.filaDetalle, { marginBottom: espacio.s }]}>
          {modo === 'opuesto'
            ? conFirma
              ? 'No se borra nada: conservás tu firma y tus parciales, y quedás en el semestre opuesto para rendir los finales.'
              : `Se anulan tus parciales de teoría y tu firma (no la conseguiste, ni con Regu o Recu); ${conLaboratorio ? 'el laboratorio, la asistencia' : 'la asistencia'} y los finales se conservan.`
            : `Se borran tus parciales, tu ${todoDeNuevo ? 'laboratorio, toda tu asistencia' : 'asistencia de teoría'} y tu firma; ${conserva ? 'el laboratorio se conserva y tus' : 'tus'} finales quedan en el historial.`}
          {' '}Si te equivocás, lo podés deshacer desde la materia mientras no cargues nada nuevo.
        </Text>
      )}
      <Boton
        texto={!modo ? 'Elegí una opción' : confirmar ? 'Sí, volver a cursar' : modo === 'opuesto' ? 'Cursar en el semestre opuesto' : 'Volver a cursar'}
        icono="refresh"
        variante={confirmar ? 'peligro' : 'primario'}
        onPress={hacer}
        cargando={guardando}
        deshabilitado={finales == null || !modo || (modo === 'opuesto' && !opuesto.puede)}
      />
      {confirmar && (
        <Boton texto="Cancelar" variante="suave" compacto estilo={{ alignSelf: 'center', marginTop: espacio.s }} onPress={() => setConfirmar(false)} />
      )}
      <Mensaje texto={error} />
    </View>
  );
}

function Opcion({ titulo, texto, elegida, deshabilitada, onPress }: { titulo: string; texto: string; elegida: boolean; deshabilitada?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: elegida, disabled: deshabilitada }}
      disabled={deshabilitada}
      onPress={onPress}
      style={{
        flexDirection: 'row', gap: espacio.m, alignItems: 'flex-start', padding: espacio.m, marginBottom: espacio.s,
        borderWidth: elegida ? 2 : 1, borderColor: elegida ? colores.marino : colores.linea, borderRadius: radio.m,
        backgroundColor: elegida ? fondos.grisFondo : 'transparent', opacity: deshabilitada ? 0.55 : 1,
      }}
    >
      <Ionicons name={elegida ? 'radio-button-on' : 'radio-button-off'} size={20} color={deshabilitada ? colores.gris : colores.marino} style={{ marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fuentes.semibold, fontSize: 15, color: colores.texto }}>{titulo}</Text>
        <Text style={[s.filaDetalle, { marginTop: 2 }]}>{texto}</Text>
      </View>
    </Pressable>
  );
}
