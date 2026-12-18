import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import * as Haptics from 'expo-haptics';
import { Animated, Keyboard, PanResponder, Platform, Pressable, StyleSheet, Text, TextInput, View, type LayoutChangeEvent, type TextStyle } from 'react-native';
import { useTema } from '../context/TemaProvider';
import type { Malla } from '../datos/academico';
import { ALTO_PUNTA, armarDiagrama, buscarMaterias, cadenaDe, limitesEje, RESERVA_CONTROLES as RESERVA, type CajaDiagrama, type LineaDiagrama } from '../lib/diagrama';
import { ZONA_HORIZONTAL } from '../lib/deslizar-pestanas';
import { aplazosDeLaCursada } from '../lib/finales';
import { efectoDeAprobar, requisitosFaltantes } from '../lib/progreso';
import { colores, coloresEstado, crearEstilos, esquemaActual, espacio, fondos, fuentes, radio, sombras } from '../tema';
import type { EstadoVisual } from './academico';
import { movimientoReducido, vibrar, CURVA_SALIDA } from './movimiento';
import { Boton, type NombreIcono } from './ui';

const MIN_ESCALA = 0.18;
/** Solo para "ver toda la carrera" (las cajas se ven chicas, pero entra todo). */
// Con la carrera entera en una pantalla baja el diagrama queda ilegible: nunca bajamos de esta escala.
const MIN_ESCALA_TODO = 0.2;
const MAX_ESCALA = 1.6;
const MARGEN = 12;

const ICONOS: Record<EstadoVisual, NombreIcono> = {
  aprobada: 'checkmark',
  firmada: 'create-outline',
  cursando: 'time-outline',
  pendiente: 'lock-open-outline',
  bloqueada: 'lock-closed',
};
const NOMBRES: Record<EstadoVisual, string> = {
  aprobada: 'Aprobada',
  firmada: 'Firmada',
  cursando: 'Cursando',
  pendiente: 'Podés cursarla',
  bloqueada: 'Bloqueada',
};

const limitar = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/**
 * Lienzo con todas las materias de la carrera y sus correlativas, que ocupa
 * toda la pantalla disponible. Se arrastra con un dedo y se acerca o aleja con
 * pellizco (o con los botones + y −). Al tocar una materia se marca toda su
 * rama: en celeste lo que necesita desde el inicio y en turquesa lo que abre.
 * Mientras se mantiene apretada, una ventana flotante la explica en palabras;
 * al soltar desaparece y queda el diagrama completo.
 */
const MANTENER_MS = 380;
const MOVIMIENTO_MAXIMO = 10;
/** Un dedo que se movió menos que esto cuenta como toque. */
const MOVIMIENTO_TOQUE = MOVIMIENTO_MAXIMO;

/** Lo que abre una materia, por momento: ya, al firmarla y al aprobarla (solo los grupos con materias). */
function gruposQueAbre(i: { ya: string[]; alFirmar: string[]; alAprobar: string[] }) {
  return [
    { titulo: 'Ya te habilitó', ids: i.ya },
    { titulo: 'Al firmarla podés cursar', ids: i.alFirmar },
    { titulo: 'Al aprobarla podés cursar', ids: i.alAprobar },
  ].filter((g) => g.ids.length > 0);
}

