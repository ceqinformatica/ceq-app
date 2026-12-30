import { useCallback, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { nombreNivel } from '../components/academico';
import { AnilloProgreso, BarraProgreso } from '../components/graficos';
import { AvisoSinConexion, BarraSuperior, Boton, Cargando, Dato, EstadoVacio, Hoja, Mensaje, Pantalla, s, Seccion, Segmentado, Tarjeta } from '../components/ui';
import { useSesion } from '../context/SesionProvider';
import { borrarResultadoFinal, cargarAplazos, cargarMalla } from '../datos/academico';
import type { ExamenFinalDb } from '../lib/tipos-db';
import { nombreLlamado, nombreSemestre } from '../lib/finales';
import { textoError } from '../lib/errores';
import { usarDatos } from '../datos/usarDatos';
import { esSeminario } from '../lib/progreso';
import { calcularEstadisticas, optativasDeMas, textoFaltanOptativas } from '../lib/estadisticas';
import { colores, crearEstilos, espacio, fondos, fuentes, radio } from '../tema';
import { useTema } from '../context/TemaProvider';
import { useCuenta } from '../components/useCuenta';
import { abrirPantalla, volverA } from '../components/Transformacion';
import { Cambia } from '../components/cambio';

const volver = () => volverA('/carrera');

const UNIDAD: Record<string, string> = { creditos: 'créditos', horas: 'horas' };
/** Promedio siempre con dos decimales: "4,00". */
const prom2 = (n: number | null) => (n == null ? '—' : n.toFixed(2).replace('.', ','));
const numero = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));
const listaNiveles = (ns: number[]) => {
  const t = ns.map((n) => `${n}º`);
  return t.length > 1 ? `${t.slice(0, -1).join(', ')} y ${t[t.length - 1]}` : t[0] ?? '';
};
/** Color de una nota de 1 a 5. */
const colorNota = (n: number | null) => (n == null ? colores.textoTenue : n >= 4 ? colores.verde : n >= 3 ? colores.azul : n >= 2 ? colores.amarillo : colores.rojo);
/** Lo mismo, para fondos con texto blanco encima (en oscuro son más saturados). */
const fondoNota = (n: number | null) => (n == null ? fondos.gris : n >= 4 ? fondos.verde : n >= 3 ? fondos.azul : n >= 2 ? fondos.amarillo : fondos.rojo);

