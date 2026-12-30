import { Children, createContext, createRef, useCallback, useContext, useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Pressable, StyleSheet, Text, type PressableProps, type TextProps, type View } from 'react-native';

/**
 * Qué se está tocando. Los botones, filas y tarjetas lo anotan mientras corre su `onPress`; si ahí se
 * abre una pantalla, `abrirPantalla` (components/Transformacion) la hace crecer desde ese lugar.
 */

/** Una vista o un texto ya dibujados: se les puede preguntar dónde están. */
export type Medible = ComponentRef<typeof View>;
export type Toque = {
  /** El nombre que se lee en lo tocado, y su tamaño de letra: sube a ser el título. Vacío si es solo un ícono. */
  texto: string; letra: number;
  /** Dice qué hace ("Cargar puntaje") y no el nombre de lo que se abre. */
  accion: boolean;
  caja: RefObject<Medible | null>; nombre: RefObject<Medible | null>;
};

let actual: Toque | null = null;
/** Lo tocado, solo mientras corre su `onPress`. */
export const toqueActual = () => actual;

/** true adentro de una hoja o una ventana: van por encima de todo, así que nada puede crecer desde ellas. */
export const EnVentana = createContext(false);

/** Donde una tarjeta espera que le digan cuál de sus textos es el nombre. */
const Tocado = createContext<Toque | null>(null);

const ponerNombre = (toque: Toque, texto: string, letra: number, donde: Medible | null) => { anotar(toque, texto, letra); toque.nombre.current = donde; };
const crearToque = (): Toque => ({ texto: '', letra: 16, accion: false, caja: createRef<Medible>(), nombre: createRef<Medible>() });
const anotar = (toque: Toque, texto: string, letra: number, accion = false) => { toque.texto = texto; toque.letra = letra; toque.accion = accion; };
/** Corre `f` dejando anotado de dónde salió. */
function correr(toque: Toque | null, f: () => void) {
  actual = toque && { ...toque };
  try { f(); } finally { actual = null; }
}

/** Para algo que se toca: su nombre y el tamaño de su letra (si es una tarjeta, los pone su `Nombre`). */
export function useToque(texto?: string, letra = 16, accion = false) {
  const enVentana = useContext(EnVentana);
  const [toque] = useState(crearToque);
  useLayoutEffect(() => { if (texto != null) anotar(toque, texto, letra, accion); }, [toque, texto, letra, accion]);
  const tocar = useCallback((f: () => void) => correr(enVentana ? null : toque, f), [enVentana, toque]);
  return { toque, tocar };
}

/** Para que un `Nombre` de adentro se anote en este toque. */
export function ConNombre({ toque, children }: { toque: Toque; children: ReactNode }) {
  return <Tocado.Provider value={toque}>{children}</Tocado.Provider>;
}

/** El texto de unos hijos, si son solo texto. */
const comoTexto = (hijos: ReactNode) => {
  const partes = Children.toArray(hijos);
  return partes.every((p) => typeof p === 'string' || typeof p === 'number') ? partes.join('') : '';
};

/** El nombre de una tarjeta o de una fila que se toca. Afuera de una es un texto común. */
export function Nombre(props: TextProps) {
  const toque = useContext(Tocado);
  const ref = useRef<Medible>(null);
  const texto = comoTexto(props.children);
  const letra = StyleSheet.flatten(props.style)?.fontSize ?? 16;
  useLayoutEffect(() => {
    if (toque) ponerNombre(toque, texto, letra, ref.current);
  }, [toque, texto, letra]);
  return <Text ref={ref} {...props} />;
}

/** Un Pressable común que abre una pantalla: lo que se toca crece hasta ser esa pantalla. */
export function Tocable({ onPress, children, ...resto }: Omit<PressableProps, 'onPress' | 'children'> & { onPress: () => void; children: ReactNode }) {
  const { toque, tocar } = useToque();
  return (
    <Pressable {...resto} ref={toque.caja} onPress={() => tocar(onPress)}>
      <ConNombre toque={toque}>{children}</ConNombre>
    </Pressable>
  );
}
