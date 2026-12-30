/**
 * Una clase del horario: la misma fila en "Hoy" (Inicio) y en "Por día" (Agenda).
 * Va adentro de una Tarjeta, una debajo de la otra, separadas por una línea fina.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, Text, View } from 'react-native';
import { hora } from '../datos/agenda';
import { infoTipoClase, nombreConTipo } from '../lib/tipo-clase';
import { colores, crearEstilos, espacio, fondos, fuentes } from '../tema';
import { Aparecer } from './movimiento';
import { s } from './ui';

export function FilaClase({ nombre, clase, aviso, antes = '', opacidad = 1, retraso, ultima, onPress }: {
  nombre: string;
  clase: { hora_inicio: string; hora_fin: string; tipo_clase?: string | null; aula?: string | null };
  /** Cuánto antes avisa, ya escrito ("10 min antes"); sin aviso no se muestra. */
  aviso?: string | null;
  /** Lo que el lector de pantalla dice primero (ej. "Este día no hay: "). */
  antes?: string;
  /** Menos de 1 para un día sin clases. */
  opacidad?: number;
  /** Demora de la entrada; sin número aparece de una. */
  retraso?: number;
  ultima?: boolean;
  onPress: () => void;
}) {
  const detalle = [infoTipoClase(clase.tipo_clase)?.texto, clase.aula].filter(Boolean).join(' - ');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${antes}${nombreConTipo(nombre, clase.tipo_clase)}, de ${hora(clase.hora_inicio)} a ${hora(clase.hora_fin)}${clase.aula ? `, ${clase.aula}` : ''}${aviso ? `. Aviso: ${aviso}` : ''}. Ver detalle`}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 * opacidad : opacidad })}
    >
      <Aparecer animar={retraso != null} retraso={retraso} distancia={6} estilo={[est.fila, !ultima && s.filaLinea]}>
        <View style={est.horas}>
          <Text style={est.inicio}>{hora(clase.hora_inicio)}</Text>
          <Text style={est.detalle}>{hora(clase.hora_fin)}</Text>
        </View>
        <View style={est.barra} />
        <View style={{ flex: 1 }}>
          <Text style={est.nombre}>{nombre}</Text>
          {detalle ? <Text style={est.detalle}>{detalle}</Text> : null}
          {aviso ? (
            <View style={est.aviso}>
              <Ionicons name="notifications-outline" size={13} color={colores.textoSuave} />
              <Text style={[est.detalle, { flexShrink: 1 }]}>{aviso}</Text>
            </View>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={17} color={colores.marino} />
      </Aparecer>
    </Pressable>
  );
}

const est = crearEstilos(() => ({
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: espacio.m },
  // Mismo ancho para todas las horas: así las barritas quedan alineadas entre filas.
  horas: { alignItems: 'center', gap: 2, minWidth: 48 },
  barra: { width: 3, borderRadius: 3, height: 36, backgroundColor: fondos.celesteMarca },
  inicio: { fontFamily: fuentes.bold, fontSize: 16, color: colores.marino, fontVariant: ['tabular-nums'] },
  nombre: { fontFamily: fuentes.bold, fontSize: 17, lineHeight: 22, color: colores.texto },
  detalle: { fontFamily: fuentes.regular, fontSize: 12.5, color: colores.textoSuave },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
}));
