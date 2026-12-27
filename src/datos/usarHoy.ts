import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { isoDeFecha } from '../lib/calendario';
import { msHastaManiana } from '../lib/dia-actual';

/**
 * El día de hoy del celular (AAAA-MM-DD). Cambia solo a la medianoche y al volver a la app otro
 * día: la pantalla se vuelve a dibujar y, si está entre las dependencias de usarDatos, recarga.
 */
export function usarHoy(): string {
  const [hoy, setHoy] = useState(() => isoDeFecha(new Date()));
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const mirar = () => {
      if (t) clearTimeout(t);
      const ahora = new Date();
      setHoy(isoDeFecha(ahora));
      // Un segundo de más: el reloj puede disparar apenas antes de las 00:00.
      t = setTimeout(mirar, msHastaManiana(ahora) + 1000);
    };
    mirar();
    // En segundo plano los relojes de la app se frenan: al volver se mira de nuevo.
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') mirar();
    });
    return () => {
      if (t) clearTimeout(t);
      sub.remove();
    };
  }, []);
  return hoy;
}
