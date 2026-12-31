import Ionicons from '@expo/vector-icons/Ionicons';
import { Fragment, useRef, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { claveFinal, cuandoCorto, detalleDelFinal, diaCompleto, etiquetaDelDia, porMateria, textoFechaVieja, textoNivel, type ClaveNivel, type ExamenAgendado, type MesDeFinales } from '../lib/elegir-finales';
import { textoLlamado } from '../lib/horario-finales';
import type { FinalOficial } from '../datos/finales-oficiales';
import { colores, crearEstilos, espacio, fondos, fuentes, radio } from '../tema';
import { FilaTocable } from './FilaTocable';
import { vibrar } from './movimiento';
import { BotonIcono, s, Tarjeta } from './ui';

/** Cómo está un final para vos y qué pasa al tocarlo. */
export interface ManejoDeFinales {
  /** Lo vas a rendir: está en tu agenda. */
  rinde: (f: FinalOficial) => boolean;
  /** Se puede marcar o desmarcar. */
  sePuede: (f: FinalOficial) => boolean;
  alternar: (f: FinalOficial) => void;
}

/** Solo lo que cambia lo que harías. */
const notaDe = (f: FinalOficial) => (f.cambio ? textoFechaVieja(f.cambio) : f.semestre_opuesto ? 'Semestre opuesto' : null);
const SIN_LLAMADOS = 'Ya usaste tus llamados: tenés que volver a cursarla.';

/** Lo que se toca para marcar un final. Los que no son tuyos se leen igual, sin casilla. */
function FilaFinal({ f, manejo, children, estilo }: { f: FinalOficial; manejo: ManejoDeFinales; children: ReactNode; estilo?: ViewStyle }) {
  const rinde = manejo.rinde(f);
  const etiqueta = [f.materia, textoLlamado(f.llamado), diaCompleto(f.fecha), f.hora ? f.hora.slice(0, 5) : 'sin hora confirmada', f.aula, f.tuya && f.sinLlamados ? SIN_LLAMADOS : null, notaDe(f)].filter(Boolean).join(', ');
  if (!manejo.sePuede(f)) return <View accessible accessibilityLabel={rinde ? `${etiqueta}, lo vas a rendir` : etiqueta} style={[est.fila, estilo]}>{children}</View>;
  return (
    <FilaTocable onPress={() => manejo.alternar(f)} accessibilityRole="checkbox" accessibilityLabel={etiqueta} accessibilityState={{ checked: rinde }} estiloContenido={[est.fila, estilo]}>
      {children}
      <View style={[est.casilla, rinde && est.casillaElegida]}>{rinde && <Ionicons name="checkmark" size={16} color={colores.blanco} />}</View>
    </FilaTocable>
  );
}

/** El llamado a la izquierda; el día, la hora y el aula en su columna (debajo, con la letra grande). */
function Llamado({ f, manejo }: { f: FinalOficial; manejo: ManejoDeFinales }) {
  const rinde = manejo.rinde(f);
  const nota = notaDe(f);
  // Con la letra grande o en un celular angosto, la fecha no entra al lado del llamado (80 + 125, más los márgenes y la casilla): va debajo, entera.
  const { width, fontScale } = useWindowDimensions();
  const debajo = 205 * fontScale + 8 > width - 102;
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <View style={debajo ? null : est.renglon}>
        <Text style={[s.filaDetalle, est.llamado]}>{textoLlamado(f.llamado).replace(' ', '\u00a0')}</Text>
        <View style={debajo ? null : { flex: 1 }}>
          <Text style={[est.cuando, rinde && { color: colores.marino }]}>{cuandoCorto(f)}</Text>
          {f.aula ? <Text style={s.filaDetalle}>{f.aula}</Text> : null}
        </View>
      </View>
      {rinde && !manejo.sePuede(f) ? <Text style={[s.filaDetalle, { color: colores.marino }]}>Lo rindo</Text> : null}
      {nota ? <Text style={s.filaDetalle}>{nota}</Text> : null}
    </View>
  );
}

/** Cada materia una sola vez, con sus llamados juntos debajo. Se toca un llamado para marcar que lo vas a rendir, y otra vez para sacarlo. */
export function ListaPorMateria({ finales, manejo }: { finales: FinalOficial[]; manejo: ManejoDeFinales }) {
  return (
    <Tarjeta estilo={est.lista}>
      {porMateria(finales).map((m, i) => {
        const cabecera = (
          <>
            <Text style={s.filaTitulo}>{m.materia}</Text>
            {m.finales[0].tuya && m.finales[0].sinLlamados ? <Text style={s.filaDetalle}>{SIN_LLAMADOS}</Text> : null}
          </>
        );
        return (
          <Fragment key={m.clave}>
            {i > 0 && <View style={est.separador} />}
            {m.finales.length === 1 ? (
              // Un solo llamado: se toca toda la materia.
              <FilaFinal f={m.finales[0]} manejo={manejo}>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  {cabecera}
                  <Llamado f={m.finales[0]} manejo={manejo} />
                </View>
              </FilaFinal>
            ) : (
              <View style={{ paddingVertical: espacio.s }}>
                <View style={est.nombre}>{cabecera}</View>
                {m.finales.map((f) => <FilaFinal key={claveFinal(f)} f={f} manejo={manejo} estilo={est.filaLlamado}><Llamado f={f} manejo={manejo} /></FilaFinal>)}
              </View>
            )}
          </Fragment>
        );
      })}
    </Tarjeta>
  );
}

