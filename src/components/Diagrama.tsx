import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Animated, PanResponder, Pressable, ScrollView, Text, useWindowDimensions, View, type LayoutChangeEvent, type TextStyle } from 'react-native';
import { useTema } from '../context/TemaProvider';
import type { Malla } from '../datos/academico';
import { ALTO_PUNTA, armarDiagrama, cadenaDe, type CajaDiagrama, type LineaDiagrama } from '../lib/diagrama';
import { ZONA_HORIZONTAL } from '../lib/deslizar-pestanas';
import { requisitosFaltantes } from '../lib/progreso';
import { colores, coloresEstado, crearEstilos, espacio, fondos, fuentes, radio } from '../tema';
import type { EstadoVisual } from './academico';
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
 * Lienzo con todas las materias de la carrera y sus correlativas. Se arrastra
 * con un dedo y se acerca o aleja con pellizco (o con los botones + y −).
 * Al tocar una materia se resaltan las líneas de lo que necesita y de lo que
 * abre; el resto se atenúa. Abajo, una ventanita lo explica en palabras.
 */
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

  const estadoDe = (id: string): EstadoVisual => {
    const e = malla.estados.get(id)?.estado ?? 'pendiente';
    if (e !== 'pendiente') return e;
    return requisitosFaltantes(id, malla.prerrequisitos, malla.estados).length ? 'bloqueada' : 'pendiente';
  };

  const [elegida, setElegida] = useState<string | null>(null);
  const elegidaRef = useRef<string | null>(null);
  elegidaRef.current = elegida;
  const cadena = useMemo(() => (elegida ? cadenaDe(elegida, relaciones) : null), [elegida, relaciones]);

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
    // Que el lienzo no se pierda de vista: si es más chico que el marco, queda centrado.
    const nx = ancho + 2 * MARGEN <= vista.current.w ? (vista.current.w - ancho) / 2 : limitar(x, vista.current.w - ancho - MARGEN, MARGEN);
    const ny = alto + 2 * MARGEN <= vista.current.h ? (vista.current.h - alto) / 2 : limitar(y, vista.current.h - alto - MARGEN, MARGEN);
    pos.current = { x: nx, y: ny, s };
    tx.setValue(nx);
    ty.setValue(ny);
    esc.setValue(s);
  };
  /** Escala en que entra todo el ancho de la carrera. */
  const escalaAjustada = () => limitar((vista.current.w - 2 * MARGEN) / medidas.current.ancho, MIN_ESCALA, MAX_ESCALA);
  const ajustar = () => poner(MARGEN, MARGEN, escalaAjustada());
  /** Escala en que entra la carrera completa (ancho y alto): para ver todo de un vistazo. */
  const ajustarTodo = () => {
    const entra = Math.min((vista.current.w - 2 * MARGEN) / medidas.current.ancho, (vista.current.h - 2 * MARGEN) / medidas.current.alto);
    const s = limitar(entra, MIN_ESCALA_TODO, MAX_ESCALA);
    // Si no entra todo en pantalla con una escala legible, acerca a lo que estás cursando (o a la materia elegida).
    const foco = elegidaRef.current ? diagrama.cajas.find((k) => k.id === elegidaRef.current) : diagrama.cajas.find((k) => estadoDe(k.id) === 'cursando');
    if (entra < MIN_ESCALA_TODO && foco) centrarEn(foco, s);
    else poner(MARGEN, MARGEN, s);
  };
  /** Acerca o aleja alrededor de un punto del marco. */
  const zoomEn = (px: number, py: number, nueva: number) => {
    const { x, y, s } = pos.current;
    const s2 = limitar(nueva, MIN_ESCALA, MAX_ESCALA);
    poner(px - ((px - x) / s) * s2, py - ((py - y) / s) * s2, s2);
  };
  const centrarEn = (c: CajaDiagrama, escala?: number) => {
    const s = escala ?? Math.max(pos.current.s, 0.6);
    poner(vista.current.w / 2 - (c.x + c.w / 2) * s, vista.current.h / 2 - (c.y + c.h / 2) * s, s);
  };

  const gesto = useRef({ inicio: { x: 0, y: 0, s: 1 }, dedos: 0, d0: 0, centro: { x: 0, y: 0 }, maximo: 0, multi: false });
  /** Qué hacer con un toque suelto (siempre la versión más nueva, porque el PanResponder se crea una sola vez). */
  const tocar = useRef((_x: number, _y: number) => {});
  const medir = (despues?: () => void) => marco.current?.measure((_x, _y, w, h, pageX, pageY) => { vista.current = { ...vista.current, x: pageX, y: pageY, w, h }; despues?.(); });
  const respondedor = useRef(
    PanResponder.create({
      // El lienzo se queda con todos los toques: arrastra, pellizca y, si el dedo casi no se movió, elige la materia tocada.
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        medir();
        gesto.current = { inicio: { ...pos.current }, dedos: 0, d0: 0, centro: { x: 0, y: 0 }, maximo: 0, multi: false };
      },
      onPanResponderRelease: (e) => {
        const gs = gesto.current;
        if (gs.multi || gs.maximo > 12) return;
        const { pageX, pageY } = e.nativeEvent;
        medir(() => tocar.current(pageX - vista.current.x, pageY - vista.current.y));
      },
      onPanResponderMove: (e, g) => {
        const t = e.nativeEvent.touches;
        const gs = gesto.current;
        gs.maximo = Math.max(gs.maximo, Math.abs(g.dx), Math.abs(g.dy));
        if (t.length >= 2) gs.multi = true;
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
      // Al abrir o cerrar el panel el marco cambia de alto: se vuelve a centrar la materia elegida para que el lienzo no salte.
      const foco = elegidaRef.current ? diagrama.cajas.find((k) => k.id === elegidaRef.current) : null;
      if (foco) centrarEn(foco, pos.current.s);
      else poner(pos.current.x, pos.current.y, pos.current.s);
    }
  };
  useEffect(() => { if (lista) ajustar(); }, [diagrama.ancho, diagrama.alto]); // eslint-disable-line react-hooks/exhaustive-deps

  const elegir = (c: CajaDiagrama) => {
    if (elegida === c.id) { setElegida(null); return; }
    setElegida(c.id);
    centrarEn(c);
  };

  tocar.current = (x, y) => {
    const { x: ox, y: oy, s } = pos.current;
    const cx = (x - ox) / s;
    const cy = (y - oy) / s;
    const holgura = 6 / s;
    const c = diagrama.cajas.find((k) => cx >= k.x - holgura && cx <= k.x + k.w + holgura && cy >= k.y - holgura && cy <= k.y + k.h + holgura);
    if (c) elegir(c);
    else setElegida(null);
  };

  // --- Dibujo --------------------------------------------------------------
  const enCadena = (id: string) => !cadena || cadena.todas.has(id);
  const lineasOrdenadas = useMemo(() => {
    const resaltada = (l: LineaDiagrama) => !!cadena && cadena.todas.has(l.desde) && cadena.todas.has(l.hacia);
    return diagrama.lineas.map((l) => ({ l, on: resaltada(l) })).sort((a, b) => Number(a.on) - Number(b.on));
  }, [diagrama.lineas, cadena]);

  // --- Ventanita de abajo ------------------------------------------------
  const info = useMemo(() => {
    if (!elegida || !cadena) return null;
    const directos = (campo: 'hacia' | 'desde', otro: 'desde' | 'hacia') => relaciones.filter((l) => l[campo] === elegida).map((l) => ({ id: l[otro], tipo: l.tipo }));
    const nivelDe = (id: string) => cajaDe.get(id)?.nivel ?? 0;
    // Todo lo que hace falta desde el inicio, por nivel.
    const porNivel = new Map<number, string[]>();
    for (const id of cadena.antes) porNivel.set(nivelDe(id), [...(porNivel.get(nivelDe(id)) ?? []), id]);
    const desdeElInicio = [...porNivel.entries()].sort((a, b) => a[0] - b[0]).map(([nivel, ids]) => ({ nivel, ids: ids.sort((x, y) => (nombreDe.get(x) ?? '').localeCompare(nombreDe.get(y) ?? '', 'es')) }));
    const sinAprobar = [...cadena.antes].filter((id) => malla.estados.get(id)?.estado !== 'aprobada').length;
    const abre = directos('desde', 'hacia');
    return { pide: directos('hacia', 'desde'), abre, masAdelante: cadena.despues.size - abre.length, desdeElInicio, total: cadena.antes.size, sinAprobar };
  }, [elegida, cadena, relaciones, cajaDe, nombreDe, malla.estados]);

  const botonZoom = (icono: NombreIcono, etiqueta: string, onPress: () => void) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={etiqueta} hitSlop={6} style={({ pressed }) => [est.zoomBoton, pressed && { opacity: 0.6 }]}>
      <Ionicons name={icono} size={20} color={colores.marino} />
    </Pressable>
  );

  const { height: altoPantalla } = useWindowDimensions();
  /** Alto fijo de la ficha: el lienzo no cambia de tamaño ni salta al elegir una materia. */
  const altoPanel = limitar(Math.round(altoPantalla * 0.3), 130, 260);
  const centro = () => ({ x: vista.current.w / 2, y: vista.current.h / 2 });
  const tinta = colores.marino;
  const gris = colores.textoTenue;

  return (
    <View style={{ flex: 1, gap: espacio.s }}>
      <View style={est.area}>
      <View ref={marco} onLayout={alMedir} style={est.marco} {...ZONA_HORIZONTAL} {...respondedor.panHandlers}>
        <Animated.View
          style={[est.lienzo, { width: diagrama.ancho, height: diagrama.alto, opacity: lista ? 1 : 0, transform: [{ translateX: tx }, { translateY: ty }, { scale: esc }] }]}
        >
          {lineasOrdenadas.map(({ l, on }, i) => (
            <Linea key={`${l.desde}>${l.hacia}`} l={l} color={on ? tinta : gris} grosor={on ? 3 : 1.4} opacidad={cadena && !on ? 0.6 : 1} />
          ))}
          {diagrama.niveles.map((n) => (
            <View key={n.nivel} style={[est.nivel, { top: n.y + 13 }]} pointerEvents="none">
              <Text style={est.nivelTexto}>{n.nivel}</Text>
            </View>
          ))}
          {diagrama.cajas.map((c) => {
            const estado = estadoDe(c.id);
            const apagada = !enCadena(c.id);
            const foco = c.id === elegida;
            const ce = coloresEstado[estado];
            const aprobada = estado === 'aprobada';
            const texto: TextStyle = { color: aprobada ? colores.blanco : estado === 'pendiente' ? colores.texto : ce.texto };
            return (
              <View
                key={c.id}
                pointerEvents="none"
                accessible
                accessibilityActions={[{ name: 'activate' }]}
                onAccessibilityAction={() => elegir(c)}
                accessibilityRole="button"
                accessibilityState={{ selected: foco }}
                accessibilityLabel={`${nombreDe.get(c.id) ?? ''}, ${NOMBRES[estado]}, ${c.nivel}º nivel`}
                style={[
                  est.caja,
                  { left: c.x, top: c.y, width: c.w, height: c.h, opacity: apagada ? 0.28 : 1 },
                  aprobada && { backgroundColor: fondos.marino },
                  estado === 'firmada' && { backgroundColor: fondos.superficieBlanca, borderWidth: 3, borderColor: ce.borde },
                  estado === 'cursando' && { backgroundColor: ce.fondo, borderWidth: 2.5, borderColor: ce.borde },
                  estado === 'pendiente' && { backgroundColor: fondos.superficieBlanca, borderWidth: 2.5, borderColor: colores.marino, borderStyle: 'dashed' },
                  estado === 'bloqueada' && { backgroundColor: fondos.grisFondo },
                  foco && { borderWidth: 4, borderStyle: 'solid', borderColor: colores.marino, backgroundColor: fondos.superficieBlanca },
                ]}
              >
                {c.optativa && <Text style={est.etiquetaOpt} pointerEvents="none">Optativa</Text>}
                <Ionicons name={ICONOS[estado]} size={17} color={aprobada && !foco ? colores.blanco : estado === 'bloqueada' && !foco ? colores.textoTenue : colores.marino} style={{ marginRight: 6 }} />
                <Text style={[est.cajaTexto, foco ? { color: colores.texto } : texto, estado === 'bloqueada' && !foco && { color: colores.textoTenue }]} numberOfLines={3}>
                  {nombreDe.get(c.id)}
                </Text>
              </View>
            );
          })}
        </Animated.View>
      </View>
        {/* Los botones están fuera del lienzo que responde a los dedos, así el dedo del celular los toca sin que el lienzo se los robe. */}
        <View style={est.zoom} pointerEvents="box-none">
          {botonZoom('add', 'Acercar', () => zoomEn(centro().x, centro().y, pos.current.s * 1.35))}
          {botonZoom('remove', 'Alejar', () => zoomEn(centro().x, centro().y, pos.current.s / 1.35))}
          {botonZoom('scan-outline', 'Ver toda la carrera', ajustarTodo)}
          {onAyuda && botonZoom('help-outline', 'Cómo se usa el diagrama', onAyuda)}
        </View>
      </View>

      <View style={est.leyenda}>
        {(['aprobada', 'firmada', 'pendiente', 'bloqueada'] as const).map((e) => (
          <View key={e} style={est.leyendaItem}>
            <Ionicons name={ICONOS[e]} size={13} color={e === 'bloqueada' ? colores.textoTenue : colores.marino} />
            <Text style={est.leyendaTexto}>{NOMBRES[e]}</Text>
          </View>
        ))}
      </View>

      <View style={[est.panel, { height: altoPanel }]}>
        {elegida && info ? (
          <>
            <View style={est.panelCabecera}>
              <View style={{ flex: 1 }}>
                <Text style={est.panelTitulo} numberOfLines={2}>{nombreDe.get(elegida)}</Text>
                <Text style={est.panelSub}>{cajaDe.get(elegida)?.nivel}º nivel · {NOMBRES[estadoDe(elegida)]}</Text>
              </View>
              <Boton texto="Abrir" compacto onPress={() => onAbrir(elegida)} />
            </View>
          <ScrollView key={elegida} style={{ flex: 1 }} showsVerticalScrollIndicator nestedScrollEnabled {...ZONA_HORIZONTAL}>
            <Text style={est.seccion}>Para cursarla necesitás</Text>
            {diagrama.sinLineas.has(elegida) && <Text style={est.panelSub}>Pide muchas materias, por eso en el diagrama no se dibujan sus líneas.</Text>}
            {(diagrama.noDibujadas.get(elegida) ?? 0) > 0 && (
              <Text style={est.panelSub}>{diagrama.noDibujadas.get(elegida)} {diagrama.noDibujadas.get(elegida) === 1 ? 'correlativa no se dibuja' : 'correlativas no se dibujan'} porque {diagrama.noDibujadas.get(elegida) === 1 ? 'está' : 'están'} más abajo en el diagrama. Están en la lista de abajo.</Text>
            )}
            {info.total === 0 ? (
              <Text style={est.panelTexto}>Nada: no tiene correlativas de otras materias.</Text>
            ) : (
              <>
                <Text style={est.panelTexto}>
                  {info.total} {info.total === 1 ? 'materia' : 'materias'} desde el inicio de la carrera{info.sinAprobar ? `. Te ${info.sinAprobar === 1 ? 'falta' : 'faltan'} ${info.sinAprobar} sin aprobar.` : '. Ya las aprobaste todas.'}
                </Text>
                {info.desdeElInicio.map((g) => (
                  <View key={g.nivel} style={{ marginTop: 6 }}>
                    <Text style={est.panelSub}>{g.nivel}º nivel</Text>
                    {g.ids.map((id) => {
                      const e = estadoDe(id);
                      return (
                        <View key={id} style={est.requisito}>
                          <Ionicons name={ICONOS[e]} size={15} color={e === 'bloqueada' ? colores.textoTenue : colores.marino} />
                          <Text style={[est.panelTexto, { flex: 1 }]}>{nombreDe.get(id)}</Text>
                          <Text style={est.requisitoEstado}>{NOMBRES[e]}</Text>
                        </View>
                      );
                    })}
                  </View>
                ))}
              </>
            )}

            <Text style={est.seccion}>Te habilita</Text>
            <Text style={est.panelTexto}>
              {info.abre.length ? info.abre.map((p) => nombreDe.get(p.id)).join(', ') : 'Ninguna materia.'}
              {info.masAdelante > 0 ? ` Más adelante, abre ${info.masAdelante} ${info.masAdelante === 1 ? 'materia más' : 'materias más'}.` : ''}
            </Text>
          </ScrollView>
          </>
        ) : (
          <Text style={est.panelTexto}>Tocá una materia para ver todo lo que necesitás desde el inicio y qué te habilita. Arrastrá para moverte y pellizcá para acercar.</Text>
        )}
      </View>
    </View>
  );
}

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
  area: { flex: 1, minHeight: 200 },
  marco: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, userSelect: 'none', backgroundColor: fondos.superficieBlanca, borderRadius: radio.xl, overflow: 'hidden' },
  lienzo: { position: 'absolute', left: 0, top: 0, transformOrigin: '0% 0%' },
  nivel: { position: 'absolute', left: 10, width: 34, height: 34, borderRadius: 17, backgroundColor: fondos.relleno, alignItems: 'center', justifyContent: 'center' },
  nivelTexto: { fontFamily: fuentes.bold, fontSize: 15, color: colores.textoSuave },
  caja: { position: 'absolute', borderRadius: 16, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  cajaTexto: { flexShrink: 1, textAlign: 'center', fontFamily: fuentes.semibold, fontSize: 14.5, lineHeight: 17 },
  zoom: { position: 'absolute', right: espacio.s, bottom: espacio.s, gap: espacio.s },
  zoomBoton: { width: 40, height: 40, borderRadius: 20, backgroundColor: fondos.relleno, alignItems: 'center', justifyContent: 'center' },
  leyenda: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, paddingHorizontal: espacio.xs },
  leyendaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  leyendaTexto: { fontFamily: fuentes.medium, fontSize: 11.5, color: colores.textoSuave },
  panelCabecera: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, paddingBottom: espacio.xs },
  panel: { backgroundColor: fondos.superficieBlanca, borderRadius: radio.xl, paddingHorizontal: espacio.l, paddingVertical: espacio.m, gap: 2 },
  panelTitulo: { fontFamily: fuentes.bold, fontSize: 17, color: colores.texto },
  panelSub: { fontFamily: fuentes.medium, fontSize: 13, color: colores.textoSuave, marginBottom: 4 },
  panelTexto: { fontFamily: fuentes.regular, fontSize: 14, lineHeight: 20, color: colores.texto },
  seccion: { fontFamily: fuentes.bold, fontSize: 13, color: colores.textoSuave, marginTop: espacio.m, marginBottom: 2, textTransform: 'uppercase' },
  etiquetaOpt: { position: 'absolute', top: -15, left: 8, fontSize: 11, fontWeight: '600', color: colores.textoTenue },
  requisito: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, paddingVertical: 2 },
  requisitoEstado: { fontFamily: fuentes.medium, fontSize: 12, color: colores.textoSuave },
}));
