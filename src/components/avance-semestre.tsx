import Ionicons from '@expo/vector-icons/Ionicons';
import { Text, View } from 'react-native';
import { s, Tarjeta } from './ui';
import type { AvanceSemestre } from '../lib/avance-semestre';
import { colores, crearEstilos, espacio, fondos, fuentes } from '../tema';

/** Tarjeta de Inicio: "Semana 6 de 15", el semestre, la barrita y cuánto falta. */
export function TarjetaAvanceSemestre({ avance: { semana, total, semestre, falta } }: { avance: AvanceSemestre }) {
  return (
    <Tarjeta estilo={{ marginTop: espacio.m }}>
      {/* El lector de pantalla la lee de corrido, en una sola parada. */}
      <View accessible accessibilityLabel={`Semana ${semana} de ${total}${semestre ? ` del ${semestre === '1.er semestre' ? 'primer' : 'segundo'} semestre` : ''}. ${falta}`}>
        <View style={est.titulos}>
          <Ionicons name="flag-outline" size={20} color={colores.marino} />
          <Text style={est.titulo}>Semana {semana} de {total}</Text>
          {semestre ? <Text style={s.filaDetalle}>{semestre}</Text> : null}
        </View>
        <View style={est.pista}>
          <View style={[est.avance, { width: `${(semana / total) * 100}%` }]} />
        </View>
        <Text style={s.filaDetalle}>{falta}</Text>
      </View>
    </Tarjeta>
  );
}

const est = crearEstilos(() => ({
  // Con letra grande el semestre baja a otro renglón en vez de cortarse.
  titulos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espacio.s, rowGap: 2 },
  titulo: { flexGrow: 1, fontFamily: fuentes.bold, fontSize: 17, lineHeight: 22, letterSpacing: -0.3, color: colores.texto },
  pista: { height: 9, borderRadius: 5, backgroundColor: fondos.relleno, overflow: 'hidden', marginTop: espacio.m, marginBottom: espacio.m },
  avance: { height: 9, borderRadius: 5, backgroundColor: fondos.marino },
}));
