import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { guardarAsistencia } from '../datos/academico';
import { crearGuardadoDeCampo } from '../lib/cola-guardado';
import { textoError } from '../lib/errores';
import { ASISTENCIA_VACIA, asistenciaDePorcentaje, esAsistenciaContada, esAsistenciaCumplida, leerPorcentajeAsistencia, porcentajeEscrito } from '../lib/firma-carga';
import type { AsistenciaDb, ComponenteDb } from '../lib/tipos-db';
import { espacio } from '../tema';
import { pct } from './academico';
import { Campo, Mensaje } from './ui';

type Fila = { clases_dictadas: number; clases_asistidas: number; clases_totales: number | null };

const textoInicial = (v: AsistenciaDb | null) => {
  const escrito = porcentajeEscrito(v);
  if (escrito != null) return String(escrito).replace('.', ',');
  if (esAsistenciaContada(v)) return String(Math.round((v!.clases_asistidas / v!.clases_dictadas) * 1000) / 10).replace('.', ',');
  return '';
};

/**
 * Asistencia de una materia escrita como porcentaje, en la pantalla de la
 * materia (junto a los parciales). Vacía = se da por cumplido el mínimo.
 * Se guarda sola, un momento después de escribir.
 */
export type EstadoPendiente = 'guardando' | 'revisar' | null;

