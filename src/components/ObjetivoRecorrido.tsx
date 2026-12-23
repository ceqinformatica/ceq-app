import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { useIsFocused } from 'expo-router';
import { View } from 'react-native';
import { registrarObjetivo } from '../lib/objetivos-recorrido';

/** Marca un elemento para que el recorrido pueda encerrarlo (no cambia cómo se ve). */
export function ObjetivoRecorrido({ id, children }: { id: string; children: ReactNode }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  // Las cinco pestañas están montadas a la vez: solo la que se está viendo se ofrece para encerrar.
  const enfocada = useIsFocused();
  useEffect(
    () =>
      !enfocada
        ? undefined
        : registrarObjetivo(
        id,
        () =>
          new Promise((resolver) => {
            const v = ref.current;
            if (!v) return resolver(null);
            v.measureInWindow((x, y, ancho, alto) => resolver({ x, y, ancho, alto }));
          }),
      ),
    [id, enfocada],
  );
  return (
    <View ref={ref} collapsable={false}>
      {children}
    </View>
  );
}
