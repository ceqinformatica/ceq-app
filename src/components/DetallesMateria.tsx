import { useState } from 'react';
import { Text, View } from 'react-native';
import { colores, crearEstilos, espacio, fondos, fuentes } from '../tema';
import { Fila, Hoja, IconoFila, s, Tarjeta, type NombreIcono } from './ui';

/** Una materia de la lista, ya con lo que se dice de ella. */
export interface FilaDetalle {
  id: string;
  nombre: string;
  /** Su estado o lo que le falta para poder cursarla. */
  texto: string;
  optativa: boolean;
  icono: NombreIcono;
  tono: 'aprobada' | 'normal' | 'bloqueada' | 'recursar';
}
export interface GrupoDetalle { nivel: number; filas: FilaDetalle[] }
export interface Lado { directas: GrupoDetalle[]; lejanas: GrupoDetalle[]; totalLejanas: number }

const cuantas = (n: number) => `${n} ${n === 1 ? 'materia' : 'materias'}`;

/**
 * "Ver detalles" del diagrama: lo que la materia necesita antes y lo que
 * habilita, cada parte por nivel y con los colores de la rama. Arriba van las
 * que están pegadas a ella; el resto de la cadena se despliega con un toque,
 * porque en las materias de los primeros niveles son más de cuarenta.
 */
export function HojaDetalles({ visible, nombre, sub, detalles, colorAntes, colorDespues, onCerrar }: {
  visible: boolean; nombre: string; sub: string;
  detalles: { antes: Lado; despues: Lado; previas: number; sinAprobar: number } | null;
  colorAntes: string; colorDespues: string; onCerrar: () => void;
}) {
  return (
    <Hoja visible={visible} titulo={nombre} onCerrar={onCerrar}>
      {detalles && (
        <>
          <Text style={est.sub}>{sub}</Text>
          <Parte
            titulo="Necesitás antes"
            color={colorAntes}
            resumen={detalles.previas === 0 ? 'Nada: no tiene correlativas.' : detalles.sinAprobar ? `Te falta aprobar ${detalles.sinAprobar} de ${detalles.previas}.` : detalles.previas === 1 ? 'Ya la aprobaste.' : 'Ya las aprobaste todas.'}
            lado={detalles.antes}
            tituloLejanas="Antes de esas"
          />
          <Parte
            titulo="Te habilita"
            color={colorDespues}
            resumen={detalles.despues.directas.length === 0 ? 'Ninguna materia la pide.' : null}
            lado={detalles.despues}
            tituloLejanas="Más adelante"
          />
        </>
      )}
    </Hoja>
  );
}

function Parte({ titulo, color, resumen, lado, tituloLejanas }: { titulo: string; color: string; resumen: string | null; lado: Lado; tituloLejanas: string }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <View style={{ marginBottom: espacio.m }}>
      <View style={est.titulo}>
        <View style={[est.punto, { backgroundColor: color }]} />
        <Text style={est.tituloTexto} accessibilityRole="header">{titulo}</Text>
      </View>
      {resumen && <Text style={est.resumen}>{resumen}</Text>}
      {lado.directas.length > 0 && (
        <Tarjeta estilo={est.tarjeta}>
          <Niveles grupos={lado.directas} />
          {lado.totalLejanas > 0 && (
            <View style={est.lejanas}>
              <Fila titulo={`${tituloLejanas}, ${cuantas(lado.totalLejanas)} más`} abierta={abierta} onPress={() => setAbierta(!abierta)} ultima />
              {abierta && <Niveles grupos={lado.lejanas} />}
            </View>
          )}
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
  sub: { fontFamily: fuentes.medium, fontSize: 14, color: colores.textoSuave, textAlign: 'center', marginTop: -espacio.m, marginBottom: espacio.l },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, marginBottom: espacio.xs },
  punto: { width: 12, height: 12, borderRadius: 6 },
  tituloTexto: { flexShrink: 1, fontFamily: fuentes.bold, fontSize: 18, letterSpacing: -0.4, color: colores.texto },
  resumen: { fontFamily: fuentes.regular, fontSize: 14, lineHeight: 20, color: colores.textoSuave, marginBottom: espacio.xs },
  tarjeta: { paddingVertical: espacio.s, marginTop: espacio.xs },
  nivel: { paddingVertical: espacio.xs },
  nivelTexto: { fontFamily: fuentes.bold, fontSize: 13, color: colores.textoSuave },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, minHeight: 48, paddingVertical: 6 },
  lejanas: { borderTopWidth: 1, borderTopColor: colores.linea, marginTop: espacio.xs },
}));
