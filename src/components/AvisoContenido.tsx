import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { itemsDeLista, PALETA_AVISO, partirNegritas, type BloqueAviso, type ColorAviso, type ContenidoAviso } from '../lib/aviso-formato';
import { partirEnlaces } from '../lib/enlaces';
import { colores, crearEstilos, espacio, esquemaActual, fondos, fuentes, radio, texto } from '../tema';
import { useTema } from '../context/TemaProvider';

/** Color de texto de un color del aviso, según el tema (claro u oscuro). */
export const colorTextoAviso = (c: ColorAviso | undefined, porDefecto: string) => (c ? PALETA_AVISO[c][esquemaActual()].texto : porDefecto);

const abrir = (url: string) => WebBrowser.openBrowserAsync(url).catch(() => {});

/** Un texto con **negrita** y enlaces https tocables. */
export function TextoRico({ valor, estilo, negrita }: { valor: string; estilo: object; negrita?: boolean }) {
  return (
    <Text style={estilo} selectable>
      {partirNegritas(valor).map((t, i) => (
        <Text key={i} style={t.negrita || negrita ? { fontFamily: fuentes.bold } : undefined}>
          {partirEnlaces(t.texto).map((p, j) =>
            p.tipo === 'enlace' ? (
              <Text key={j} accessibilityRole="link" style={{ color: colores.azul, textDecorationLine: 'underline' }} onPress={() => abrir(p.valor)}>
                {p.valor}
              </Text>
            ) : (
              p.valor
            ),
          )}
        </Text>
      ))}
    </Text>
  );
}

function Foto({ url, pie }: { url: string; pie?: string }) {
  const [fallo, setFallo] = useState(false);
  // Proporción real de la foto (un afiche vertical no se recorta); 4:3 hasta que se sepa.
  const [proporcion, setProporcion] = useState(4 / 3);
  useEffect(() => {
    Image.getSize(url, (w, h) => { if (w > 0 && h > 0) setProporcion(Math.min(3, Math.max(0.4, w / h))); }, () => {});
  }, [url]);
  if (fallo) return null;
  return (
    <View style={{ marginVertical: espacio.s }}>
      <Image source={{ uri: url }} onError={() => setFallo(true)} style={{ width: '100%', aspectRatio: proporcion, borderRadius: radio.l, backgroundColor: fondos.tarjeta }} resizeMode="contain" accessibilityIgnoresInvertColors accessibilityLabel={pie || 'Foto del aviso'} />
      {pie ? <Text style={[texto.chico, { color: colores.textoSuave, marginTop: espacio.xs }]}>{pie}</Text> : null}
    </View>
  );
}

function Bloque({ b }: { b: BloqueAviso }) {
  const e = estilos;
  switch (b.t) {
    case 'titulo':
      return <Text style={[texto.titulo, { color: colorTextoAviso(b.color, colores.marino), textAlign: b.alinear === 'centro' ? 'center' : 'left', marginTop: espacio.m }]} accessibilityRole="header" selectable>{b.texto}</Text>;
    case 'subtitulo':
      return <Text style={[texto.subtitulo, { color: colorTextoAviso(b.color, colores.texto), textAlign: b.alinear === 'centro' ? 'center' : 'left', marginTop: espacio.s }]} accessibilityRole="header" selectable>{b.texto}</Text>;
    case 'texto':
      return (
        <TextoRico
          valor={b.texto}
          negrita={b.negrita}
          estilo={[e.cuerpo, { color: colorTextoAviso(b.color, colores.texto), fontStyle: b.cursiva ? 'italic' : 'normal', textAlign: b.alinear === 'centro' ? 'center' : 'left' }]}
        />
      );
    case 'lista':
      return (
        <View style={{ gap: 4 }}>
          {itemsDeLista(b.texto).map((it, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: espacio.s }}>
              <Text style={[e.cuerpo, { color: colores.textoSuave, minWidth: 18 }]}>{b.numerada ? `${i + 1}.` : '•'}</Text>
              <View style={{ flex: 1 }}><TextoRico valor={it} estilo={[e.cuerpo, { color: colores.texto }]} /></View>
            </View>
          ))}
        </View>
      );
    case 'imagen':
      return <Foto key={b.url} url={b.url} pie={b.pie} />;
    case 'destacado': {
      const p = PALETA_AVISO[b.color][esquemaActual()];
      return (
        <View style={{ backgroundColor: p.fondo, borderRadius: radio.l, padding: espacio.l, borderLeftWidth: 4, borderLeftColor: p.texto }}>
          <TextoRico valor={b.texto} estilo={[e.cuerpo, { color: p.texto }]} />
        </View>
      );
    }
    case 'boton':
      return (
        <Pressable
          onPress={() => abrir(b.url)}
          accessibilityRole="link"
          accessibilityLabel={b.texto}
          style={({ pressed }) => [e.boton, pressed && { opacity: 0.7 }]}
        >
          <Text style={e.botonTexto}>{b.texto}</Text>
          <Ionicons name="open-outline" size={18} color={colores.blanco} />
        </Pressable>
      );
    case 'separador':
      return <View style={{ height: 1, backgroundColor: colores.lineaSuave, marginVertical: espacio.s }} />;
  }
}

/** Dibuja las partes de un aviso con formato. */
export function AvisoContenido({ contenido }: { contenido: ContenidoAviso }) {
  useTema();
  return (
    <View style={{ gap: espacio.m }}>
      {contenido.bloques.map((b, i) => (
        <Bloque key={i} b={b} />
      ))}
    </View>
  );
}

const estilos = crearEstilos(() => ({
  cuerpo: { ...texto.cuerpo, fontSize: 16, lineHeight: 25 },
  boton: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: espacio.s, backgroundColor: fondos.marino, borderRadius: radio.pill, paddingVertical: espacio.m, paddingHorizontal: espacio.xl },
  botonTexto: { fontFamily: fuentes.semibold, fontSize: 16, color: colores.blanco },
}));
