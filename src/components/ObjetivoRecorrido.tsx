import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { View } from 'react-native';
import { registrarObjetivo } from '../lib/objetivos-recorrido';

/** Marca un elemento para que el recorrido pueda encerrarlo (no cambia cómo se ve). */
export function ObjetivoRecorrido({ id, children }: { id: string; children: ReactNode }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  useEffect(
    () =>
      registrarObjetivo(
        id,
        () =>
          new Promise((resolver) => {
            const v = ref.current;
            if (!v) return resolver(null);
            v.measureInWindow((x, y, ancho, alto) => resolver({ x, y, ancho, alto }));
          }),
      ),
    [id],
  );
  return (
    <View ref={ref} collapsable={false}>
      {children}
    </View>
  );
}