/** Lo de un día: los finales con su nivel y, si hay, lo que ya tenías en tu agenda. */
export function ListaDelDia({ finales, otros, manejo }: { finales: FinalOficial[]; otros: ExamenAgendado[]; manejo: ManejoDeFinales }) {
  return (
    <Tarjeta estilo={est.lista}>
      {finales.map((f, i) => {
        const rinde = manejo.rinde(f);
        const nivel = f.optativa ? 'Optativa' : f.nivel ? textoNivel(f.nivel) : null;
        return (
          <Fragment key={claveFinal(f)}>
            {i > 0 && <View style={est.separador} />}
            <FilaFinal f={f} manejo={manejo}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.filaTitulo}>{f.materia}</Text>
                <Text style={[s.filaDetalle, rinde && { color: colores.marino }]}>{[nivel, detalleDelFinal(f, rinde && !manejo.sePuede(f))].filter(Boolean).join(' - ')}</Text>
                {f.tuya && f.sinLlamados ? <Text style={s.filaDetalle}>{SIN_LLAMADOS}</Text> : null}
                {notaDe(f) ? <Text style={s.filaDetalle}>{notaDe(f)}</Text> : null}
              </View>
            </FilaFinal>
          </Fragment>
        );
      })}
      {otros.map((e, i) => (
        <Fragment key={e.id}>
          {i + finales.length > 0 && <View style={est.separador} />}
          <FilaOtro e={e} detalle={[e.hora, 'En tu agenda'].filter(Boolean).join(' - ')} />
        </Fragment>
      ))}
    </Tarjeta>
  );
}

/** Exámenes de tu agenda que no están en el horario de tu carrera: de la otra o cargados a mano. */
export function ListaDeOtros({ otros }: { otros: ExamenAgendado[] }) {
  return (
    <Tarjeta estilo={est.lista}>
      {otros.map((e, i) => (
        <Fragment key={e.id}>
          {i > 0 && <View style={est.separador} />}
          <FilaOtro e={e} detalle={e.hora ? cuandoCorto(e) : cuandoCorto(e).split(',')[0]} />
        </Fragment>
      ))}
    </Tarjeta>
  );
}

function FilaOtro({ e, detalle }: { e: ExamenAgendado; detalle: string }) {
  return (
    <View accessible accessibilityLabel={[e.titulo, e.materia, diaCompleto(e.fecha), e.hora, 'ya está en tu agenda'].filter(Boolean).join(', ')} style={est.fila}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.filaTitulo}>{e.titulo}</Text>
        <Text style={[s.filaDetalle, { color: colores.marino }]}>{[e.materia, detalle].filter(Boolean).join(' - ')}</Text>
      </View>
    </View>
  );
}

