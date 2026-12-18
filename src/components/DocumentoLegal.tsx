import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useRef, type ComponentRef } from 'react';
import { AccessibilityInfo, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { BarraSuperior, Mensaje, Pantalla } from './ui';
import {
  CORREO_CONTACTO,
  DOMICILIO_CEQ,
  encabezadoArticulo,
  letraInciso,
  numerosDeApartados,
  type BloqueLegal,
  type DocumentoLegal,
  type ItemLegal,
  type SeccionLegal,
} from '../lib/legal';
import { colores, crearEstilos, espacio, fondos, fuentes, radio, texto } from '../tema';
import { useTema } from '../context/TemaProvider';

/** Oculto para los lectores de pantalla (Android, iOS y web): es decorativo o ya está en una etiqueta. */
const oculto = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants', 'aria-hidden': true } as const;

/** Sin historial (por ejemplo, abierta desde un enlace): vuelve al inicio, que lleva al acceso o a las pestañas. */
const volver = () => (router.canGoBack() ? router.back() : router.replace('/'));

const escribir = () => Linking.openURL(`mailto:${CORREO_CONTACTO}`).catch(() => {});

/**
 * Pantalla de lectura de la política de privacidad o de los términos, con el mismo
 * diseño que esos documentos en la página de reservas del CEQ: título en mayúsculas,
 * y el texto en una sola hoja celeste con artículos numerados, apartados (2.1.),
 * incisos (a) y avisos en recuadro blanco con borde azul. Arriba, un índice de los
 * artículos para ir directo a cada uno. Se abre con o sin sesión.
 */
export function PantallaLegal({ documento: d }: { documento: DocumentoLegal }) {
  useTema();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const hoja = useRef(0);
  const posiciones = useRef<number[]>([]);
  const titulos = useRef<(ComponentRef<typeof Text> | null)[]>([]);
  const ir = (i: number) => {
    const y = hoja.current + (posiciones.current[i] ?? 0) - espacio.s;
    scroll.current?.scrollTo({ y: Math.max(0, y), animated: true });
    // Con lector de pantalla, el foco pasa al título del artículo y no se queda en el índice.
    const titulo = titulos.current[i];
    if (titulo && Platform.OS !== 'web') setTimeout(() => AccessibilityInfo.sendAccessibilityEvent(titulo, 'focus'), 450);
  };

  return (
    <Pantalla refScroll={scroll}>
      <BarraSuperior titulo={d.titulo} onVolver={volver} />

      <Text style={est.titulo} accessibilityRole="header" accessibilityLabel={d.titulo}>{d.titulo.toUpperCase()}</Text>

      {!d.revisado && <Mensaje tipo="info" titulo="Borrador" texto="El CEQ todavía está revisando este texto." />}

      <View style={est.indice}>
        <Text style={est.indiceEtiqueta}>Índice</Text>
        {d.secciones.map((sec, i) => (
          <Pressable
            key={sec.titulo}
            onPress={() => ir(i)}
            accessibilityRole="button"
            accessibilityLabel={`Ir al ${encabezadoArticulo(i + 1, sec)}`}
            style={({ pressed }) => [est.indiceFila, pressed && { opacity: 0.55 }]}
          >
            <Text style={est.indiceTexto}>{encabezadoArticulo(i + 1, sec)}</Text>
          </Pressable>
        ))}
      </View>

      <View
        style={est.hoja}
        onLayout={(e) => {
          hoja.current = e.nativeEvent.layout.y;
        }}
      >
        <Text style={est.fecha}>Versión {d.version} - Última actualización: {d.actualizado}</Text>
        <Texto>{d.intro}</Texto>

        {d.secciones.map((sec, i) => (
          <View
            key={sec.titulo}
            onLayout={(e) => {
              posiciones.current[i] = e.nativeEvent.layout.y;
            }}
          >
            <Articulo seccion={sec} numero={i + 1} refTitulo={(r) => { titulos.current[i] = r; }} />
          </View>
        ))}
      </View>

      <Text style={est.pie}>Portal CEQ - Centro de Estudiantes de Química</Text>
    </Pantalla>
  );
}

function Articulo({ seccion: sec, numero, refTitulo }: { seccion: SeccionLegal; numero: number; refTitulo: (r: ComponentRef<typeof Text> | null) => void }) {
  const numeros = numerosDeApartados(numero, sec);
  return (
    <View style={est.articulo}>
      <Text ref={refTitulo} style={est.articuloTitulo} accessibilityRole="header">{encabezadoArticulo(numero, sec)}</Text>
      {sec.bloques.map((b, i) => <Bloque key={i} bloque={b} numero={numeros[i]} />)}
    </View>
  );
}

function Bloque({ bloque: b, numero }: { bloque: BloqueLegal; numero: string | null }) {
  switch (b.tipo) {
    case 'parrafo':
      return <Texto>{b.texto}</Texto>;
    case 'apartado':
      return <Texto prefijo={numero ?? undefined}>{b.texto}</Texto>;
    case 'incisos':
      return <Lista items={b.items} marca={letraInciso} />;
    case 'lista':
      return <Lista items={b.items} marca={() => '-'} />;
    case 'pasos':
      return (
        <View style={est.lista}>
          {b.items.map((x, i) => (
            <View key={x} style={est.item} accessible accessibilityLabel={`Paso ${i + 1} de ${b.items.length}: ${x}`}>
              <Text style={[est.cuerpo, est.marca]}>{`${i + 1}.`}</Text>
              <Text style={[est.cuerpo, { flex: 1 }]}>{x}</Text>
            </View>
          ))}
        </View>
      );
    case 'nota':
      return (
        <View style={est.nota}>
          <Texto>{b.texto}</Texto>
        </View>
      );
    case 'remision': {
      const destino = b.destino;
      return (
        <View style={{ gap: espacio.xs }}>
          <Texto>{b.texto}</Texto>
          <Pressable
            onPress={() => router.push(destino)}
            accessibilityRole="link"
            accessibilityLabel={`Leer la ${b.nombre}`}
            style={({ pressed }) => [est.enlaceFila, pressed && { opacity: 0.6 }]}
          >
            <Text style={est.enlace}>Leer la {b.nombre}</Text>
            <View {...oculto}>
              <Ionicons name="arrow-forward" size={15} color={colores.marino} />
            </View>
          </Pressable>
        </View>
      );
    }
    case 'contacto':
      return (
        <View style={est.nota}>
          <Text style={est.cuerpo} selectable>
            <Text style={est.negrita}>Secretaría de Informática del CEQ</Text>
            {'\n'}
            <Text style={est.correo} accessibilityRole="link" onPress={escribir}>
              {CORREO_CONTACTO}
            </Text>
          </Text>
          <Text style={est.domicilio} selectable>{DOMICILIO_CEQ}.</Text>
          <Pressable
            onPress={escribir}
            accessibilityRole="link"
            accessibilityLabel={`Escribir a ${CORREO_CONTACTO}`}
            style={({ pressed }) => [est.botonCorreo, pressed && { opacity: 0.7 }]}
          >
            <Text style={est.botonCorreoTexto}>Escribir un correo</Text>
          </Pressable>
        </View>
      );
    default: {
      // Si se agrega un tipo de bloque nuevo, TypeScript avisa acá hasta que se dibuje.
      const nuevo: never = b;
      return nuevo;
    }
  }
}

/** Lista con su marca a la izquierda ("a)", "-") y, si hay, el término en negrita al inicio. */
function Lista({ items, marca }: { items: ItemLegal[]; marca: (i: number) => string }) {
  return (
    <View style={est.lista}>
      {items.map((it, i) => (
        <View key={i} style={est.item}>
          <Text style={[est.cuerpo, est.marca]}>{marca(i)}</Text>
          <Texto estilo={{ flex: 1 }} termino={it.titulo}>{it.texto}</Texto>
        </View>
      ))}
    </View>
  );
}

/**
 * Texto del documento. `prefijo` es el número del apartado ("3.2.") y `termino`, la
 * palabra en negrita con la que empieza ("Supabase:"). El correo de contacto, si
 * aparece, se puede tocar para escribir.
 */
function Texto({ children: t, estilo, prefijo, termino }: { children: string; estilo?: object; prefijo?: string; termino?: string }) {
  const i = t.indexOf(CORREO_CONTACTO);
  return (
    <Text style={[est.cuerpo, estilo]} selectable>
      {prefijo ? `${prefijo} ` : null}
      {termino ? <Text style={est.negrita}>{`${termino}: `}</Text> : null}
      {i < 0 ? (
        t
      ) : (
        <>
          {t.slice(0, i)}
          <Text style={est.correo} accessibilityRole="link" onPress={escribir}>
            {CORREO_CONTACTO}
          </Text>
          {t.slice(i + CORREO_CONTACTO.length)}
        </>
      )}
    </Text>
  );
}

const est = crearEstilos(() => ({
  titulo: { fontFamily: fuentes.semibold, fontSize: 24, lineHeight: 28, letterSpacing: -0.2, color: colores.marino, marginTop: espacio.m, marginBottom: espacio.l, marginHorizontal: espacio.xs },
  indice: { marginTop: espacio.s, marginBottom: espacio.l, paddingHorizontal: espacio.xs },
  indiceEtiqueta: { ...texto.etiqueta, color: colores.textoSuave, marginBottom: espacio.xs },
  indiceFila: { minHeight: 36, justifyContent: 'center' },
  indiceTexto: { fontFamily: fuentes.medium, fontSize: 15, color: colores.marino },
  hoja: { backgroundColor: fondos.tarjeta, borderRadius: radio.xl, paddingHorizontal: espacio.l + 2, paddingTop: espacio.xl, paddingBottom: espacio.xl + 4, gap: espacio.s },
  fecha: { fontFamily: fuentes.regular, fontSize: 14, color: colores.textoSuave, marginBottom: espacio.s },
  articulo: { gap: espacio.s, marginTop: espacio.l },
  articuloTitulo: { fontFamily: fuentes.bold, fontSize: 18, lineHeight: 23, color: colores.marino, marginBottom: espacio.xxs },
  cuerpo: { ...texto.cuerpo, fontSize: 15, lineHeight: 22.5, letterSpacing: 0, color: colores.texto },
  negrita: { fontFamily: fuentes.semibold, color: colores.marino },
  lista: { gap: espacio.xs },
  item: { flexDirection: 'row', gap: espacio.s, paddingLeft: espacio.xs },
  marca: { minWidth: 18 },
  nota: { backgroundColor: fondos.superficieBlanca, borderLeftWidth: 4, borderLeftColor: colores.azul, borderRadius: radio.s, paddingVertical: espacio.m, paddingHorizontal: espacio.m + 2, gap: espacio.m, marginVertical: espacio.xs },
  enlaceFila: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs, minHeight: 36, alignSelf: 'flex-start' },
  enlace: { fontFamily: fuentes.semibold, fontSize: 15, color: colores.marino, textDecorationLine: 'underline' },
  domicilio: { fontFamily: fuentes.regular, fontSize: 14, lineHeight: 20, color: colores.textoSuave },
  botonCorreo: { alignItems: 'center', justifyContent: 'center', minHeight: 44, borderRadius: radio.s, borderWidth: 1, borderColor: colores.linea, backgroundColor: fondos.superficieBlanca },
  botonCorreoTexto: { fontFamily: fuentes.semibold, fontSize: 15, color: colores.marino },
  correo: { color: colores.marino, fontFamily: fuentes.semibold, textDecorationLine: 'underline' },
  pie: { fontFamily: fuentes.regular, fontSize: 12, color: colores.textoSuave, textAlign: 'center', marginTop: espacio.xl },
}));