export default function Estadisticas() {
  const miCuenta = useCuenta();
  useTema();
  const { perfil } = useSesion();
  const planId = perfil?.plan_id ?? '';
  const { datos: malla, cargando, error, refrescando, recargar, sinConexion } = usarDatos(() => cargarMalla(planId, perfil?.carrera_id), [planId, perfil?.carrera_id], { cache: `malla:${planId}` });

  const columnas = useRef<ScrollViewInstance>(null);
  // Los promedios se muestran con o sin los aplazos (que valen 1).
  const [conAplazos, setConAplazos] = useState(true);
  const { width } = useWindowDimensions();
  const angosto = width < 480;
  // Lista de aplazos con opción de eliminar: así ninguno queda contando sin poder verse.
  const [verAplazos, setVerAplazos] = useState(false);
  const [aplazos, setAplazos] = useState<ExamenFinalDb[] | null>(null);
  const [aBorrar, setABorrar] = useState<string | null>(null);
  const [borrando, setBorrando] = useState(false);
  const [errorAplazos, setErrorAplazos] = useState<string | null>(null);
  const cargarLista = useCallback(
    () => cargarAplazos().then(setAplazos).catch((x) => setErrorAplazos(textoError(x, 'No se pudieron cargar los aplazos.'))),
    [],
  );
  const abrirAplazos = () => {
    setAplazos(null);
    setABorrar(null);
    setErrorAplazos(null);
    setVerAplazos(true);
    cargarLista();
  };
  const e = useMemo(
    () => (malla ? calcularEstadisticas(malla.materias, malla.grupos, malla.estados, malla.intentos, malla.unidad, malla.finalesPendientes) : null),
    [malla],
  );

  if (cargando && !malla) {
    return <Pantalla><BarraSuperior titulo="Estadísticas" onVolver={volver} /><Cargando texto="Calculando tus estadísticas…" /></Pantalla>;
  }
  if (!malla || !e) {
    return (
      <Pantalla>
        <BarraSuperior titulo="Estadísticas" onVolver={volver} />
        <EstadoVacio icono="cloud-offline-outline" titulo="No pudimos cargar tus datos" texto={error ?? undefined} accion={{ texto: 'Reintentar', onPress: recargar }} />
      </Pantalla>
    );
  }
  if (malla.materias.length === 0) {
    return (
      <Pantalla>
        <BarraSuperior titulo="Estadísticas" onVolver={volver} />
        <EstadoVacio icono="construct-outline" titulo="Malla en preparación" texto="Cuando el CEQ cargue las materias de tu plan vas a ver acá tus estadísticas." />
      </Pantalla>
    );
  }

  const unidad = UNIDAD[e.progreso.unidad];
  const hayAplazos = e.aplazos > 0;
  const verConAplazos = conAplazos && hayAplazos;
  const general = verConAplazos || !hayAplazos ? e.promedio : e.promedioSinAplazos;
  const ponderado = verConAplazos || !hayAplazos ? e.promedioPonderado : e.promedioPonderadoSinAplazos;
  const maxDist = Math.max(1, ...e.distribucion.map((d) => d.cantidad));
  const optFaltan = e.progreso.optativas.reduce((a, o) => a + Math.max(0, o.exigidas - o.aprobadas), 0);
  const textoOptFaltan = textoFaltanOptativas(e.progreso);
  const optDeMas = optativasDeMas(e.progreso);
  // En pantallas angostas los datos van de a dos por fila, así los rótulos no se juntan.
  const anchoDato = angosto ? '50%' : '25%';
  const oblFaltan = e.faltan - optFaltan;
  const optProm = e.optativas ? (verConAplazos ? e.optativas.promedioConAplazos : e.optativas.promedio) : null;

  return (
    <Pantalla refrescando={refrescando} onRefrescar={recargar}>
      <BarraSuperior titulo="Estadísticas" onVolver={volver} />
      <AvisoSinConexion texto={sinConexion && malla ? error : null} />

      {/* Resumen: avance y promedio. En pantallas anchas (tablet) se ponen lado a lado. */}
      <View style={est.grilla}>
        <Tarjeta estilo={est.celda}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.l }}>
            <AnilloProgreso porcentaje={e.progreso.porcentaje} tamano={104} etiqueta="de la carrera" />
            <View style={{ flex: 1, gap: espacio.xs }}>
              <Text style={s.fuerte}>Avance de la carrera</Text>
              <Text style={[s.cuerpo, { color: colores.texto }]}>
                {e.exigidas - e.faltan} de {e.exigidas} materias
                {unidad ? `\n${numero(e.progreso.aprobado)} de ${numero(e.progreso.total)} ${unidad}` : ''}
              </Text>
            </View>
          </View>
        </Tarjeta>
        <Tarjeta variante="marino" estilo={est.celda}>
          <Text style={[s.etiqueta, { color: colores.blanco }]}>Promedio general</Text>
          <Cambia clave={verConAplazos} justo>
          <Text style={est.promedio} accessibilityLabel={`Promedio general ${!hayAplazos ? '' : verConAplazos ? 'con aplazos ' : 'sin aplazos '}${prom2(general)}`}>{prom2(general)}</Text>
          <Text style={[s.filaDetalle, { color: colores.blanco }]}>
            {general == null
              ? hayAplazos && !verConAplazos ? 'No hay notas para este filtro: todas tus notas son aplazos.' : 'Todavía no cargaste notas.'
              : [
                  !hayAplazos ? 'Sin aplazos' : verConAplazos ? `Incluye ${e.aplazos} ${e.aplazos === 1 ? 'aplazo' : 'aplazos'}` : 'No cuenta los aplazos',
                  ponderado != null ? `${prom2(ponderado)} ponderado por ${unidad}` : null,
                ].filter(Boolean).join('\n')}
          </Text>
          </Cambia>
          {e.aplazos > 0 && (
            <View style={{ marginTop: espacio.m }}>
              <Segmentado
                opciones={[{ valor: 'con', texto: 'Con aplazos' }, { valor: 'sin', texto: 'Sin aplazos' }]}
                valor={conAplazos ? 'con' : 'sin'}
                onCambio={(v) => setConAplazos(v === 'con')}
              />
            </View>
          )}
        </Tarjeta>
      </View>

      <Tarjeta>
        <View style={est.datos}>
          <View style={[est.celdaDato, { width: anchoDato }]}><Dato valor={String(e.aprobadas)} etiqueta="Aprobadas" color={colores.verde} estilo={est.dato} /></View>
          <View style={[est.celdaDato, { width: anchoDato }]}><Dato valor={String(e.firmadas)} etiqueta="Firmadas" color={colores.azulHover} estilo={est.dato} /></View>
          <View style={[est.celdaDato, { width: anchoDato }]}><Dato valor={String(e.cursando)} etiqueta="Cursando" color={colores.amarillo} estilo={est.dato} /></View>
          <View style={[est.celdaDato, { width: anchoDato }]}><Dato valor={String(e.faltan)} etiqueta="Faltan" estilo={est.dato} /></View>
        </View>
        <View style={[est.datos, { marginTop: espacio.l }]}>
          <View style={[est.celdaDato, { width: anchoDato }]}><Dato valor={String(e.finalesRendidos)} etiqueta="Intentos registrados" estilo={est.dato} /></View>
          <View style={[est.celdaDato, { width: anchoDato }]}><Dato valor={e.efectividad == null ? '—' : `${e.efectividad}%`} etiqueta="Aprobados (con nota)" estilo={est.dato} /></View>
          <View style={[est.celdaDato, { width: anchoDato }]}><Dato valor={String(e.aplazos)} etiqueta="Aplazos" color={e.aplazos ? colores.rojo : colores.marino} estilo={est.dato} /></View>
          <View style={[est.celdaDato, { width: anchoDato }]}><Dato valor={e.promedioFirma == null ? '—' : `${numero(e.promedioFirma)}%`} etiqueta="Promedio de tus firmas guardadas" estilo={est.dato} /></View>
        </View>
        {optDeMas > 0 && (
          <Text style={[s.filaDetalle, { marginTop: espacio.m }]}>
            {`${e.aprobadas} aprobadas: ${optDeMas === 1 ? '1 optativa de más no cuenta' : `${optDeMas} optativas de más no cuentan`} para tu avance, porque tu plan pide menos.`}
          </Text>
        )}
        <Text style={[s.filaDetalle, { marginTop: espacio.m }]}>
          {e.finalesPendientes
            ? `${e.finalesRendidos} rendidos: ${e.finalesCalificados} con nota y ${e.finalesPendientes} ${e.finalesPendientes === 1 ? 'espera' : 'esperan'} la nota. El porcentaje de aprobados es solo sobre los que tienen nota.`
            : `${e.finalesCalificados} ${e.finalesCalificados === 1 ? 'final calificado' : 'finales calificados'}. El porcentaje de aprobados es sobre esos.`}
          {/* M16: marcar aprobada o cargar solo la nota no crea un intento de final. */}
          {e.aprobadasSinFinal > 0
            ? ` ${e.aprobadasSinFinal === 1 ? '1 materia aprobada no tiene' : `${e.aprobadasSinFinal} materias aprobadas no tienen`} un final aprobado cargado: ${e.aprobadasSinFinal === 1 ? 'cuenta' : 'cuentan'} en tu avance, pero no suma${e.aprobadasSinFinal === 1 ? '' : 'n'} intentos.`
            : ''}
        </Text>
      </Tarjeta>

      {hayAplazos && <Boton texto="Ver mis aplazos" variante="secundario" icono="alert-circle-outline" onPress={abrirAplazos} estilo={{ marginTop: espacio.m }} />}
      <Hoja visible={verAplazos} titulo="Tus aplazos" onCerrar={() => { setVerAplazos(false); recargar(); }}>
        <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>Estos son todos los finales con nota 1 que cuentan en tu promedio. Si cargaste alguno por error, eliminalo acá.</Text>
        {aplazos == null && !errorAplazos && <Text style={s.filaDetalle}>Cargando…</Text>}
        {aplazos != null && !aplazos.some((f) => malla.materias.some((m) => m.id === f.materia_id && !esSeminario(m.nombre))) && <Text style={s.filaDetalle}>No tenés aplazos cargados.</Text>}
        <Mensaje texto={errorAplazos} />
        {(aplazos ?? []).filter((f) => malla.materias.some((m) => m.id === f.materia_id && !esSeminario(m.nombre))).map((f) => {
          const materia = malla.materias.find((m) => m.id === f.materia_id);
          const cuando = [f.periodo ? nombreSemestre(f.periodo) : 'Sin semestre', f.llamado ? nombreLlamado(f.llamado) : null, f.cursada_anterior ? 'De cuando cursaste antes' : null].filter(Boolean).join(' - ');
          return (
            <Tarjeta key={f.id} estilo={{ marginBottom: espacio.s }}>
              <Text style={{ fontFamily: fuentes.semibold, fontSize: 16, color: colores.texto }}>{materia?.nombre ?? 'Materia'}</Text>
              <Text style={[s.filaDetalle, { marginTop: 2 }]}>{cuando}</Text>
              {aBorrar !== f.id ? (
                <Boton texto="Eliminar" variante="peligro" icono="trash-outline" onPress={() => setABorrar(f.id)} estilo={{ marginTop: espacio.s }} />
              ) : (
                <View style={{ marginTop: espacio.s }}>
                  <Mensaje tipo="info" texto="¿Eliminar este aplazo? Dejará de contar en tu promedio. No se puede deshacer." />
                  <Boton
                    texto="Sí, eliminar"
                    variante="peligro"
                    icono="trash-outline"
                    cargando={borrando}
                    onPress={async () => {
                      setBorrando(true);
                      setErrorAplazos(null);
                      try {
                        await borrarResultadoFinal(miCuenta, f.materia_id, f);
                        setABorrar(null);
                        await cargarLista();
                        recargar();
                      } catch (x) {
                        setErrorAplazos(textoError(x, 'No se pudo borrar.'));
                        cargarLista();
                      } finally {
                        setBorrando(false);
                      }
                    }}
                  />
                  <Boton texto="No, conservarlo" variante="fantasma" onPress={() => setABorrar(null)} deshabilitado={borrando} estilo={{ marginTop: espacio.s }} />
                </View>
              )}
            </Tarjeta>
          );
        })}
        <View style={{ height: espacio.l }} />
      </Hoja>

      <Boton texto="Ver cuántos finales me quedan por materia" variante="secundario" icono="school-outline" onPress={() => abrirPantalla('/finales-restantes')} estilo={{ marginTop: espacio.m }} />

      <Seccion>Cuánto te falta</Seccion>
      <Tarjeta variante="celeste">
        {e.faltan === 0 ? (
          <Text style={s.cuerpo}>¡Aprobaste todas las materias de tu plan! Ya podés averiguar el trámite de título.</Text>
        ) : (
          <Text style={s.cuerpo}>
            Te {e.faltan === 1 ? 'falta' : 'faltan'} <Text style={est.fuerte}>{e.faltan} {e.faltan === 1 ? 'materia' : 'materias'}</Text>
            {optFaltan > 0 && textoOptFaltan ? ` (${oblFaltan} ${oblFaltan === 1 ? 'obligatoria' : 'obligatorias'} y ${textoOptFaltan})` : ''}
            {e.nivelesPendientes.length > 0
              ? `. Tenés obligatorias pendientes en ${e.nivelesPendientes.length === 1 ? 'el nivel' : 'los niveles'} ${listaNiveles(e.nivelesPendientes)}.`
              : '.'}
          </Text>
        )}
      </Tarjeta>

      <View style={est.grilla}>
        <View style={est.celda}>
          <Seccion>Tus notas</Seccion>
          <Tarjeta>
            {e.distribucion.every((d) => d.cantidad === 0) ? (
              <Text style={s.filaDetalle}>Cuando cargues notas de materias aprobadas vas a ver cuántas tenés de cada una.</Text>
            ) : (
              [...e.distribucion].reverse().map((d) => (
                <View key={d.nota} style={est.filaBarra} accessibilityLabel={d.nota === 1 ? `${d.cantidad} aplazos` : `${d.cantidad} materias con ${d.nota}`}>
                  <View style={[est.notaChip, { backgroundColor: fondoNota(d.nota) }]}><Text style={est.notaChipTexto}>{d.nota}</Text></View>
                  <View style={{ flex: 1 }}>
                    <BarraProgreso valor={(d.cantidad / maxDist) * 100} color={colorNota(d.nota)} alto={10} />
                  </View>
                  <Text style={est.cantidad}>{d.cantidad}</Text>
                </View>
              ))
            )}
          </Tarjeta>
        </View>

        <View style={est.celda}>
          <Seccion>Evolución por semestre</Seccion>
          <Tarjeta>
            {e.porPeriodo.length === 0 ? (
              <Text style={s.filaDetalle}>
                Para ver tu evolución, cargá los finales en cada materia con su semestre (o importá tu extracto del EALU).
              </Text>
            ) : (
              <>
                {/* Con muchos semestres se desliza de costado; arranca mostrando los más recientes. */}
                <ScrollView
                  ref={columnas}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  onContentSizeChange={() => columnas.current?.scrollToEnd({ animated: false })}
                  contentContainerStyle={est.columnas}
                  accessibilityRole="summary"
                >
                  {e.porPeriodo.map((p) => (
                    <View key={p.periodo} style={est.columna} accessibilityLabel={`${p.etiqueta}: promedio ${prom2(p.promedio)}, ${p.aprobados} aprobados, ${p.aplazos} aplazos`}>
                      <Text style={[est.cantidad, { color: colorNota(p.promedio) }]} numberOfLines={1}>{prom2(p.promedio)}</Text>
                      <View style={est.columnaFondo}>
                        <View style={[est.columnaRelleno, { height: `${((p.promedio ?? 0) / 5) * 100}%`, backgroundColor: fondoNota(p.promedio) }]} />
                      </View>
                      <Text style={est.columnaEtiqueta} numberOfLines={2}>{p.etiqueta}</Text>
                    </View>
                  ))}
                </ScrollView>
                {e.porPeriodo.map((p, i) => (
                  <View key={p.periodo} style={[est.filaPeriodo, i === 0 && { borderTopWidth: 0 }]}>
                    <Text style={[s.filaTitulo, { flex: 1 }]}>{p.etiqueta}</Text>
                    <Text style={s.filaDetalle}>
                      {p.aprobados} {p.aprobados === 1 ? 'aprobado' : 'aprobados'}
                      {p.aplazos ? ` - ${p.aplazos} ${p.aplazos === 1 ? 'aplazo' : 'aplazos'}` : ''} - acumulado {prom2(p.acumulado)}
                    </Text>
                  </View>
                ))}
                {/* Las notas sin semestre cuentan en el promedio pero no se pueden ubicar acá. */}
                {e.finalesSinSemestre > 0 && (
                  <Text style={[s.filaDetalle, { marginTop: espacio.s }]}>
                    {e.finalesSinSemestre === 1 ? '1 nota no tiene semestre cargado' : `${e.finalesSinSemestre} notas no tienen semestre cargado`}: cuentan en tu promedio, pero no aparecen acá. Cargale el semestre desde la materia.
                  </Text>
                )}
              </>
            )}
          </Tarjeta>
        </View>
      </View>

      <Seccion>Por nivel</Seccion>
      <Tarjeta>
        {e.porNivel.map((n, i) => (
          <View key={n.nivel} style={[est.filaNivel, i === 0 && { borderTopWidth: 0, paddingTop: 0 }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={[s.filaTitulo, { color: colores.marino }]}>{nombreNivel(n.nivel)}</Text>
              <Text style={s.filaDetalle}>
                {n.aprobadas}/{n.total} aprobadas{(verConAplazos ? n.promedioConAplazos : n.promedio) != null ? ', promedio ' : ''}
                {(verConAplazos ? n.promedioConAplazos : n.promedio) != null && <Text style={{ fontFamily: fuentes.semibold, color: colorNota(verConAplazos ? n.promedioConAplazos : n.promedio) }}>{prom2(verConAplazos ? n.promedioConAplazos : n.promedio)}</Text>}
              </Text>
            </View>
            <BarraProgreso valor={(n.aprobadas / Math.max(1, n.total)) * 100} color={n.aprobadas === n.total ? colores.verde : colores.marino} />
          </View>
        ))}
        {e.optativas && (
          <View style={[est.filaNivel, e.porNivel.length === 0 && { borderTopWidth: 0, paddingTop: 0 }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={[s.filaTitulo, { color: colores.marino }]}>Optativas</Text>
              <Text style={s.filaDetalle}>
                {e.optativas.total > 0 ? `${e.optativas.aprobadas}/${e.optativas.total} aprobadas` : 'Sin mínimo en tu plan'}
                {optProm != null ? ', promedio ' : ''}
                {optProm != null && <Text style={{ fontFamily: fuentes.semibold, color: colorNota(optProm) }}>{prom2(optProm)}</Text>}
              </Text>
            </View>
            {e.optativas.total > 0 && <BarraProgreso
              valor={e.optativas.total > 0 ? (e.optativas.aprobadas / e.optativas.total) * 100 : 0}
              color={e.optativas.total > 0 && e.optativas.aprobadas >= e.optativas.total ? colores.verde : colores.marino}
            />}
          </View>
        )}
      </Tarjeta>

      <Text style={[s.filaDetalle, { marginTop: espacio.s, marginBottom: espacio.l }]}>
        Con aplazos, el promedio suma todas tus notas de final (escala 1 a 5), también los aplazos, que valen 1; sin aplazos, solo
        las notas con que aprobaste. Lo mismo vale para el ponderado, los niveles y las optativas. Los
        seminarios no llevan nota y no entran. La evolución por semestre solo cuenta los finales cargados con su
        semestre, así que el acumulado puede no coincidir con el promedio general.
      </Text>
      <Boton texto="Ver mi malla" variante="fantasma" icono="grid-outline" onPress={volver} />
    </Pantalla>
  );
}

const est = crearEstilos(() => ({
  // Dos columnas cuando hay lugar (tablet); una sola en el teléfono.
  grilla: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espacio.l },
  celda: { flexGrow: 1, flexBasis: 320, minWidth: 0 },
  promedio: { fontFamily: fuentes.bold, fontSize: 52, lineHeight: 60, color: colores.blanco, letterSpacing: -1 },
  datos: { flexDirection: 'row', flexWrap: 'wrap', rowGap: espacio.l },
  dato: { fontSize: 22, lineHeight: 26 },
  celdaDato: { paddingRight: espacio.s },
  fuerte: { fontFamily: fuentes.semibold, color: colores.marino },
  filaBarra: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, paddingVertical: espacio.xs },
  notaChip: { width: 28, height: 28, borderRadius: radio.s, alignItems: 'center', justifyContent: 'center' },
  notaChipTexto: { fontFamily: fuentes.bold, fontSize: 14, color: colores.blanco },
  cantidad: { fontFamily: fuentes.semibold, fontSize: 14, color: colores.marino, minWidth: 24, textAlign: 'center' },
  columnas: { flexGrow: 1, flexDirection: 'row', alignItems: 'flex-end', gap: espacio.s, marginBottom: espacio.m },
  columna: { width: 56, alignItems: 'center', gap: espacio.xs },
  columnaFondo: { width: '70%', height: 110, borderRadius: radio.s, backgroundColor: fondos.cielo, justifyContent: 'flex-end', overflow: 'hidden' },
  columnaRelleno: { width: '100%', borderRadius: radio.s },
  columnaEtiqueta: { fontFamily: fuentes.medium, fontSize: 11, lineHeight: 14, color: colores.textoSuave, textAlign: 'center' },
  filaPeriodo: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, paddingVertical: espacio.s, borderTopWidth: 1, borderTopColor: colores.lineaSuave, flexWrap: 'wrap' },
  filaNivel: { gap: espacio.xs, paddingTop: espacio.m, marginTop: espacio.xs, borderTopWidth: 1, borderTopColor: colores.lineaSuave },
}));
