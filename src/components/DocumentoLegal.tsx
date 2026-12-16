import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useRef, type ComponentRef } from 'react';
import { AccessibilityInfo, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { BarraSuperior, Insignia, Mensaje, Pantalla, Tarjeta } from './ui';
import { CORREO_CONTACTO, type BloqueLegal, type DocumentoLegal, type IconoLegal, type ItemLegal, type SeccionLegal } from '../lib/legal';
import { colores, crearEstilos, espacio, fondos, fuentes, radio, texto } from '../tema';
import { useTema } from '../context/TemaProvider';

/** Oculto para los lectores de pantalla (Android, iOS y web): es decorativo o ya está en una etiqueta. */
const oculto = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants', 'aria-hidden': true } as const;

/** Ícono decorativo: los lectores de pantalla no lo anuncian. */
function Deco({ name, size, color }: { name: IconoLegal; size: number; color: string }) {
  return (
    <View {...oculto}>
      <Ionicons name={name} size={size} color={color} />
    </View>
  );
}

/** Sin historial (por ejemplo, abierta desde un enlace): vuelve al inicio, que lleva al acceso o a las pestañas. */
const volver = () => (router.canGoBack() ? router.back() : router.replace('/'));

/**
 * Pantalla de lectura de la política de privacidad o de los términos.
 * Cabecera con ícono y fecha, índice que lleva a cada sección, y secciones numeradas
 * armadas con bloques (listas, etiquetas, pasos, citas). Se abre con o sin sesión.
 */
export function PantallaLegal({ documento: d }: { documento: DocumentoLegal }) {
  useTema();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const posiciones = useRef<number[]>([]);
  const titulos = useRef<(ComponentRef<typeof Text> | null)[]>([]);
  const ir = (i: number) => {
    scroll.current?.scrollTo({ y: Math.max(0, (posiciones.current[i] ?? 0) - espacio.s), animated: true });
    // Con lector de pantalla, el foco pasa al título de la sección y no se queda en el índice.
    const titulo = titulos.current[i];
    if (titulo && Platform.OS !== 'web') setTimeout(() => AccessibilityInfo.sendAccessibilityEvent(titulo, 'focus'), 450);
  };

  return (
    <Pantalla refScroll={scroll}>
      <BarraSuperior titulo={d.titulo} onVolver={volver} />

      <View style={est.cabecera}>
        <View style={est.iconoGrande}>
          <Deco name={d.icono} size={30} color={colores.blanco} />
        </View>
        <Text style={est.titulo} accessibilityRole="header">{d.titulo}</Text>
        <View style={est.fechaFila}>
          <Deco name="calendar-outline" size={14} color={colores.textoSuave} />
          <Text style={est.fecha}>Última actualización: {d.actualizado}</Text>
        </View>
      </View>

      {!d.revisado && <Mensaje tipo="info" titulo="Borrador" texto="El CEQ todavía está revisando este texto." />}

      <Texto estilo={est.intro}>{d.intro}</Texto>

      <Text style={est.etiqueta}>En esta página</Text>
      <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
        {d.secciones.map((sec, i) => (
          <Pressable
            key={sec.titulo}
            onPress={() => ir(i)}
            accessibilityRole="button"
            accessibilityLabel={`Ir a ${i + 1}. ${sec.titulo}`}
            style={({ pressed }) => [est.indiceFila, i < d.secciones.length - 1 && est.indiceLinea, pressed && { opacity: 0.55 }]}
          >
            <Numero n={i + 1} chico />
            <Text style={est.indiceTexto}>{sec.titulo}</Text>
            <Deco name="chevron-down" size={16} color={colores.textoTenue} />
          </Pressable>
        ))}
      </Tarjeta>

      {d.secciones.map((sec, i) => (
        <View
          key={sec.titulo}
          onLayout={(e) => {
            posiciones.current[i] = e.nativeEvent.layout.y;
          }}
          style={{ marginTop: espacio.xl }}
        >
          <Seccion seccion={sec} numero={i + 1} refTitulo={(r) => { titulos.current[i] = r; }} />
        </View>
      ))}

      <Text style={est.pie}>Portal CEQ - Centro de Estudiantes de Química</Text>
    </Pantalla>
  );
}

function Numero({ n, chico }: { n: number; chico?: boolean }) {
  const lado = chico ? 24 : 30;
  return (
    <View style={[est.numero, { width: lado, height: lado, borderRadius: lado / 2 }]} {...oculto}>
      <Text style={[est.numeroTexto, chico && { fontSize: 12 }]}>{n}</Text>
    </View>
  );
}

function Seccion({ seccion: sec, numero, refTitulo }: { seccion: SeccionLegal; numero: number; refTitulo: (r: ComponentRef<typeof Text> | null) => void }) {
  return (
    <>
      <View style={est.seccionCabeza}>
        <Numero n={numero} />
        <Text ref={refTitulo} style={est.seccionTitulo} accessibilityRole="header" accessibilityLabel={`${numero}. ${sec.titulo}`}>{sec.titulo}</Text>
        <Deco name={sec.icono} size={20} color={colores.marino} />
      </View>
      <Tarjeta estilo={{ gap: espacio.l }}>
        {sec.bloques.map((b, i) => <Bloque key={i} bloque={b} />)}
      </Tarjeta>
    </>
  );
}

function Bloque({ bloque: b }: { bloque: BloqueLegal }) {
  switch (b.tipo) {
    case 'parrafo':
      return <Texto>{b.texto}</Texto>;
    case 'lista':
      return <Lista items={b.items} />;
    case 'datos':
      return (
        <View>
          <Text style={est.subtitulo}>{b.titulo}</Text>
          <View style={est.etiquetas}>
            {b.items.map((x) => <Insignia key={x} texto={x} />)}
          </View>
        </View>
      );
    case 'servicios':
      return (
        <View style={est.servicios}>
          {b.items.map((x, i) => (
            <View key={x.nombre} style={[est.servicio, i > 0 && est.servicioLinea]}>
              <Text style={est.servicioNombre}>{x.nombre}</Text>
              <Text style={est.servicioUso}>{x.uso}</Text>
            </View>
          ))}
        </View>
      );
    case 'pasos':
      return (
        <View>
          <Text style={est.subtitulo}>{b.titulo}</Text>
          <View style={{ gap: espacio.s }}>
            {b.items.map((x, i) => (
              <View key={x} style={est.paso} accessible accessibilityLabel={`Paso ${i + 1} de ${b.items.length}: ${x}`}>
                <Numero n={i + 1} chico />
                <Text style={[est.cuerpo, { flex: 1 }]}>{x}</Text>
              </View>
            ))}
          </View>
        </View>
      );
    case 'nota':
      return (
        <View style={est.nota}>
          <Deco name="information-circle" size={20} color={colores.marino} />
          <Texto estilo={{ flex: 1 }}>{b.texto}</Texto>
        </View>
      );
    case 'cita': {
      const contenido = (
        <View style={est.cita}>
          <Text style={est.citaTexto} selectable>{b.texto}</Text>
          <View style={est.citaFuenteFila}>
            <Text style={est.citaFuente}>{b.destino ? `Leer: ${b.fuente}` : `Referencia: ${b.fuente}`}</Text>
            {b.destino ? <Deco name="arrow-forward" size={14} color={colores.marino} /> : null}
          </View>
        </View>
      );
      if (!b.destino) return contenido;
      const destino = b.destino;
      return (
        <Pressable onPress={() => router.push(destino)} accessibilityRole="link" accessibilityLabel={`${b.texto} Abrir ${b.fuente}.`} style={({ pressed }) => pressed && { opacity: 0.6 }}>
          {contenido}
        </Pressable>
      );
    }
    case 'contacto':
      return (
        <View style={{ gap: espacio.m }}>
          <View style={est.contacto}>
            <View style={est.contactoIcono}>
              <Deco name="people-outline" size={20} color={colores.marino} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={est.servicioNombre}>Secretaría de Informática del CEQ</Text>
              <Text style={est.servicioUso} selectable>{CORREO_CONTACTO}</Text>
            </View>
          </View>
          <Pressable
            onPress={() => Linking.openURL(`mailto:${CORREO_CONTACTO}`).catch(() => {})}
            accessibilityRole="link"
            accessibilityLabel={`Escribir a ${CORREO_CONTACTO}`}
            style={({ pressed }) => [est.botonCorreo, pressed && { opacity: 0.7 }]}
          >
            <Deco name="mail-outline" size={18} color={colores.marino} />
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

function Lista({ items }: { items: ItemLegal[] }) {
  return (
    <View style={{ gap: espacio.m }}>
      {items.map((it, i) => (
        <View key={i} style={est.item}>
          <View style={est.itemMarca} />
          <View style={{ flex: 1 }}>
            {it.titulo ? <Text style={est.itemTitulo}>{it.titulo}</Text> : null}
            <Texto>{it.texto}</Texto>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Texto del documento: el correo de contacto, si aparece, se puede tocar para escribir. */
function Texto({ children: t, estilo }: { children: string; estilo?: object }) {
  const base = [est.cuerpo, estilo];
  const i = t.indexOf(CORREO_CONTACTO);
  if (i < 0) return <Text style={base} selectable>{t}</Text>;
  return (
    <Text style={base} selectable>
      {t.slice(0, i)}
      <Text style={est.correo} accessibilityRole="link" onPress={() => Linking.openURL(`mailto:${CORREO_CONTACTO}`).catch(() => {})}>
        {CORREO_CONTACTO}
      </Text>
      {t.slice(i + CORREO_CONTACTO.length)}
    </Text>
  );
}

const est = crearEstilos(() => ({
  cabecera: { alignItems: 'center', paddingTop: espacio.s, paddingBottom: espacio.l },
  iconoGrande: { width: 64, height: 64, borderRadius: 20, backgroundColor: fondos.marino, alignItems: 'center', justifyContent: 'center', marginBottom: espacio.m },
  titulo: { ...texto.titulo, fontSize: 26, lineHeight: 32, color: colores.texto, textAlign: 'center' },
  fechaFila: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs, marginTop: espacio.xs },
  fecha: { fontFamily: fuentes.regular, fontSize: 13, color: colores.textoSuave },
  intro: { marginTop: espacio.m, marginBottom: espacio.xl },
  etiqueta: { ...texto.etiqueta, color: colores.textoSuave, marginBottom: espacio.s, marginLeft: espacio.xs },
  indiceFila: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, minHeight: 44, paddingVertical: espacio.s },
  indiceLinea: { borderBottomWidth: 0.5, borderBottomColor: fondos.linea },
  indiceTexto: { flex: 1, fontFamily: fuentes.medium, fontSize: 15, color: colores.texto },
  numero: { backgroundColor: fondos.tarjeta, alignItems: 'center', justifyContent: 'center' },
  numeroTexto: { fontFamily: fuentes.bold, fontSize: 14, color: colores.marino },
  seccionCabeza: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, marginBottom: espacio.s, paddingHorizontal: espacio.xs },
  seccionTitulo: { flex: 1, ...texto.subtitulo, fontSize: 19, color: colores.texto },
  cuerpo: { ...texto.cuerpo, fontSize: 15.5, lineHeight: 22, color: colores.texto },
  subtitulo: { fontFamily: fuentes.semibold, fontSize: 14, color: colores.marino, marginBottom: espacio.s },
  etiquetas: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s },
  item: { flexDirection: 'row', gap: espacio.m },
  itemMarca: { width: 3, borderRadius: 2, backgroundColor: colores.marino, opacity: 0.55, marginVertical: 3 },
  itemTitulo: { fontFamily: fuentes.semibold, fontSize: 15.5, color: colores.texto, marginBottom: 2 },
  servicios: { borderRadius: radio.m, backgroundColor: fondos.tarjeta, paddingHorizontal: espacio.m },
  servicio: { paddingVertical: espacio.m },
  servicioLinea: { borderTopWidth: 0.5, borderTopColor: fondos.linea },
  servicioNombre: { fontFamily: fuentes.semibold, fontSize: 15, color: colores.texto },
  servicioUso: { fontFamily: fuentes.regular, fontSize: 14, lineHeight: 20, color: colores.textoSuave, marginTop: 2 },
  paso: { flexDirection: 'row', alignItems: 'center', gap: espacio.m },
  nota: { flexDirection: 'row', gap: espacio.s, padding: espacio.m, borderRadius: radio.m, backgroundColor: fondos.tarjeta },
  cita: { borderLeftWidth: 3, borderLeftColor: colores.marino, paddingLeft: espacio.m, paddingVertical: espacio.xs },
  citaTexto: { ...texto.cuerpo, fontSize: 15.5, lineHeight: 22, fontStyle: 'italic', color: colores.texto },
  citaFuenteFila: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs, marginTop: espacio.xs },
  citaFuente: { fontFamily: fuentes.medium, fontSize: 13, color: colores.marino },
  contacto: { flexDirection: 'row', alignItems: 'center', gap: espacio.m },
  contactoIcono: { width: 40, height: 40, borderRadius: 12, backgroundColor: fondos.tarjeta, alignItems: 'center', justifyContent: 'center' },
  botonCorreo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espacio.s, minHeight: 44, borderRadius: radio.pill, backgroundColor: fondos.tarjeta },
  botonCorreoTexto: { fontFamily: fuentes.semibold, fontSize: 15, color: colores.marino },
  correo: { color: colores.marino, fontFamily: fuentes.semibold, textDecorationLine: 'underline' },
  pie: { fontFamily: fuentes.regular, fontSize: 12, color: colores.textoSuave, textAlign: 'center', marginTop: espacio.xl },
}));
