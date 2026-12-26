import { Text, View } from 'react-native';
import { colores, crearEstilos, espacio, fondos, fuentes } from '../tema';
import { FlechaRama } from './FlechaRama';
import { Hoja, IconoFila, s, Tarjeta, type NombreIcono } from './ui';

/** Una materia de la lista, ya con lo que se dice de ella. */
export interface FilaDetalle {
  id: string;
  nombre: string;
  /** Su estado, en palabras. */
  texto: string;
  optativa: boolean;
  icono: NombreIcono;
  tono: 'aprobada' | 'normal' | 'bloqueada' | 'recursar';
}
export interface GrupoDetalle { nivel: number; filas: FilaDetalle[] }

/**
 * "Ver detalles" del diagrama: qué materias pide el plan para cursarla y
 * cuáles habilita, solo las directas, cada parte por nivel y con los mismos
 * colores con que se marcan en el diagrama.
 */
export function HojaDetalles({ visible, nombre, sub, detalles, color, onCerrar }: {
  visible: boolean; nombre: string; sub: string;
  detalles: { antes: GrupoDetalle[]; despues: GrupoDetalle[]; previas: number; sinAprobar: number } | null;
  color: string; onCerrar: () => void;
}) {
  return (
    <Hoja visible={visible} titulo={nombre} onCerrar={onCerrar}>
      {detalles && (
        <>
          <Text style={est.sub}>{sub}</Text>
          <Parte
            titulo="Necesitás antes"
            lado="antes"
            color={color}
            resumen={detalles.previas === 0 ? 'Nada: no tiene correlativas.' : detalles.previas === 1 ? (detalles.sinAprobar ? 'Te falta aprobarla.' : 'Ya la aprobaste.') : detalles.sinAprobar ? `Te falta aprobar ${detalles.sinAprobar} de ${detalles.previas}.` : 'Ya las aprobaste todas.'}
            grupos={detalles.antes}
          />
          <Parte
            titulo="Te habilita"
            lado="despues"
            color={color}
            resumen={detalles.despues.length === 0 ? 'Ninguna materia la pide.' : null}
            grupos={detalles.despues}
          />
        </>
      )}
    </Hoja>
  );
}

function Parte({ titulo, lado, color, resumen, grupos }: { titulo: string; lado: 'antes' | 'despues'; color: string; resumen: string | null; grupos: GrupoDetalle[] }) {
  return (
    <View style={{ marginBottom: espacio.m }}>
      <View style={est.titulo}>
        <FlechaRama lado={lado} color={color} alto={20} />
        <Text style={est.tituloTexto} accessibilityRole="header">{titulo}</Text>
      </View>
      {resumen && <Text style={est.resumen}>{resumen}</Text>}
      {grupos.length > 0 && (
        <Tarjeta estilo={est.tarjeta}>
          <Niveles grupos={grupos} />
        </Tarjeta>
      )}
    </View>
  );
}

function Niveles({ grupos }: { grupos: GrupoDetalle[] }) {
  return grupos.map((g) => (
    <View key={g.nivel} style={est.nivel}>
      <Text style={est.nivelTexto} accessibilityRole="header">{g.nivel}º nivel</Text>
      {g.filas.map((f) => (
        <View key={f.id} style={est.fila} accessible accessibilityLabel={`${f.nombre}${f.optativa ? ', optativa' : ''}, ${f.texto}`}>
          <IconoFila
            icono={f.icono}
            color={f.tono === 'aprobada' ? colores.blanco : f.tono === 'bloqueada' ? colores.gris : f.tono === 'recursar' ? colores.rojo : undefined}
            fondo={f.tono === 'aprobada' ? fondos.celesteMarca : f.tono === 'bloqueada' ? fondos.grisFondo : f.tono === 'recursar' ? fondos.rojoFondo : undefined}
          />
          <View style={{ flex: 1 }}>
            <Text style={s.filaTitulo}>{f.nombre}</Text>
            <Text style={[s.filaDetalle, f.tono === 'recursar' && { color: colores.rojo }]}>{f.optativa ? `Optativa - ${f.texto}` : f.texto}</Text>
          </View>
        </View>
      ))}
    </View>
  ));
}

const est = crearEstilos(() => ({
  sub: { fontFamily: fuentes.medium, fontSize: 14, color: colores.textoSuave, textAlign: 'center', marginBottom: espacio.l },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, marginBottom: espacio.xs },
  tituloTexto: { flexShrink: 1, fontFamily: fuentes.bold, fontSize: 18, letterSpacing: -0.4, color: colores.texto },
  resumen: { fontFamily: fuentes.regular, fontSize: 14, lineHeight: 20, color: colores.textoSuave, marginBottom: espacio.xs },
  tarjeta: { paddingVertical: espacio.s, marginTop: espacio.xs },
  nivel: { paddingVertical: espacio.xs },
  nivelTexto: { fontFamily: fuentes.bold, fontSize: 13, color: colores.textoSuave },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, minHeight: 48, paddingVertical: 6 },
}));
