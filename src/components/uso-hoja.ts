import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Platform, type ViewProps } from 'react-native';
import { soltarHoja } from '../lib/gesto-hoja';
import { DURACION_LLEGAR } from '../lib/transformacion';
import { useReducido } from './movimiento';

const nativo = Platform.OS !== 'web';
function resorte(valor: Animated.Value, destino: number, velocidad: number) {
  return Animated.spring(valor, {
    toValue: destino, velocity: velocidad, stiffness: 680, damping: 52, mass: 1,
    overshootClamping: true, useNativeDriver: nativo,
  });
}

/** El asa y el título permiten arrastrar sin capturar el scroll del formulario. */
export function useHoja(visible: boolean, centrada: boolean, cerrar: () => void) {
  // Sube recién cuando se sabe cuánto mide: si arrancaba antes, al medirla cambiaba el recorrido y pegaba un salto.
  const reducido = useReducido();
  const progreso = useRef(new Animated.Value(0)).current;
  // Lo de adentro: 1 recogido, 0 en su lugar. Va aparte para que arrastrar la hoja no lo mueva.
  const partes = useRef(new Animated.Value(1)).current;
  const [montado, montar] = useState(visible);
  const [alto, medir] = useState(0);
  const accion = useRef(cerrar);
  accion.current = cerrar;
  const medida = centrada || alto > 0;
  const gesto = useRef({ activo: false, base: 1, listo: false, dy: 0, impulso: 0, turno: 0 });
  useEffect(() => {
    const g = gesto.current;
    g.activo = false;
    g.turno++;
    if (visible) montar(true);
    if (reducido || (!visible && !montado)) {
      progreso.setValue(visible ? 1 : 0);
      partes.setValue(visible ? 0 : 1);
      g.impulso = 0;
      if (!visible) { montar(false); medir(0); }
      return;
    }
    if (!montado || (visible && !medida)) return;
    if (visible) Animated.timing(partes, { toValue: 0, duration: DURACION_LLEGAR, easing: Easing.out(Easing.cubic), useNativeDriver: nativo }).start();
    const anim = resorte(progreso, visible ? 1 : 0, visible ? 0 : g.impulso);
    g.impulso = 0;
    anim.start(({ finished }) => { if (finished && !visible) { montar(false); medir(0); partes.setValue(1); } });
    return () => anim.stop();
  }, [visible, montado, medida, progreso, partes, reducido]);

  const handlers = useMemo(() => {
    const g = gesto.current;
    const mover = () => {
      if (!g.activo || !g.listo) return;
      progreso.setValue(Math.min(1, Math.max(0, g.base - g.dy / alto)));
    };
    const soltar = (vy: number, cancelar: boolean) => {
      if (!g.activo) return;
      g.activo = false;
      const resultado = soltarHoja(g.base - g.dy / alto, alto, vy);
      if (resultado.cerrar && !cancelar) {
        g.impulso = resultado.velocidad;
        accion.current();
      }
      // Si el formulario rechaza el cierre, siempre vuelve a quedar accesible.
      // Si se cerró, el efecto de visibilidad retoma el valor y el impulso.
      resorte(progreso, 1, resultado.cerrar ? 0 : resultado.velocidad).start();
    };
    const tomar = () => {
        const turno = ++g.turno;
        g.activo = true;
        g.listo = false;
        g.base = 1;
        g.dy = 0;
        g.impulso = 0;
        progreso.stopAnimation(valor => {
          if (turno !== g.turno || !g.activo) return;
          g.base = valor;
          g.listo = true;
          mover();
        });
    };
    const habilitado = visible && !centrada && !reducido && alto > 0;
    if (!nativo) {
      // Capturar el puntero permite seguir recibiendo movimientos fuera del asa.
      let id = -1, inicio = 0, ultimo = 0, tiempo = 0, velocidad = 0;
      const web: ViewProps = {
        onPointerDown: e => {
          if (!habilitado || id !== -1 || e.nativeEvent.button !== 0) return;
          const el = e.currentTarget as unknown as HTMLElement;
          if (e.nativeEvent.clientX > el.getBoundingClientRect().right - 48) return;
          id = e.nativeEvent.pointerId;
          el.setPointerCapture(id);
          inicio = ultimo = e.nativeEvent.clientY;
          tiempo = e.timeStamp;
          velocidad = 0;
        },
        onPointerMove: e => {
          if (e.nativeEvent.pointerId !== id) return;
          const y = e.nativeEvent.clientY;
          if (!g.activo && Math.abs(y - inicio) < 6) return;
          if (!g.activo) tomar();
          velocidad = (y - ultimo) / Math.max(1, e.timeStamp - tiempo);
          ultimo = y;
          tiempo = e.timeStamp;
          g.dy = y - inicio;
          mover();
        },
        onPointerUp: e => {
          if (e.nativeEvent.pointerId !== id) return;
          id = -1;
          soltar(e.timeStamp - tiempo > 90 ? 0 : velocidad, false);
        },
        onPointerCancel: () => { id = -1; soltar(0, true); },
      };
      return web;
    }
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, p) => habilitado
        && Math.abs(p.dy) > 6 && Math.abs(p.dy) > Math.abs(p.dx),
      onPanResponderGrant: tomar,
      onPanResponderMove: (_, p) => { g.dy = p.dy; mover(); },
      onPanResponderRelease: (_, p) => soltar(p.vy, false),
      onPanResponderTerminate: () => soltar(0, true),
    }).panHandlers;
  }, [alto, progreso, reducido, visible, centrada]);
  return { montado, progreso, partes, alto, medir, handlers };
}