/** Los niveles en una fila que se desliza. */
export function SelectorNivel({ niveles, elegido, onElegir }: { niveles: ClaveNivel[]; elegido: ClaveNivel; onElegir: (c: ClaveNivel) => void }) {
  const fila = useRef<ComponentRef<typeof ScrollView>>(null);
  const ubicado = useRef(false);
  return (
    <ScrollView ref={fila} horizontal showsHorizontalScrollIndicator={false} style={est.niveles} contentContainerStyle={est.nivelesDentro} accessibilityRole="tablist">
      {niveles.map((c) => {
        const activo = c === elegido;
        return (
          <Pressable
            key={c}
            onPress={() => { vibrar(); onElegir(c); }}
            // El nivel en que abre puede quedar fuera de la fila: se corre una sola vez hasta que se vea.
            onLayout={activo ? ({ nativeEvent: { layout } }) => {
              if (ubicado.current) return;
              ubicado.current = true;
              fila.current?.scrollTo({ x: Math.max(0, layout.x - 120), animated: false });
            } : undefined}
            accessibilityRole="tab"
            accessibilityLabel={textoNivel(c)}
            accessibilityState={{ selected: activo }}
            style={({ pressed }) => [est.nivel, activo && { backgroundColor: fondos.primario }, pressed && { opacity: 0.7 }]}
          >
            <Text style={[est.nivelTexto, activo && { color: colores.blanco }]}>{typeof c === 'number' ? c : textoNivel(c)}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const INICIALES = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/** Un solo calendario, de a un mes. Celeste: ese día hay finales. Azul: ese día vas a rendir. */
export function CalendarioFinales({ meses, mes, onMes, finales, otros, manejo, dia: elegido, onDia }: {
  /** Los meses que tienen finales: las flechas saltan de uno a otro. */
  meses: MesDeFinales[]; mes: MesDeFinales; onMes: (clave: string) => void;
  finales: FinalOficial[]; otros: ExamenAgendado[]; manejo: ManejoDeFinales;
  /** El día que se está viendo abajo. */
  dia: string | null; onDia: (dia: string) => void;
}) {
  const i = meses.indexOf(mes);
  const flecha = (icono: 'chevron-back' | 'chevron-forward', a: MesDeFinales | undefined) => (
    <BotonIcono icono={icono} plano etiqueta={a ? `Ir a ${a.titulo}` : icono === 'chevron-back' ? 'No hay finales antes' : 'No hay finales después'} deshabilitado={!a} onPress={() => a && onMes(a.clave)} />
  );
  return (
    <Tarjeta estilo={est.grilla}>
      <View style={est.cabecera}>
        {meses.length > 1 ? flecha('chevron-back', meses[i - 1]) : null}
        <Text style={est.tituloMes} accessibilityRole="header" accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3}>{mes.titulo}</Text>
        {meses.length > 1 ? flecha('chevron-forward', meses[i + 1]) : null}
      </View>
      <View style={est.semana} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {INICIALES.map((x, j) => <Text key={j} style={est.inicial} maxFontSizeMultiplier={1.3}>{x}</Text>)}
      </View>
      {mes.semanas.map((semana, k) => (
        <View key={k} style={est.semana}>
          {semana.map((dia, j) => {
            if (dia == null) return <View key={j} style={est.celda} />;
            const hay = finales.filter((f) => f.fecha === dia);
            return <Dia key={j} dia={dia} finales={hay.length} aRendir={hay.filter(manejo.rinde).length + otros.filter((e) => e.fecha === dia).length} elegido={dia === elegido} onPress={() => onDia(dia)} />;
          })}
        </View>
      ))}
    </Tarjeta>
  );
}

function Dia({ dia, finales, aRendir, elegido, onPress }: { dia: string; finales: number; aRendir: number; elegido: boolean; onPress: () => void }) {
  const numero = Number(dia.slice(8));
  if (!finales && !aRendir) {
    return (
      <View style={est.celda}>
        <View style={est.dia}><Text style={est.numero} maxFontSizeMultiplier={1.3}>{numero}</Text></View>
      </View>
    );
  }
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={etiquetaDelDia(dia, finales, aRendir)} accessibilityState={{ selected: elegido }} style={({ pressed }) => [est.celda, pressed && { opacity: 0.6 }]}>
      <View style={[est.dia, { backgroundColor: aRendir ? fondos.primario : fondos.celeste }, elegido && est.diaElegido]}>
        <Text style={[est.numero, { fontFamily: fuentes.bold, color: aRendir ? colores.blanco : colores.marino }]} maxFontSizeMultiplier={1.3}>{numero}</Text>
      </View>
    </Pressable>
  );
}

const est = crearEstilos(() => ({
  lista: { paddingHorizontal: 0, paddingVertical: 0 },
  separador: { height: 1, marginHorizontal: espacio.l, backgroundColor: colores.linea },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, minHeight: 56, paddingVertical: espacio.s, paddingHorizontal: espacio.l },
  nombre: { paddingHorizontal: espacio.l, paddingTop: espacio.xs },
  filaLlamado: { minHeight: 44, paddingVertical: espacio.xs },
  renglon: { flexDirection: 'row', alignItems: 'baseline', columnGap: espacio.s },
  // Del ancho de "3.er llamado", para que los días queden en columna.
  llamado: { minWidth: 80 },
  cuando: { fontFamily: fuentes.semibold, fontSize: 14, lineHeight: 19, color: colores.texto },

  niveles: { flexGrow: 0, marginHorizontal: -espacio.l, marginBottom: espacio.m },
  nivelesDentro: { paddingHorizontal: espacio.l, gap: espacio.s },
  nivel: { minWidth: 44, minHeight: 44, paddingHorizontal: espacio.m, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: fondos.relleno },
  nivelTexto: { fontFamily: fuentes.semibold, fontSize: 15, color: colores.marino },
  casilla: { width: 26, height: 26, borderRadius: 8, borderWidth: 1.5, borderColor: colores.textoTenue, alignItems: 'center', justifyContent: 'center', backgroundColor: fondos.superficieBlanca },
  casillaElegida: { borderColor: fondos.primario, backgroundColor: fondos.primario },

  grilla: { paddingHorizontal: espacio.s, paddingTop: espacio.xs, paddingBottom: espacio.s },
  cabecera: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  tituloMes: { flex: 1, textAlign: 'center', fontFamily: fuentes.bold, fontSize: 17, letterSpacing: -0.3, color: colores.texto },
  semana: { flexDirection: 'row' },
  inicial: { flex: 1, textAlign: 'center', fontFamily: fuentes.semibold, fontSize: 12, color: colores.textoSuave, marginBottom: 2 },
  celda: { flex: 1, padding: 2 },
  dia: { minHeight: 36, borderRadius: radio.m - 1, alignItems: 'center', justifyContent: 'center' },
  diaElegido: { borderWidth: 2, borderColor: colores.texto },
  numero: { fontFamily: fuentes.regular, fontSize: 16, lineHeight: 20, color: colores.textoSuave },
}));
