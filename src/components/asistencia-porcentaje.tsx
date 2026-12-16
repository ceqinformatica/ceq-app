import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { guardarAsistencia } from '../datos/academico';
import { textoError } from '../lib/errores';
import { ASISTENCIA_VACIA, asistenciaDePorcentaje, esAsistenciaContada, esAsistenciaCumplida, leerPorcentajeAsistencia, porcentajeEscrito } from '../lib/firma-carga';
import type { AsistenciaDb, ComponenteDb } from '../lib/tipos-db';
import { colores, espacio } from '../tema';
import { pct } from './academico';
import { Campo, s } from './ui';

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
export function CampoAsistencia({ titulo, materiaId, componente, minimo, valor, antesDeCambiar, onGuardado }: {
  titulo: string;
  materiaId: string;
  componente: ComponenteDb;
  minimo: number;
  valor: AsistenciaDb | null;
  /** Antes del primer cambio (para poder deshacerlo si la firma ya está guardada). */
  antesDeCambiar?: () => Promise<void>;
  onGuardado: (a: AsistenciaDb) => void;
}) {
  // null = no está escribiendo: se muestra lo guardado (así un Deshacer o un cambio en otra pantalla se ve solo).
  const [editando, setEditando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Lo último escrito: si siguió escribiendo mientras se guardaba, no se pisa.
  const escrito = useRef<string | null>(null);
  const tocado = editando != null;
  const txt = editando ?? textoInicial(valor);
  const leido = leerPorcentajeAsistencia(txt);

  const guardar = async (t: string) => {
    const p = leerPorcentajeAsistencia(t);
    if (p === 'invalido') return;
    if (t === textoInicial(valor)) {
      if (escrito.current === t) setEditando(null);
      return;
    }
    const a: Fila = p == null ? { ...ASISTENCIA_VACIA } : asistenciaDePorcentaje(p);
    try {
      await antesDeCambiar?.();
      await guardarAsistencia(materiaId, componente, a);
      setError(null);
      if (escrito.current === t) setEditando(null);
      onGuardado({ usuario_id: valor?.usuario_id ?? '', materia_id: materiaId, componente, ...a });
    } catch (e) {
      setError(textoError(e, 'No se pudo guardar la asistencia.'));
    }
  };

  useEffect(() => {
    if (editando == null) return;
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => guardar(editando), 700);
    return () => {
      if (temporizador.current) clearTimeout(temporizador.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editando]);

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
      {error ? <Text style={[s.filaDetalle, { color: colores.rojo, marginBottom: espacio.m }]}>{error}</Text> : null}
    </View>
  );
}
