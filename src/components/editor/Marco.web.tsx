import { createElement, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { esMensajeDePrevia, ORIGEN_MENSAJE, type FilaBorrador, type MensajeAPrevia } from '../../lib/editor-previa';
import { colores, espacio, fuentes } from '../../tema';

type DistributiveOmit<T, K extends string> = T extends unknown ? Omit<T, K> : never;

export type Dispositivo = 'telefono' | 'tablet';
/** Tamaño real de la pantalla que se simula (la vista previa se dibuja a este tamaño y se achica para entrar). */
export const TAMANOS: Record<Dispositivo, { ancho: number; alto: number; nombre: string }> = {
  telefono: { ancho: 390, alto: 844, nombre: 'Teléfono' },
  tablet: { ancho: 1024, alto: 720, nombre: 'Tablet' },
};

/** Dónde está la copia de ejemplo de la app (modo demo) que se muestra en el marco. */
const URL_VISTA = `${process.env.EXPO_PUBLIC_URL_VISTA ?? '/vista/'}?editor=1`;

type Props = {
  dispositivo: Dispositivo;
  ancho: number;
  alto: number;
  oscuro: boolean;
  filas: FilaBorrador[];
  /** Pantalla a la que ir (n distingue pedidos repetidos a la misma ruta). */
  ir: { ruta: string; n: number } | null;
  editar: boolean;
  paso: number | null;
  alRuta: (ruta: string) => void;
  alPaso: (paso: number | null) => void;
  alToque: (texto: string, ruta: string) => void;
};

/** La app de ejemplo dentro de un marco de teléfono o tablet, a escala para entrar en el espacio disponible. */
export function Marco({ dispositivo, ancho, alto, oscuro, filas, ir, editar, paso, alRuta, alPaso, alToque }: Props) {
  const { ancho: aw, alto: ah } = TAMANOS[dispositivo];
  const escala = Math.max(0.2, Math.min(1, (ancho - 24) / (aw + 24), (alto - 24) / (ah + 24)));
  const marco = useRef<HTMLIFrameElement | null>(null);
  // Sube cada vez que la vista previa avisa que arrancó (también si se recarga): todo se vuelve a mandar.
  const [cargas, setCargas] = useState(0);
  const listo = cargas > 0;

  const enviar = (m: DistributiveOmit<MensajeAPrevia, 'origen'>) => marco.current?.contentWindow?.postMessage({ origen: ORIGEN_MENSAJE, ...m }, window.location.origin);

  useEffect(() => {
    const alMensaje = (e: MessageEvent) => {
      if (e.source !== marco.current?.contentWindow || e.origin !== window.location.origin || !esMensajeDePrevia(e.data)) return;
      const m = e.data;
      if (m.tipo === 'listo') setCargas((n) => n + 1);
      else if (m.tipo === 'ruta') alRuta(m.ruta);
      else if (m.tipo === 'paso') alPaso(m.paso);
      else if (m.tipo === 'toque') alToque(m.texto, m.ruta);
    };
    window.addEventListener('message', alMensaje);
    return () => window.removeEventListener('message', alMensaje);
  });

  // Cada cambio se manda cuando la vista previa ya avisó que está lista (y de nuevo si se recarga).
  useEffect(() => { if (listo) enviar({ tipo: 'tema', oscuro }); }, [cargas, oscuro]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!listo) return;
    // El borrador va primero y el paso del recorrido después: si se agregó un paso, ya existe cuando se pide verlo.
    const espera = setTimeout(() => {
      enviar({ tipo: 'borrador', filas });
      enviar({ tipo: 'recorrido', paso });
    }, 250);
    return () => clearTimeout(espera);
  }, [cargas, filas]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (listo && ir) enviar({ tipo: 'ir', ruta: ir.ruta }); }, [cargas, ir]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (listo) enviar({ tipo: 'editar', activo: editar }); }, [cargas, editar]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (listo) enviar({ tipo: 'recorrido', paso }); }, [cargas, paso]); // eslint-disable-line react-hooks/exhaustive-deps

  const radioMarco = dispositivo === 'telefono' ? 44 : 28;
  return (
    <View style={{ alignItems: 'center', gap: espacio.s }}>
      <Text style={{ fontFamily: fuentes.semibold, fontSize: 13, color: colores.textoSuave }}>{TAMANOS[dispositivo].nombre}</Text>
      <View style={{ width: (aw + 24) * escala, height: (ah + 24) * escala }}>
        <View style={{ width: aw + 24, height: ah + 24, padding: 12, borderRadius: radioMarco, backgroundColor: '#10202b', transform: [{ scale: escala }], transformOrigin: 'top left' as never }}>
          {createElement('iframe', {
            ref: marco,
            src: URL_VISTA,
            title: `Vista previa en ${TAMANOS[dispositivo].nombre.toLowerCase()}`,
            style: { width: aw, height: ah, border: 0, borderRadius: radioMarco - 12, background: '#fff', display: 'block' },
          })}
        </View>
      </View>
    </View>
  );
}
