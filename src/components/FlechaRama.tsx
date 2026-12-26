import React from 'react';
import { View } from 'react-native';

/**
 * Flecha llena de una rama del Diagrama: hacia arriba, lo que se necesita antes;
 * hacia abajo, lo que habilita. Es más gruesa que las de Ionicons para que se
 * note también con el diagrama alejado. El significado lo dice el texto de al
 * lado o la etiqueta de la caja, así que el lector de pantalla no la lee.
 */
export function FlechaRama({ lado, color, alto }: { lado: 'antes' | 'despues'; color: string; alto: number }) {
  // Medidas enteras, para que la punta y el palo queden bien centrados.
  const palo = Math.round(alto * 0.13) * 2;
  const ancho = Math.round(alto * 0.36) * 2;
  const punta = Math.round(alto * 0.52);
  const cabeza = (
    <View
      style={{
        width: 0, height: 0, borderLeftWidth: ancho / 2, borderRightWidth: ancho / 2, borderLeftColor: 'transparent', borderRightColor: 'transparent',
        ...(lado === 'antes' ? { borderBottomWidth: punta, borderBottomColor: color } : { borderTopWidth: punta, borderTopColor: color }),
      }}
    />
  );
  const cuerpo = <View style={{ width: palo, height: alto - punta, backgroundColor: color }} />;
  return (
    <View style={{ width: ancho, height: alto, alignItems: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {lado === 'antes' ? cabeza : cuerpo}
      {lado === 'antes' ? cuerpo : cabeza}
    </View>
  );
}
