import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { guardarAsistencia } from '../datos/academico';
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
export function CampoAsistencia({ titulo, materiaId, componente, minimo, valor, antesDeCambiar, onGuardado, onPendiente }: {
  titulo: string;
  materiaId: string;
  componente: ComponenteDb;
  minimo: number;
  valor: AsistenciaDb | null;
  /** Antes del primer cambio (para poder deshacerlo si la firma ya está guardada). */
  antesDeCambiar?: () => Promise<void>;
  onGuardado: (a: AsistenciaDb) => void;
  /** true mientras hay algo escrito sin guardar o guardándose (para no guardar la firma con datos viejos). */
  onPendiente?: (pendiente: boolean) => void;
}) {
  // null = no está escribiendo: se muestra lo guardado (así un Deshacer o un cambio en otra pantalla se ve solo).
  const [editando, setEditando] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Lo último escrito: si siguió escribiendo mientras se guardaba, no se pisa.
  const escrito = useRef<string | null>(null);
  // Un solo guardado a la vez: si llega otro mientras tanto, se guarda después lo último escrito.
  const enVuelo = useRef(false);
  const otraVez = useRef(false);
  const montado = useRef(true);
  const tocado = editando != null;
  const txt = editando ?? textoInicial(valor);
  const leido = leerPorcentajeAsistencia(txt);

  const guardar = async (t: string): Promise<void> => {
    const p = leerPorcentajeAsistencia(t);
    if (p === 'invalido') return;
    if (enVuelo.current) {
      otraVez.current = true;
      return;
    }
    if (t === textoInicial(valor)) {
      if (escrito.current === t && montado.current) setEditando(null);
      return;
    }
    const a: Fila = p == null ? { ...ASISTENCIA_VACIA } : asistenciaDePorcentaje(p);
    enVuelo.current = true;
    if (montado.current) setGuardando(true);
    try {
      await antesDeCambiar?.();
      await guardarAsistencia(materiaId, componente, a);
      if (!montado.current) return;
      setError(null);
      if (escrito.current === t) setEditando(null);
      onGuardado({ usuario_id: valor?.usuario_id ?? '', materia_id: materiaId, componente, ...a });
    } catch (e) {
      if (montado.current) setError(textoError(e, 'No se pudo guardar la asistencia.'));
    } finally {
      enVuelo.current = false;
      if (montado.current) setGuardando(false);
      if (otraVez.current) {
        otraVez.current = false;
        if (escrito.current != null && escrito.current !== t) await guardar(escrito.current);
      }
    }
  };
  const guardarRef = useRef(guardar);
  useEffect(() => {
    guardarRef.current = guardar;
  });

  useEffect(() => {
    if (editando == null) return;
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => guardar(editando), 700);
    return () => {
      if (temporizador.current) clearTimeout(temporizador.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editando]);

  // Avisa si hay algo sin guardar; al salir de la pantalla antes de tiempo, guarda lo escrito.
  useEffect(() => {
    onPendiente?.(editando != null || guardando);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editando, guardando]);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      onPendiente?.(false);
      if (escrito.current != null) guardarRef.current(escrito.current).catch(() => {});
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
        onBlur={() => { if (temporizador.current) clearTimeout(temporizador.current); if (editando != null) guardar(editando); }}
        keyboardType="decimal-pad"
        placeholder={`Mínimo ${minimo}\u00a0%`}
        maxLength={5}
        ayuda={ayuda}
        estilo={{ marginBottom: error ? espacio.xs : espacio.m }}
      />
      {error ? <View style={{ marginBottom: espacio.m }}><Mensaje tipo="error" texto={error} /></View> : null}
    </View>
  );
}
