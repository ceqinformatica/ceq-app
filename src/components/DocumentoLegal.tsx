import { router } from 'expo-router';
import { Linking, Text, View } from 'react-native';
import { BarraSuperior, Mensaje, Pantalla, s, Tarjeta } from './ui';
import { CORREO_CONTACTO, type DocumentoLegal } from '../lib/legal';
import { colores, crearEstilos, espacio, fuentes, texto } from '../tema';
import { useTema } from '../context/TemaProvider';

/** Sin historial (por ejemplo, abierta desde un enlace): vuelve al inicio, que lleva al acceso o a las pestañas. */
const volver = () => (router.canGoBack() ? router.back() : router.replace('/'));

/**
 * Pantalla de lectura de la política de privacidad o de los términos.
 * Se abre con o sin sesión (desde el acceso o desde Perfil) y no sale de la app.
 */
export function PantallaLegal({ documento: d }: { documento: DocumentoLegal }) {
  useTema();
  return (
    <Pantalla>
      <BarraSuperior titulo={d.titulo} onVolver={volver} />
      <Text style={est.fecha}>Última actualización: {d.actualizado}</Text>
      {!d.revisado && <Mensaje tipo="info" titulo="Borrador" texto="El CEQ todavía está revisando este texto." />}
      <Text style={[s.cuerpo, est.parrafo]} selectable>{d.intro}</Text>
      {d.secciones.map((sec) => (
        <View key={sec.titulo} style={{ marginTop: espacio.l }}>
          <Text style={est.subtitulo} accessibilityRole="header">{sec.titulo}</Text>
          {sec.puntos && (
            <Tarjeta variante="celeste" estilo={{ marginBottom: espacio.s }}>
              {sec.puntos.map((p, i) => (
                <View key={i} style={[est.punto, i > 0 && { marginTop: espacio.s }]}>
                  <Text style={est.marca} accessible={false} importantForAccessibility="no">-</Text>
                  <Text style={[s.cuerpo, { flex: 1 }]} selectable>{p}</Text>
                </View>
              ))}
            </Tarjeta>
          )}
          {sec.parrafos?.map((p, i) => <ParrafoConCorreo key={i} texto={p} />)}
        </View>
      ))}
    </Pantalla>
  );
}

/** Párrafo donde el correo de contacto se puede tocar para escribir. */
function ParrafoConCorreo({ texto: t }: { texto: string }) {
  const i = t.indexOf(CORREO_CONTACTO);
  if (i < 0) return <Text style={[s.cuerpo, est.parrafo]} selectable>{t}</Text>;
  return (
    <Text style={[s.cuerpo, est.parrafo]} selectable>
      {t.slice(0, i)}
      <Text
        style={est.correo}
        accessibilityRole="link"
        onPress={() => Linking.openURL(`mailto:${CORREO_CONTACTO}`).catch(() => {})}
      >
        {CORREO_CONTACTO}
      </Text>
      {t.slice(i + CORREO_CONTACTO.length)}
    </Text>
  );
}

const est = crearEstilos(() => ({
  fecha: { fontFamily: fuentes.regular, fontSize: 13, color: colores.textoSuave, marginBottom: espacio.m },
  subtitulo: { ...texto.subtitulo, color: colores.texto, marginBottom: espacio.s },
  parrafo: { marginBottom: espacio.s },
  punto: { flexDirection: 'row', gap: espacio.s },
  marca: { ...texto.cuerpo, color: colores.marino, fontFamily: fuentes.bold },
  correo: { color: colores.marino, fontFamily: fuentes.semibold, textDecorationLine: 'underline' },
}));