export function Diagrama({ malla, onAbrir, onAyuda }: { malla: Malla; onAbrir: (id: string) => void; onAyuda?: () => void }) {
  useTema();
  // El diseño solo se recalcula si cambian las materias o las correlativas (no cada vez que se vuelve a cargar la malla).
  const firma = useMemo(
    () => malla.materias.map((m) => `${m.id}:${m.semestre}:${m.grupoOptativaId ?? ''}`).join(',') + '|' + malla.prerrequisitos.map((p) => `${p.materiaId}>${p.requiereId}`).join(','),
    [malla.materias, malla.prerrequisitos],
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const diagrama = useMemo(() => armarDiagrama(malla.materias, malla.prerrequisitos), [firma]);
  const cajaDe = useMemo(() => new Map(diagrama.cajas.map((c) => [c.id, c])), [diagrama]);
  // Todas las correlativas del plan (también las que no se dibujan), para la cadena y la ventanita.
  const relaciones = useMemo(() => {
    const existe = new Set(malla.materias.map((m) => m.id));
    return malla.prerrequisitos.filter((p) => existe.has(p.materiaId) && existe.has(p.requiereId)).map((p) => ({ desde: p.requiereId, hacia: p.materiaId, tipo: p.tipo }));
  }, [malla.materias, malla.prerrequisitos]);
  const nombreDe = useMemo(() => new Map(malla.materiasDb.map((m) => [m.id, m.nombre])), [malla.materiasDb]);

  // Con tres aplazos (Art. 62) no se puede decir "Podés cursarla" ni mostrarla firmada: tiene que recursarla (A, auditoría externa).
  const recursar = useMemo(() => {
    const porMateria = new Map<string, NonNullable<Malla['finalesBrutos']>>();
    for (const f of malla.finalesBrutos ?? []) porMateria.set(f.materia_id, [...(porMateria.get(f.materia_id) ?? []), f]);
    return new Set([...porMateria].filter(([id, fs]) => malla.estados.get(id)?.estado !== 'aprobada' && aplazosDeLaCursada(fs).debeRecursar).map(([id]) => id));
  }, [malla.finalesBrutos, malla.estados]);
  /** El estado dicho en palabras, con el aviso de recursar si corresponde. */
  const nombreEstado = (id: string) => (recursar.has(id) ? 'Tenés que recursarla' : NOMBRES[estadoDe(id)]);

  const estadoDe = (id: string): EstadoVisual => {
    const e = malla.estados.get(id)?.estado ?? 'pendiente';
    if (e !== 'pendiente') return e;
    return requisitosFaltantes(id, malla.prerrequisitos, malla.estados).length ? 'bloqueada' : 'pendiente';
  };

  const [elegida, setElegida] = useState<string | null>(null);
  const elegidaRef = useRef<string | null>(null);
  elegidaRef.current = elegida;
  /** Materia que se está manteniendo apretada (muestra la ventana flotante). */
  const [retenida, setRetenida] = useState<string | null>(null);
  /** Dónde estaba el lienzo al abrir la ventana (el lienzo no se mueve mientras está abierta). */
  const [ancla, setAncla] = useState({ x: 0, y: 0, s: 1, w: 0, h: 0 });
  const retenidaRef = useRef<string | null>(null);
  retenidaRef.current = retenida;
  const cadena = useMemo(() => (elegida ? cadenaDe(elegida, relaciones) : null), [elegida, relaciones]);
  /** Buscador por nombre (M19): null = cerrado. */
  const [consulta, setConsulta] = useState<string | null>(null);
  const encontradas = useMemo(
    () => (consulta ? buscarMaterias(consulta, malla.materiasDb.filter((m) => cajaDe.has(m.id))) : []),
    [consulta, malla.materiasDb, cajaDe],
  );

  // --- Mover y acercar -------------------------------------------------
  const tx = useRef(new Animated.Value(0)).current;
  const ty = useRef(new Animated.Value(0)).current;
  const esc = useRef(new Animated.Value(1)).current;
  const pos = useRef({ x: 0, y: 0, s: 1 });
  const vista = useRef({ w: 0, h: 0, x: 0, y: 0 });
  const marco = useRef<ComponentRef<typeof View>>(null);
  const [lista, setLista] = useState(false);

  // El PanResponder se crea una sola vez: lee siempre el diagrama actual desde esta referencia.
  const medidas = useRef({ ancho: diagrama.ancho, alto: diagrama.alto });
  medidas.current = { ancho: diagrama.ancho, alto: diagrama.alto };
  const poner = (x: number, y: number, s: number) => {
    const ancho = medidas.current.ancho * s;
    const alto = medidas.current.alto * s;
    // Que el lienzo no se pierda de vista y que ninguna materia quede para siempre debajo de los
    // controles (M19): su borde puede correrse hasta dejar libre la columna de botones, la barra y la leyenda.
    const [x0, x1] = limitesEje(ancho, vista.current.w, MARGEN, 0, RESERVA.derecha);
    const [y0, y1] = limitesEje(alto, vista.current.h, MARGEN, RESERVA.arriba, RESERVA.abajo);
    const nx = limitar(x, x0, x1);
    const ny = limitar(y, y0, y1);
    pos.current = { x: nx, y: ny, s };
    tx.setValue(nx);
    ty.setValue(ny);
    esc.setValue(s);
  };
  /** Escala en que entra todo el ancho de la carrera. */
  const escalaAjustada = () => limitar((vista.current.w - 2 * MARGEN - RESERVA.derecha) / medidas.current.ancho, MIN_ESCALA, MAX_ESCALA);
  const ajustar = () => poner(MARGEN, RESERVA.arriba, escalaAjustada());
  /** Escala en que entra la carrera completa (ancho y alto): para ver todo de un vistazo. */
  const ajustarTodo = () => {
    const entra = Math.min((vista.current.w - 2 * MARGEN - RESERVA.derecha) / medidas.current.ancho, (vista.current.h - 2 * MARGEN - RESERVA.arriba - RESERVA.abajo) / medidas.current.alto);
    const s = limitar(entra, MIN_ESCALA_TODO, MAX_ESCALA);
    // Si no entra todo en pantalla con una escala legible, acerca a lo que estás cursando (o a la materia elegida).
    const foco = elegidaRef.current ? diagrama.cajas.find((k) => k.id === elegidaRef.current) : diagrama.cajas.find((k) => estadoDe(k.id) === 'cursando');
    if (entra < MIN_ESCALA_TODO && foco) centrarEn(foco, s);
    else poner(MARGEN, RESERVA.arriba, s);
  };
  /** Acerca o aleja alrededor de un punto del marco. */
  const zoomEn = (px: number, py: number, nueva: number) => {
    const { x, y, s } = pos.current;
    const s2 = limitar(nueva, MIN_ESCALA, MAX_ESCALA);
    poner(px - ((px - x) / s) * s2, py - ((py - y) / s) * s2, s2);
  };
  /** Centra la materia en el espacio que dejan libre los controles. */
  const centrarEn = (c: CajaDiagrama, escala?: number) => {
    const s = escala ?? Math.max(pos.current.s, 0.6);
    const cx = (vista.current.w - RESERVA.derecha) / 2;
    const cy = (RESERVA.arriba + vista.current.h - RESERVA.abajo) / 2;
    poner(cx - (c.x + c.w / 2) * s, cy - (c.y + c.h / 2) * s, s);
  };
  /** Acercar y alejar con los botones: si hay una materia elegida, queda a la vista (M19). */
  const zoomBoton = (factor: number) => {
    const c = elegidaRef.current ? cajaDe.get(elegidaRef.current) : null;
    if (c) centrarEn(c, limitar(pos.current.s * factor, MIN_ESCALA, MAX_ESCALA));
    else zoomEn(centro().x, centro().y, pos.current.s * factor);
  };

  const gesto = useRef({ inicio: { x: 0, y: 0, s: 1 }, dedos: 0, d0: 0, centro: { x: 0, y: 0 }, maximo: 0, multi: false, dedosApoyados: 1, px: 0, py: 0, espera: null as ReturnType<typeof setTimeout> | null });
  /** Qué hacer con un toque suelto (siempre la versión más nueva, porque el PanResponder se crea una sola vez). */
  const tocar = useRef((_x: number, _y: number) => {});
  /** Qué hacer cuando el dedo lleva un rato quieto sobre el lienzo (siempre la versión más nueva). */
  const mantener = useRef((_x: number, _y: number) => {});
  const cancelarEspera = () => { const g = gesto.current; if (g.espera) { clearTimeout(g.espera); g.espera = null; } };
  const medir = (despues?: () => void) => {
    // En la web (modo demo) el marco está dentro de un paginador desplazado: ahí `measure` da una posición corrida, así que se pide al navegador.
    const el = marco.current as unknown as { getBoundingClientRect?: () => { left: number; top: number } } | null;
    if (el?.getBoundingClientRect) {
      const r = el.getBoundingClientRect();
      vista.current = { ...vista.current, x: r.left, y: r.top };
      despues?.();
      return;
    }
    marco.current?.measure((_x, _y, w, h, pageX, pageY) => { vista.current = { ...vista.current, x: pageX, y: pageY, w, h }; despues?.(); });
  };
  const respondedor = useRef(
    PanResponder.create({
      // El lienzo se queda con todos los toques: arrastra, pellizca y, si el dedo casi no se movió, elige la materia tocada.
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        medir();
        cancelarEspera();
        if (retenidaRef.current) setRetenida(null);
        const { pageX, pageY } = e.nativeEvent;
        gesto.current = { inicio: { ...pos.current }, dedos: 0, d0: 0, centro: { x: 0, y: 0 }, maximo: 0, multi: false, dedosApoyados: 1, px: pageX, py: pageY, espera: null };
        // Si el dedo se queda quieto, se muestra la ventana de la materia (sin mover el lienzo).
        gesto.current.espera = setTimeout(() => {
          const gs = gesto.current;
          gs.espera = null;
          if (gs.multi || gs.maximo > MOVIMIENTO_MAXIMO || gs.dedosApoyados > 1) return;
          mantener.current(gs.px - vista.current.x, gs.py - vista.current.y);
        }, MANTENER_MS);
      },
      onPanResponderStart: (e) => { gesto.current.dedosApoyados = e.nativeEvent.touches.length; if (e.nativeEvent.touches.length >= 2) { gesto.current.multi = true; cancelarEspera(); } },
      onPanResponderTerminate: () => { cancelarEspera(); if (retenidaRef.current) setRetenida(null); },
      onPanResponderRelease: (e) => {
        const gs = gesto.current;
        cancelarEspera();
        if (retenidaRef.current) { setRetenida(null); return; }
        if (gs.multi || gs.maximo > MOVIMIENTO_TOQUE) return;
        const { pageX, pageY } = e.nativeEvent;
        medir(() => tocar.current(pageX - vista.current.x, pageY - vista.current.y));
      },
      onPanResponderMove: (e, g) => {
        const t = e.nativeEvent.touches;
        const gs = gesto.current;
        gs.maximo = Math.max(gs.maximo, Math.abs(g.dx), Math.abs(g.dy));
        if (t.length >= 2) gs.multi = true;
        if (gs.multi || gs.maximo > MOVIMIENTO_MAXIMO) cancelarEspera();
        // Con la ventana abierta el dedo solo lee: el lienzo no se mueve.
        if (retenidaRef.current) return;
        if (t.length >= 2) {
          const d = Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
          const cx = (t[0].pageX + t[1].pageX) / 2 - vista.current.x;
          const cy = (t[0].pageY + t[1].pageY) / 2 - vista.current.y;
          if (gs.dedos < 2) {
            gs.dedos = 2;
            gs.d0 = d || 1;
            gs.inicio = { ...pos.current };
            gs.centro = { x: cx, y: cy };
          }
          const s2 = limitar(gs.inicio.s * (d / gs.d0), MIN_ESCALA, MAX_ESCALA);
          const px = (gs.centro.x - gs.inicio.x) / gs.inicio.s;
          const py = (gs.centro.y - gs.inicio.y) / gs.inicio.s;
          poner(cx - px * s2, cy - py * s2, s2);
          return;
        }
        if (gs.dedos >= 2) {
          // Si levantó un dedo, sigue arrastrando desde donde quedó.
          gs.dedos = 1;
          gs.inicio = { ...pos.current };
          gs.centro = { x: g.dx, y: g.dy };
        }
        const ox = gs.dedos === 1 ? gs.centro.x : 0;
        const oy = gs.dedos === 1 ? gs.centro.y : 0;
        poner(gs.inicio.x + g.dx - ox, gs.inicio.y + g.dy - oy, gs.inicio.s);
      },
    }),
  ).current;

  /** Al abrir: acerca a una materia que estás cursando (o que ya podés cursar) para que se lea; si no hay, muestra todo. */
  const inicial = () => {
    const por = (e: EstadoVisual) => diagrama.cajas.find((c) => estadoDe(c.id) === e);
    const c = por('cursando') ?? por('pendiente');
    if (c && escalaAjustada() < 0.4) centrarEn(c, 0.6);
    else ajustar();
  };

  const alMedir = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    const primera = !lista;
    vista.current = { ...vista.current, w: width, h: height };
    medir();
    if (primera) {
      setLista(true);
      inicial();
    } else {
      // Si el marco cambia de tamaño (por ejemplo al girar), se vuelve a centrar la materia elegida para que el lienzo no salte.
      const foco = elegidaRef.current ? diagrama.cajas.find((k) => k.id === elegidaRef.current) : null;
      if (foco) centrarEn(foco, pos.current.s);
      else poner(pos.current.x, pos.current.y, pos.current.s);
    }
  };
  useEffect(() => { if (lista) ajustar(); }, [diagrama.ancho, diagrama.alto]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Desde el buscador: la deja elegida y a la vista, con un tamaño que se lea. */
  const irAEncontrada = (c: CajaDiagrama) => {
    setConsulta(null);
    Keyboard.dismiss();
    setElegida(c.id);
    vibrar('toque');
    centrarEn(c, Math.max(pos.current.s, 0.7));
  };

  const elegir = (c: CajaDiagrama) => {
    if (elegida === c.id) { setElegida(null); return; }
    setElegida(c.id);
    vibrar('toque');
    centrarEn(c);
  };

  const cajaEn = (x: number, y: number) => {
    const { x: ox, y: oy, s } = pos.current;
    const cx = (x - ox) / s;
    const cy = (y - oy) / s;
    const holgura = 6 / s;
    return diagrama.cajas.find((k) => cx >= k.x - holgura && cx <= k.x + k.w + holgura && cy >= k.y - holgura && cy <= k.y + k.h + holgura);
  };
  tocar.current = (x, y) => {
    const c = cajaEn(x, y);
    if (c) elegir(c);
    else setElegida(null);
  };
  mantener.current = (x, y) => {
    const c = cajaEn(x, y);
    if (!c) return;
    setElegida(c.id);
    setAncla({ ...pos.current, w: vista.current.w, h: vista.current.h });
    setRetenida(c.id);
    Haptics.selectionAsync().catch(() => {});
  };
  useEffect(() => () => { const g = gesto.current; if (g.espera) clearTimeout(g.espera); }, []);

  // --- Dibujo --------------------------------------------------------------
  /** Papel de cada materia respecto de la elegida: lo que se necesita antes, lo que se abre después o ninguno. */
  const papelDe = (id: string): 'elegida' | 'antes' | 'despues' | null => {
    if (!cadena) return null;
    if (id === elegida) return 'elegida';
    if (cadena.antes.has(id)) return 'antes';
    if (cadena.despues.has(id)) return 'despues';
    return null;
  };
  const lineasOrdenadas = useMemo(() => {
    const rama = (l: LineaDiagrama): 'antes' | 'despues' | null => {
      if (!cadena || !elegida) return null;
      const ok = (id: string, set: Set<string>) => id === elegida || set.has(id);
      if (ok(l.desde, cadena.antes) && ok(l.hacia, cadena.antes)) return 'antes';
      if (ok(l.desde, cadena.despues) && ok(l.hacia, cadena.despues)) return 'despues';
      return null;
    };
    return diagrama.lineas.map((l) => ({ l, rama: rama(l) })).sort((a, b) => Number(!!a.rama) - Number(!!b.rama));
  }, [diagrama.lineas, cadena, elegida]);

  // --- Lo que explica la ventana flotante (mientras se mantiene presionada una materia) ---
  const infoDe = (id: string) => {
    const c = cadenaDe(id, relaciones);
    const nivelDe = (x: string) => cajaDe.get(x)?.nivel ?? 0;
    const ordenar = (ids: Iterable<string>) => [...ids].sort((x, y) => nivelDe(x) - nivelDe(y) || (nombreDe.get(x) ?? '').localeCompare(nombreDe.get(y) ?? '', 'es'));
    const pide = ordenar(c.antes);
    const abre = new Set(relaciones.filter((l) => l.desde === id).map((l) => l.hacia));
    // Lo inmediato (qué se puede cursar al aprobarla) va aparte de lo que también pide otras y de la cadena entera.
    const efecto = efectoDeAprobar(id, malla.prerrequisitos, malla.estados);
    return {
      pide,
      sinAprobar: pide.filter((x) => malla.estados.get(x)?.estado !== 'aprobada').length,
      ya: ordenar(efecto.ya.filter((x) => abre.has(x))),
      alFirmar: ordenar(efecto.alFirmar.filter((x) => abre.has(x))),
      alAprobar: ordenar(efecto.alAprobar.filter((x) => abre.has(x))),
      faltanOtras: efecto.faltanOtras.filter((f) => abre.has(f.id)).sort((x, y) => nivelDe(x.id) - nivelDe(y.id)),
      masAdelante: c.despues.size - abre.size,
    };
  };
  const info = useMemo(() => (retenida ? infoDe(retenida) : null), [retenida, relaciones, cajaDe, nombreDe, malla.estados]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Lo mismo que muestra la ventana flotante, dicho en una frase para el lector de pantalla. */
  const resumenAccesible = (id: string) => {
    const i = infoDe(id);
    const nombres = (ids: string[]) => ids.map((x) => nombreDe.get(x)).join(', ');
    const habilita = gruposQueAbre(i).map((g) => `${g.titulo}: ${nombres(g.ids)}.`).join(' ');
    const otras = i.faltanOtras.length ? `También la piden, junto con otras: ${nombres(i.faltanOtras.map((f) => f.id))}.` : '';
    const nada = !habilita && !otras ? 'No habilita ninguna materia.' : '';
    return `${nombreDe.get(id) ?? ''}, ${nombreEstado(id)}. ${i.pide.length ? `Necesitás antes ${i.pide.length} ${i.pide.length === 1 ? 'materia' : 'materias'}, te ${i.sinAprobar === 1 ? 'falta' : 'faltan'} ${i.sinAprobar} sin aprobar: ${nombres(i.pide)}.` : 'No tiene correlativas.'} ${[habilita, otras, nada].filter(Boolean).join(' ')}`;
  };

  const botonZoom = (icono: NombreIcono, etiqueta: string, onPress: () => void) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={etiqueta} hitSlop={6} style={({ pressed }) => [est.zoomBoton, pressed && { opacity: 0.6 }]}>
      <Ionicons name={icono} size={20} color={colores.marino} />
    </Pressable>
  );

  const centro = () => ({ x: (vista.current.w - RESERVA.derecha) / 2, y: (RESERVA.arriba + vista.current.h - RESERVA.abajo) / 2 });
  const gris = colores.textoTenue;
  // Las líneas llevan el mismo color que las cajas llenas en el tema claro (el celeste exacto de la FCQ); en el oscuro, los celestes claros de la tinta para que se vean sobre el fondo.
  const colorRama = esquemaActual() === 'claro' ? { antes: fondos.celesteMarca, despues: fondos.ramaDespues } : { antes: colores.celesteMarca, despues: colores.ramaDespues };

  /** Ventana flotante pegada a la materia que se mantiene presionada, del lado (arriba o abajo) donde hay más lugar. */
  const ventana = () => {
    if (!retenida || !info) return null;
    const c = cajaDe.get(retenida);
    if (!c) return null;
    const { x: ox, y: oy, s, w, h } = ancla;
    const ancho = Math.min(w - 16, 320);
    const cx = (c.x + c.w / 2) * s + ox;
    const arriba = oy + c.y * s;
    const abajo = oy + (c.y + c.h) * s;
    const lugarArriba = arriba - 16;
    const lugarAbajo = h - abajo - 16;
    const encima = lugarArriba > lugarAbajo;
    const disponible = Math.max(120, encima ? lugarArriba : lugarAbajo);
    const left = limitar(cx - ancho / 2, 8, Math.max(8, w - ancho - 8));
    const lugar = encima ? { bottom: Math.max(8, h - arriba + 8), maxHeight: disponible } : { top: Math.max(8, abajo + 8), maxHeight: disponible };
    // Cuántas correlativas entran: el resto del cartel (títulos y lo que habilita) ocupa unos 320 px.
    const MAX = limitar(Math.floor((disponible - 320) / 24), 2, 9);
    const visibles = info.pide.slice(0, MAX);
    return (
      <View pointerEvents="none" style={[est.ventana, { left, width: ancho }, lugar]}>
        <Text style={est.panelTitulo} numberOfLines={2}>{nombreDe.get(retenida)}</Text>
        <Text style={est.panelSub}>{c.nivel}º nivel - {c.optativa ? 'Optativa - ' : ''}{nombreEstado(retenida)}</Text>
        <Text style={[est.seccion, { color: colores.celesteMarca }]}>Necesitás antes</Text>
        {info.pide.length === 0 ? (
          <Text style={est.panelTexto}>Nada: no tiene correlativas.</Text>
        ) : (
          <>
            {visibles.map((id) => {
              const e = estadoDe(id);
              return (
                <View key={id} style={est.requisito}>
                  <Ionicons name={ICONOS[e]} size={14} color={e === 'bloqueada' ? colores.textoTenue : colores.marino} />
                  <Text style={[est.panelTexto, { flex: 1 }]} numberOfLines={1}>{nombreDe.get(id)}</Text>
                  <Text style={est.requisitoEstado}>{cajaDe.get(id)?.nivel}º</Text>
                </View>
              );
            })}
            {info.pide.length > MAX && <Text style={est.panelSub}>y {info.pide.length - MAX} más</Text>}
            <Text style={est.panelSub}>{info.sinAprobar ? `Te ${info.sinAprobar === 1 ? 'falta' : 'faltan'} ${info.sinAprobar} sin aprobar.` : 'Ya las aprobaste todas.'}</Text>
          </>
        )}
        {gruposQueAbre(info).map((g) => (
          <View key={g.titulo}>
            <Text style={[est.seccion, { color: colores.ramaDespues }]}>{g.titulo}</Text>
            <Text style={est.panelTexto} numberOfLines={3}>{`${g.ids.map((id) => nombreDe.get(id)).join(', ')}.`}</Text>
          </View>
        ))}
        {gruposQueAbre(info).length === 0 && (
          <>
            <Text style={[est.seccion, { color: colores.ramaDespues }]}>Lo que habilita</Text>
            <Text style={est.panelTexto}>{info.faltanOtras.length ? 'Ninguna todavía: las que la piden esperan otras materias.' : 'Ninguna materia.'}</Text>
          </>
        )}
        {info.faltanOtras.length > 0 && (
          <Text style={[est.panelSub, { marginTop: 4 }]} numberOfLines={3}>
            {`También la ${info.faltanOtras.length === 1 ? 'pide' : 'piden'}, pero ${info.faltanOtras.length === 1 ? 'espera' : 'esperan'} otras: ${info.faltanOtras.map((f) => `${nombreDe.get(f.id)} (falta ${f.faltan.map((x) => nombreDe.get(x)).join(', ')})`).join('; ')}.`}
          </Text>
        )}
        {info.masAdelante > 0 && <Text style={est.panelSub}>{`Más adelante dependen de esta ${info.masAdelante} más.`}</Text>}
      </View>
    );
  };

  const punto = (color: string, texto: string, estiloPunto?: object) => (
    <View style={est.leyendaItem}>
      <View style={[est.leyendaPunto, { backgroundColor: color }, estiloPunto]} />
      <Text style={est.leyendaTexto}>{texto}</Text>
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <View style={est.area}>
        <View ref={marco} onLayout={alMedir} style={est.marco} {...ZONA_HORIZONTAL} {...respondedor.panHandlers}>
          {/* Hasta que el diagrama queda ubicado, en vez de un lienzo vacío. */}
          {!lista && (
            <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]} pointerEvents="none">
              <Text style={est.panelSub}>Preparando el diagrama…</Text>
            </View>
          )}
          <Animated.View
            style={[est.lienzo, { width: diagrama.ancho, height: diagrama.alto, opacity: lista ? 1 : 0, transform: [{ translateX: tx }, { translateY: ty }, { scale: esc }] }]}
          >
            {lineasOrdenadas.map(({ l, rama }) => (
              <Linea
                key={`${l.desde}>${l.hacia}`}
                l={l}
                color={rama === 'antes' ? colorRama.antes : rama === 'despues' ? colorRama.despues : gris}
                grosor={rama ? 3 : 1.4}
                opacidad={cadena && !rama ? 0.45 : 1}
              />
            ))}
            {diagrama.niveles.map((n) => (
              <View key={n.nivel} style={[est.nivel, { top: n.y + 13 }]} pointerEvents="none">
                <Text style={est.nivelTexto}>{n.nivel}</Text>
              </View>
            ))}
            {diagrama.cajas.map((c) => c.id === elegida ? <ResplandorElegida key={`res-${c.id}`} caja={c} color={colorRama.antes} /> : null)}
            {diagrama.cajas.map((c) => {
              const estado = estadoDe(c.id);
              const papel = papelDe(c.id);
              const apagada = !!cadena && !papel;
              const foco = papel === 'elegida';
              const ce = coloresEstado[estado];
              const aprobada = estado === 'aprobada';
              // Con una materia elegida, cada caja toma el color de su rama (el ícono sigue mostrando su estado).
              const lleno = papel === 'antes' || papel === 'despues' || (!cadena && aprobada);
              const fondoLleno = papel === 'despues' ? fondos.ramaDespues : fondos.celesteMarca;
              const texto: TextStyle = { color: lleno || aprobada ? colores.blanco : estado === 'pendiente' ? colores.texto : ce.texto };
              const confundible = c.optativa && (estado === 'pendiente' || estado === 'bloqueada');
              return (
                <View
                  key={c.id}
                  pointerEvents="none"
                  accessible
                  accessibilityActions={[{ name: 'activate' }, { name: 'correlativas', label: 'Ver sus correlativas' }]}
                  onAccessibilityAction={(ev) => (ev.nativeEvent.actionName === 'correlativas' ? setElegida(c.id) : elegir(c))}
                  accessibilityRole="button"
                  accessibilityState={{ selected: foco }}
                  accessibilityLabel={`${nombreDe.get(c.id) ?? ''}, ${c.optativa ? 'optativa, ' : ''}${nombreEstado(c.id)}, ${c.nivel}º nivel`}
                  style={[
                    est.caja,
                    { left: c.x, top: c.y, width: c.w, height: c.h, opacity: apagada ? 0.28 : 1 },
                    estado === 'aprobada' && { backgroundColor: fondos.celesteMarca },
                    estado === 'firmada' && { backgroundColor: fondos.superficieBlanca, borderWidth: 3, borderColor: ce.borde },
                    estado === 'cursando' && { backgroundColor: ce.fondo, borderWidth: 2.5, borderColor: ce.borde },
                    estado === 'pendiente' && { backgroundColor: fondos.superficieBlanca, borderWidth: 2.5, borderColor: colores.marino, borderStyle: 'dashed' },
                    estado === 'bloqueada' && { backgroundColor: fondos.grisFondo },
                    // Una optativa sin cursar se ve violeta, para no confundirla con una materia obligatoria que te falta.
                    confundible && { backgroundColor: fondos.optativaFondo, borderWidth: 2.5, borderColor: colores.optativa, borderStyle: 'dashed' },
                    lleno && { backgroundColor: fondoLleno, borderWidth: 0 },
                    foco && { borderWidth: 4, borderStyle: 'solid', borderColor: colores.marino, backgroundColor: fondos.superficieBlanca, shadowColor: colorRama.antes, shadowOpacity: 0.55, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 10 },
                  ]}
                >
                  {c.optativa && (
                    <View style={est.chipOpt} pointerEvents="none">
                      <Ionicons name="bookmark" size={10} color={colores.blanco} />
                      <Text style={est.chipOptTexto}>Optativa</Text>
                    </View>
                  )}
                  <Ionicons name={recursar.has(c.id) ? 'refresh' : ICONOS[estado]} size={17} color={(lleno || aprobada) && !foco ? colores.blanco : estado === 'bloqueada' && !foco ? (confundible ? colores.textoSuave : colores.textoTenue) : colores.marino} style={{ marginRight: 6 }} />
                  <Text style={[est.cajaTexto, (lleno || aprobada) && !foco && { fontFamily: fuentes.bold }, foco ? { color: colores.texto } : texto, estado === 'bloqueada' && !foco && !lleno && { color: confundible ? colores.textoSuave : colores.textoTenue }]} numberOfLines={3}>
                    {nombreDe.get(c.id)}
                  </Text>
                </View>
              );
            })}
          </Animated.View>
        </View>

        {/* Leyenda chiquita sobre el lienzo: no ocupa lugar aparte. */}
        {consulta == null && <View style={est.leyenda} pointerEvents="none">
          {cadena ? (
            <>
              {punto(fondos.celesteMarca, 'Necesitás antes')}
              {punto(fondos.ramaDespues, 'Dependen de esta')}
            </>
          ) : (
            <>
              {punto(fondos.celesteMarca, 'Aprobada')}
              {punto(fondos.optativa, 'Optativa')}
              <Ionicons name="hand-left-outline" size={12} color={colores.textoSuave} />
              <Text style={est.leyendaTexto} numberOfLines={1}>Mantené apretada</Text>
            </>
          )}
        </View>}

        {/* Buscar una materia por nombre: la elige y la centra (M19). */}
        {consulta == null ? (
          <View style={est.lupa} pointerEvents="box-none">
            {botonZoom('search', 'Buscar una materia', () => { setRetenida(null); setConsulta(''); })}
          </View>
        ) : (
          <View style={est.buscador} pointerEvents="box-none">
            <View style={est.buscadorCampo}>
              <Ionicons name="search" size={18} color={colores.textoSuave} />
              <TextInput
                autoFocus
                value={consulta}
                onChangeText={setConsulta}
                placeholder="Buscar materia"
                placeholderTextColor={colores.textoTenue}
                accessibilityLabel="Buscar una materia en el diagrama"
                returnKeyType="search"
                onSubmitEditing={() => { const id = encontradas[0]; const c = id ? cajaDe.get(id) : null; if (c) irAEncontrada(c); }}
                style={est.buscadorTexto}
              />
              <Pressable onPress={() => { setConsulta(null); Keyboard.dismiss(); }} accessibilityRole="button" accessibilityLabel="Cerrar el buscador" hitSlop={8}>
                <Ionicons name="close" size={20} color={colores.marino} />
              </Pressable>
            </View>
            {consulta.trim().length > 0 && (
              <View style={est.resultados}>
                {encontradas.length === 0 ? (
                  <Text style={[est.panelSub, { padding: espacio.s }]}>No hay materias con ese nombre en esta carrera.</Text>
                ) : encontradas.map((id) => {
                  const c = cajaDe.get(id);
                  if (!c) return null;
                  return (
                    <Pressable key={id} onPress={() => irAEncontrada(c)} accessibilityRole="button" style={({ pressed }) => [est.resultado, pressed && { opacity: 0.6 }]}>
                      <Ionicons name={ICONOS[estadoDe(id)]} size={16} color={colores.marino} />
                      <Text style={[est.panelTexto, { flex: 1 }]} numberOfLines={1}>{nombreDe.get(id)}</Text>
                      <Text style={est.requisitoEstado}>{c.nivel}º</Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {/* Los botones están fuera del lienzo que responde a los dedos, así el dedo del celular los toca sin que el lienzo se los robe. */}
        <View style={est.zoom} pointerEvents="box-none">
          {botonZoom('add', 'Acercar', () => zoomBoton(1.35))}
          {botonZoom('remove', 'Alejar', () => zoomBoton(1 / 1.35))}
          {botonZoom('scan-outline', 'Ver toda la carrera', ajustarTodo)}
          {onAyuda && botonZoom('help-outline', 'Cómo se usa el diagrama', onAyuda)}
        </View>

        {elegida && !retenida && (
          <View style={est.barra} pointerEvents="box-none">
            <View style={{ flex: 1 }} accessible accessibilityLabel={resumenAccesible(elegida)}>
              <Text style={est.panelTitulo} numberOfLines={1}>{nombreDe.get(elegida)}</Text>
              <Text style={[est.panelSub, recursar.has(elegida) && { color: colores.rojo }]} numberOfLines={1}>{cajaDe.get(elegida)?.nivel}º nivel - {nombreEstado(elegida)}</Text>
            </View>
            <Boton texto="Abrir" compacto onPress={() => onAbrir(elegida)} />
            <Pressable onPress={() => setElegida(null)} accessibilityRole="button" accessibilityLabel="Quitar la selección" hitSlop={8} style={({ pressed }) => [est.zoomBoton, pressed && { opacity: 0.6 }]}>
              <Ionicons name="close" size={18} color={colores.marino} />
            </Pressable>
          </View>
        )}

        {ventana()}
      </View>
    </View>
  );
}

/**
 * Efecto de "materia elegida": un resplandor suave que aparece con rebote y un aro que se expande
 * y se desvanece, una y otra vez, detrás de la caja. Con "reducir movimiento" queda el resplandor fijo.
 */
const ResplandorElegida = React.memo(function ResplandorElegida({ caja, color }: { caja: CajaDiagrama; color: string }) {
  const entrada = useRef(new Animated.Value(0)).current;
  const aro = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (movimientoReducido()) { entrada.setValue(1); return; }
    const resorte = Animated.spring(entrada, { toValue: 1, friction: 5, tension: 120, useNativeDriver: Platform.OS !== 'web' });
    resorte.start();
    const bucle = Animated.loop(Animated.sequence([
      Animated.timing(aro, { toValue: 1, duration: 1500, easing: CURVA_SALIDA, useNativeDriver: Platform.OS !== 'web' }),
      Animated.delay(350),
      Animated.timing(aro, { toValue: 0, duration: 0, useNativeDriver: Platform.OS !== 'web' }),
    ]));
    bucle.start();
    return () => { resorte.stop(); bucle.stop(); };
  }, [entrada, aro]);
  const base = { position: 'absolute' as const, left: caja.x - 8, top: caja.y - 8, width: caja.w + 16, height: caja.h + 16, borderRadius: 24 };
  return (
    <>
      <Animated.View
        pointerEvents="none"
        style={[base, { backgroundColor: color, opacity: entrada.interpolate({ inputRange: [0, 1], outputRange: [0, 0.28] }), transform: [{ scale: entrada.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }]}
      />
      <Animated.View
        pointerEvents="none"
        style={[base, { borderWidth: 3, borderColor: color, opacity: aro.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }), transform: [{ scale: aro.interpolate({ inputRange: [0, 1], outputRange: [1, 1.28] }) }] }]}
      />
    </>
  );
});

/** Una línea del diagrama hecha con vistas finitas (sin dibujar un bitmap enorme): tramos y punta de flecha. */
const Linea = React.memo(function Linea({ l, color, grosor, opacidad }: { l: LineaDiagrama; color: string; grosor: number; opacidad: number }) {
  const [px, py] = l.punta;
  return (
    <>
      {l.tramos.map((t, i) => (
        <View
          key={i}
          pointerEvents="none"
          style={{
            position: 'absolute', backgroundColor: color, opacity: opacidad,
            left: t.horizontal ? t.x : t.x - grosor / 2, top: t.horizontal ? t.y - grosor / 2 : t.y,
            width: t.horizontal ? t.largo : grosor, height: t.horizontal ? grosor : t.largo,
          }}
        />
      ))}
      {/* Donde dos líneas se cruzan, la horizontal se corta un momento y la vertical sigue de largo. */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute', left: px - 6, top: py - ALTO_PUNTA, width: 0, height: 0, opacity: opacidad,
          borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: ALTO_PUNTA, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: color,
        }}
      />
    </>
  );
});

const est = crearEstilos(() => ({
  area: { flex: 1, minHeight: 200, overflow: 'hidden', borderRadius: radio.xl },
  ventana: { position: 'absolute', backgroundColor: fondos.superficieBlanca, borderRadius: radio.l, paddingHorizontal: espacio.m, paddingVertical: espacio.s, overflow: 'hidden', ...sombras.fuerte },
  barra: { position: 'absolute', left: espacio.s, right: espacio.s + 40 + espacio.s, bottom: espacio.s, flexDirection: 'row', alignItems: 'center', gap: espacio.s, backgroundColor: fondos.superficieBlanca, borderRadius: radio.l, paddingHorizontal: espacio.m, paddingVertical: espacio.s, ...sombras.media },
  leyendaPunto: { width: 10, height: 10, borderRadius: 5 },
  chipOpt: { position: 'absolute', top: -10, left: 8, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: fondos.optativa, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  chipOptTexto: { fontFamily: fuentes.bold, fontSize: 10.5, color: colores.blanco },
  marco: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, userSelect: 'none', backgroundColor: fondos.superficieBlanca, borderRadius: radio.xl, overflow: 'hidden' },
  lienzo: { position: 'absolute', left: 0, top: 0, transformOrigin: '0% 0%' },
  nivel: { position: 'absolute', left: 10, width: 34, height: 34, borderRadius: 17, backgroundColor: fondos.relleno, alignItems: 'center', justifyContent: 'center' },
  nivelTexto: { fontFamily: fuentes.bold, fontSize: 15, color: colores.textoSuave },
  caja: { position: 'absolute', borderRadius: 16, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  cajaTexto: { flexShrink: 1, textAlign: 'center', fontFamily: fuentes.semibold, fontSize: 14.5, lineHeight: 17 },
  zoom: { position: 'absolute', right: espacio.s, bottom: espacio.s, gap: espacio.s },
  lupa: { position: 'absolute', right: espacio.s, top: espacio.s },
  buscador: { position: 'absolute', left: espacio.s, right: espacio.s, top: espacio.s, gap: espacio.xs },
  buscadorCampo: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, backgroundColor: fondos.superficieBlanca, borderRadius: radio.l, paddingHorizontal: espacio.m, minHeight: 44, ...sombras.media },
  buscadorTexto: { flex: 1, fontFamily: fuentes.medium, fontSize: 16, color: colores.texto, paddingVertical: espacio.s },
  resultados: { backgroundColor: fondos.superficieBlanca, borderRadius: radio.l, paddingVertical: espacio.xs, ...sombras.media },
  resultado: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, paddingHorizontal: espacio.m, paddingVertical: espacio.s, minHeight: 44 },
  zoomBoton: { width: 40, height: 40, borderRadius: 20, backgroundColor: fondos.relleno, alignItems: 'center', justifyContent: 'center' },
  leyenda: { position: 'absolute', left: espacio.s, top: espacio.s, flexDirection: 'row', alignItems: 'center', gap: espacio.s, backgroundColor: fondos.fondo, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  leyendaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  leyendaTexto: { fontFamily: fuentes.medium, fontSize: 11.5, color: colores.textoSuave },
  panelTitulo: { fontFamily: fuentes.bold, fontSize: 17, color: colores.texto },
  panelSub: { fontFamily: fuentes.medium, fontSize: 13, color: colores.textoSuave, marginBottom: 4 },
  panelTexto: { fontFamily: fuentes.regular, fontSize: 14, lineHeight: 20, color: colores.texto },
  seccion: { fontFamily: fuentes.bold, fontSize: 13, color: colores.textoSuave, marginTop: espacio.m, marginBottom: 2, textTransform: 'uppercase' },
  requisito: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, paddingVertical: 2 },
  requisitoEstado: { fontFamily: fuentes.medium, fontSize: 12, color: colores.textoSuave },
}));