export function CampoAsistencia({ titulo, materiaId, componente, minimo, valor, antesDeCambiar, onGuardado, onFallo, onPendiente, deshabilitado }: {
  titulo: string;
  materiaId: string;
  componente: ComponenteDb;
  minimo: number;
  valor: AsistenciaDb | null;
  /** Antes del primer cambio (para poder deshacerlo si la firma ya está guardada). */
  antesDeCambiar?: () => Promise<void>;
  onGuardado: (a: AsistenciaDb) => void;
  /** No se pudo guardar: para volver a leer lo que quedó en la base. */
  onFallo?: () => void;
  /**
   * Si hay algo sin guardar (para no guardar la firma con datos viejos): 'guardando' mientras se
   * guarda o está por guardarse, 'revisar' si lo escrito no es válido o no se pudo guardar.
   */
  onPendiente?: (estado: EstadoPendiente) => void;
  /** Mientras se guarda la firma o se deshace: no se puede escribir. */
  deshabilitado?: boolean;
}) {
  // null = no está escribiendo: se muestra lo guardado (así un Deshacer o un cambio en otra pantalla se ve solo).
  const [editando, setEditando] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Lo escrito que todavía no se guardó (null = nada pendiente). Si siguió escribiendo
  // mientras se guardaba, no se pisa; al salir de la pantalla se guarda solo esto.
  const escrito = useRef<string | null>(null);
  const montado = useRef(true);
  // Lo último de las props, para que un guardado encolado no use un render viejo.
  const props = useRef({ valor, antesDeCambiar, onGuardado, onFallo, materiaId, componente });
  useEffect(() => {
    props.current = { valor, antesDeCambiar, onGuardado, onFallo, materiaId, componente };
  });
  const tocado = editando != null;
  const txt = editando ?? textoInicial(valor);
  const leido = leerPorcentajeAsistencia(txt);

  // Un solo guardado a la vez; si se escribe otra cosa mientras viaja, se guarda después
  // lo último escrito, tal cual (ver crearColaDeGuardado).
  // Escribe en la base (solo lo que cambió: ver crearGuardadoDeCampo). Si falla, avisa y
  // lanza el error, así la base del campo no se mueve y se puede reintentar.
  const escribir = async (t: string) => {
    const p = leerPorcentajeAsistencia(t);
    if (p === 'invalido') return;
    const { valor: v, antesDeCambiar: antes, onGuardado: alGuardar, materiaId: mid, componente: comp } = props.current;
    const a: Fila = p == null ? { ...ASISTENCIA_VACIA } : asistenciaDePorcentaje(p);
    if (montado.current) setGuardando(true);
    try {
      await antes?.();
      await guardarAsistencia(mid, comp, a);
      if (escrito.current === t) escrito.current = null;
      if (!montado.current) return;
      setError(null);
      if (escrito.current == null) setEditando(null);
      alGuardar({ usuario_id: v?.usuario_id ?? '', materia_id: mid, componente: comp, ...a });
    } catch (e) {
      if (montado.current) setError(textoError(e, 'No se pudo guardar la asistencia.'));
      // Pudo haberse guardado igual (se cortó la respuesta): se vuelve a leer lo que hay.
      props.current.onFallo?.();
      throw e;
    } finally {
      if (montado.current) setGuardando(false);
    }
  };
  // Volvió a lo que ya estaba: no se escribe nada y se deja de editar.
  const saltear = (t: string) => {
    if (escrito.current !== t) return;
    escrito.current = null;
    if (!montado.current) return;
    setEditando(null);
    setError(null);
  };
  // Se crea en el primer uso (fuera del render); escribir y saltear solo leen refs y setters.
  const campo = useRef<ReturnType<typeof crearGuardadoDeCampo> | null>(null);
  const usarCampo = useRef(() => {
    campo.current ??= crearGuardadoDeCampo(textoInicial(props.current.valor), escribir, {
      esValido: (t) => leerPorcentajeAsistencia(t) !== 'invalido',
      // "85", "85,0" y "85 %" son lo mismo: no se reescribe (perdería un conteo de clases).
      igual: (a, b) => leerPorcentajeAsistencia(a) === leerPorcentajeAsistencia(b),
      alSaltear: saltear,
    });
    return campo.current;
  });
  const guardar = useRef((t: string) => usarCampo.current().pedir(t).catch(() => {}));
  // Lo guardado cambió por otro lado (Deshacer, otra pantalla): es la nueva base, si no hay nada en curso.
  useEffect(() => {
    if (escrito.current == null) usarCampo.current().fijarBase(textoInicial(valor));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor?.clases_dictadas, valor?.clases_asistidas, valor?.clases_totales]);

  useEffect(() => {
    if (editando == null) return;
    if (temporizador.current) clearTimeout(temporizador.current);
    // 1,5 s: menos riesgo de guardar un número a medio escribir (el "6" de "60").
    temporizador.current = setTimeout(() => guardar.current(editando), 1500);
    return () => {
      if (temporizador.current) clearTimeout(temporizador.current);
    };
  }, [editando]);

  // Avisa si hay algo sin guardar; al salir de la pantalla antes de tiempo, guarda lo escrito.
  const pendiente: EstadoPendiente = guardando || (editando != null && leido !== 'invalido' && !error) ? 'guardando' : editando != null ? 'revisar' : null;
  useEffect(() => {
    onPendiente?.(pendiente);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendiente]);
  useEffect(() => {
    montado.current = true;
    // La función de guardar no cambia nunca (lee las props de props.current).
    const guardarAlSalir = guardar.current;
    return () => {
      montado.current = false;
      onPendiente?.(null);
      // Solo si quedó algo escrito sin guardar (no lo ya guardado ni lo que se deshizo después).
      if (escrito.current != null) guardarAlSalir(escrito.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ayuda = leido === 'invalido'
    ? 'Escribí un número de 0 a 100.'
    : leido == null
      ? esAsistenciaCumplida(valor)
        ? 'Marcaste que cumpliste la asistencia mínima.'
        : `Si la dejás vacía, damos por cumplido el mínimo de ${minimo}\u00a0%.`
      : !tocado && esAsistenciaContada(valor)
        ? 'Sale de las clases que contaste. Si escribís otro porcentaje, reemplaza ese conteo.'
        : leido < minimo
          ? `Con ${pct(leido)} no llegás al mínimo de ${minimo}\u00a0%.`
          : `Llegás al mínimo de ${minimo}\u00a0%.`;

  return (
    <View>
      <Campo
        etiqueta={`${titulo} (%)`}
        value={txt}
        onChangeText={(t) => { escrito.current = t; setEditando(t); }}
        onBlur={() => { if (temporizador.current) clearTimeout(temporizador.current); if (editando != null) guardar.current(editando); }}
        keyboardType="decimal-pad"
        placeholder={`Mínimo ${minimo}\u00a0%`}
        maxLength={5}
        editable={!deshabilitado}
        ayuda={ayuda}
        estilo={{ marginBottom: error ? espacio.xs : espacio.m, opacity: deshabilitado ? 0.5 : 1 }}
      />
      {error ? <View style={{ marginBottom: espacio.m }}><Mensaje tipo="error" texto={error} /></View> : null}
    </View>
  );
}
