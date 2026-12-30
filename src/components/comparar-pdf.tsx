import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, FlatList, Image, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colores, espacio, fondos, radio } from '../tema';
import { useDisposicion } from './disposicion';
import type { PaginaVista } from './RecorteOcr';
import { useEntradaFlotante } from './movimiento';
import { Boton, BotonIcono, s } from './ui';

export interface FilaComparada {
  clave: string;
  /** "1.er nivel": título que se muestra cuando cambia. */
  grupo?: string | null;
  titulo: string;
  detalle: string;
  /** Hay algo para revisar en esta fila. */
  marcada?: boolean;
}

const ZOOMS = [1, 1.6, 2.4, 3.4];

/**
 * El PDF original y lo cargado, a la vez: arriba y abajo en el celular, lado
 * a lado en la tablet. Tocar una fila abre su editor. (Pedido de Josie,
 * 30/12/2026: comparar los dos para encontrar errores más rápido.)
 */
export function CompararPdf({ visible, paginas, total, progreso, error, filas, resumen, onFila, onReintentar, onCerrar }: {
  visible: boolean;
  /** null: todavía se está abriendo. */
  paginas: PaginaVista[] | null;
  /** Hojas que tiene el PDF. */
  total: number;
  progreso: string | null;
  error: string | null;
  filas: FilaComparada[];
  /** Lo que la app encontró al comparar sola, si pudo. */
  resumen: string | null;
  onFila: (clave: string) => void;
  onReintentar: () => void;
  onCerrar: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { dosColumnas } = useDisposicion();
  const [n, setN] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [ancho, setAncho] = useState(0);
  const { height } = useWindowDimensions();
  // Sube desde abajo mientras se termina de estirar, como las hojas.
  const { montado, progreso: entrada } = useEntradaFlotante(visible);
  const vertical = useRef<ScrollViewInstance>(null);
  useEffect(() => { if (visible) { setN(0); setZoom(dosColumnas ? 0 : 1); } }, [visible, dosColumnas]);
  const pagina = paginas?.[Math.min(n, paginas.length - 1)];
  const w = ancho * ZOOMS[zoom];
  const ir = (d: number) => {
    setN((v) => Math.max(0, Math.min((paginas?.length ?? 1) - 1, v + d)));
    vertical.current?.scrollTo({ y: 0, animated: false });
  };
  if (!montado) return null;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onCerrar} statusBarTranslucent navigationBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, s.veloFondo, { opacity: entrada }]} />
      <Animated.View style={{ transform: [{ translateY: entrada.interpolate({ inputRange: [0, 1], outputRange: [height, 0], extrapolate: 'clamp' }) }, { scaleX: entrada.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1], extrapolate: 'clamp' }) }], flex: 1, backgroundColor: fondos.fondo, paddingTop: insets.top, paddingBottom: insets.bottom, paddingHorizontal: espacio.l }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: espacio.s }}>
          <BotonIcono icono="chevron-back" etiqueta="Volver" onPress={onCerrar} />
          <Text style={s.barraTitulo} numberOfLines={1} accessibilityRole="header">Comparar con el PDF</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={{ flex: 1, flexDirection: dosColumnas ? 'row' : 'column', gap: espacio.m }}>
          <View style={{ flex: 1 }}>
            {pagina?.imagen ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: espacio.xs }}>
                  <BotonIcono icono="chevron-back" etiqueta="Hoja anterior" plano onPress={() => ir(-1)} deshabilitado={n === 0} />
                  <Text style={[s.filaDetalle, { flex: 1, textAlign: 'center', color: colores.texto }]}>Hoja {n + 1} de {total}</Text>
                  <BotonIcono icono="chevron-forward" etiqueta="Hoja siguiente" plano onPress={() => ir(1)} deshabilitado={n >= paginas!.length - 1} />
                  <BotonIcono icono="remove" etiqueta="Achicar" plano onPress={() => setZoom((z) => Math.max(0, z - 1))} deshabilitado={zoom === 0} />
                  <BotonIcono icono="add" etiqueta="Agrandar" plano onPress={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))} deshabilitado={zoom === ZOOMS.length - 1} />
                </View>
                <View style={{ flex: 1, borderRadius: radio.m, borderWidth: 1, borderColor: colores.linea, backgroundColor: '#FFFFFF', overflow: 'hidden' }} onLayout={(e) => setAncho(e.nativeEvent.layout.width - 2)}>
                  <ScrollView ref={vertical} nestedScrollEnabled>
                    <ScrollView horizontal nestedScrollEnabled>
                      <Image source={{ uri: pagina.imagen }} resizeMode="stretch" style={{ width: w, height: (w * pagina.alto) / pagina.ancho }} accessibilityLabel={`Hoja ${n + 1} del PDF`} />
                    </ScrollView>
                  </ScrollView>
                </View>
                {paginas!.length < total && n === paginas!.length - 1 ? <Text style={[s.filaDetalle, { marginTop: espacio.xs }]}>Acá se ven {paginas!.length} de las {total} hojas. Para las demás, abrí el PDF.</Text> : null}
              </>
            ) : (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: espacio.l }}>
                {error ? (
                  <>
                    <Text style={[s.filaDetalle, { textAlign: 'center', marginBottom: espacio.m }]}>{error}</Text>
                    <Boton texto="Reintentar" icono="refresh" variante="secundario" compacto onPress={onReintentar} />
                  </>
                ) : (
                  <>
                    <ActivityIndicator color={colores.marino} />
                    <Text style={[s.filaDetalle, { textAlign: 'center', marginTop: espacio.m }]}>{progreso ?? 'Abriendo el PDF…'}</Text>
                  </>
                )}
              </View>
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[s.etiqueta, { marginTop: 0 }]}>Lo cargado ({filas.length}). Tocá una fila para corregirla.</Text>
            {resumen ? <Text style={[s.filaDetalle, { marginBottom: espacio.s, color: colores.texto }]}>{resumen}</Text> : null}
            <FlatList
              data={filas}
              keyExtractor={(f) => f.clave}
              initialNumToRender={14}
              contentContainerStyle={{ paddingBottom: espacio.l }}
              renderItem={({ item: f, index: i }) => (
                <View>
                  {f.grupo && f.grupo !== filas[i - 1]?.grupo ? <Text style={[s.etiqueta, { marginTop: i ? espacio.m : 0 }]}>{f.grupo}</Text> : null}
                  <Pressable
                    onPress={() => onFila(f.clave)}
                    accessibilityRole="button"
                    accessibilityLabel={`Editar ${f.titulo}, ${f.detalle}${f.marcada ? '. Para revisar' : ''}`}
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: espacio.s, paddingVertical: espacio.s, paddingHorizontal: espacio.m, marginBottom: 2, borderRadius: radio.s, backgroundColor: fondos.superficieBlanca, opacity: pressed ? 0.6 : 1 })}
                  >
                    {f.marcada ? <Ionicons name="alert-circle" size={16} color={colores.rojo} /> : null}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[s.filaTitulo, { fontSize: 14 }]} numberOfLines={1}>{f.titulo}</Text>
                      <Text style={[s.filaDetalle, { fontSize: 13 }]}>{f.detalle}</Text>
                    </View>
                  </Pressable>
                </View>
              )}
            />
          </View>
        </View>
      </Animated.View>
    </Modal>
  );
}
