import Ionicons from '@expo/vector-icons/Ionicons';
import { Fragment, useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { rango } from '../lib/calendario';
import { diaCompleto, diasRepetidos, etiquetaDelDia, marcasDelDia, mesesConFinales, sinRepetir, textoFechaVieja, textoSeparacion, type EstadoDelFinal, type ExamenAgendado, type FechaElegible, type PasoDelPlan } from '../lib/elegir-finales';
import { textoLlamado } from '../lib/horario-finales';
import type { FinalOficial } from '../datos/finales-oficiales';
import { colores, crearEstilos, espacio, fondos, fuentes, radio } from '../tema';
import { FilaTocable } from './FilaTocable';
import { Insignia, s, Seccion, Tarjeta, type NombreIcono } from './ui';

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const horaTexto = (f: Pick<FinalOficial, 'hora'>) => (f.hora ? `${f.hora.slice(0, 5)} h` : 'Hora a confirmar');
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Cómo está un final para vos y, si se puede elegir, qué pasa al tocarlo. */
export interface ManejoDeFinales {
  estado: (f: FinalOficial) => EstadoDelFinal;
  /** De tus materias, sin pasar y que todavía no está en tu agenda. */
  elegible: (f: FinalOficial) => boolean;
  paso: (f: FinalOficial) => boolean;
  alternar: (f: FinalOficial) => void;
}

/** Tarjeta con finales. Los que se pueden elegir llevan una casilla y se tocan en toda la fila. */
export function ListaFinales({ finales, manejo, conLlamado, otros = [] }: {
  finales: FinalOficial[]; manejo: ManejoDeFinales; conLlamado?: boolean;
  /** Exámenes de tu agenda de ese mismo día, solo para verlos. */
  otros?: ExamenAgendado[];
}) {
  return (
    <Tarjeta estilo={est.lista}>
      {finales.map((f, i) => (
        <Fragment key={f.id}>
          {i > 0 && <View style={est.separador} />}
          <FilaFinal f={f} manejo={manejo} conLlamado={conLlamado} />
        </Fragment>
      ))}
      {otros.map((e, i) => (
        <Fragment key={e.id}>
          {finales.length + i > 0 && <View style={est.separador} />}
          <View accessible accessibilityLabel={[e.titulo, e.materia, diaCompleto(e.fecha), e.hora ? `${e.hora} h` : null, 'en tu agenda'].filter(Boolean).join(', ')} style={est.fila}>
            <Cuando fecha={e.fecha} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.filaTitulo}>{e.titulo}</Text>
              {e.materia || e.hora ? <Text style={[s.filaDetalle, { marginTop: 2 }]}>{[e.materia, e.hora ? `${e.hora} h` : null].filter(Boolean).join(' - ')}</Text> : null}
              <View style={est.insignias}><Insignia texto="En tu agenda" icono="calendar-outline" /></View>
            </View>
          </View>
        </Fragment>
      ))}
    </Tarjeta>
  );
}

function Cuando({ fecha }: { fecha: string }) {
  const d = new Date(`${fecha}T12:00:00`);
  return (
    <View style={est.fecha}>
      <Text style={est.fechaChica}>{DIAS[d.getDay()]}</Text>
      <Text style={est.fechaDia}>{d.getDate()}</Text>
      <Text style={est.fechaChica}>{MESES[d.getMonth()]}</Text>
    </View>
  );
}

function FilaFinal({ f, manejo, conLlamado }: { f: FinalOficial; manejo: ManejoDeFinales; conLlamado?: boolean }) {
  const estado = manejo.estado(f);
  const enAgenda = estado === 'en_agenda';
  const paso = manejo.paso(f);
  const elegible = manejo.elegible(f);
  // Lo que hay que saber de este final antes de elegirlo.
  const nota = paso ? null : f.sinLlamados ? 'No se puede elegir: ya usaste tus llamados y tenés que volver a cursarla.' : f.cambio ? `Cambió la fecha. ${textoFechaVieja(f.cambio)}` : null;
  const detalle = [conLlamado ? textoLlamado(f.llamado) : null, horaTexto(f), f.aula].filter(Boolean).join(' - ');
  const contenido = (
    <>
      <Cuando fecha={f.fecha} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.filaTitulo}>{f.materia}</Text>
        <Text style={[s.filaDetalle, { marginTop: 2 }]}>{detalle}</Text>
        {nota ? <Text style={[s.filaDetalle, { marginTop: 2, fontFamily: fuentes.semibold, color: colores.marino }]}>{nota}</Text> : null}
        {(f.tuya || enAgenda || paso || f.semestre_opuesto) && (
          <View style={est.insignias}>
            {f.semestre_opuesto && <Insignia texto="Semestre opuesto" icono="swap-horizontal-outline" />}
            {f.estado === 'firmada' && <Insignia texto="Firmada" />}
            {f.estado === 'cursando' && <Insignia texto="Cursando" />}
            {enAgenda && <Insignia texto="En tu agenda" icono="calendar-outline" />}
            {paso && <Insignia texto="Ya pasó" icono="time-outline" color={colores.gris} fondo={fondos.grisFondo} />}
          </View>
        )}
      </View>
      {elegible && (
        <View style={[est.casilla, estado === 'elegido' && est.casillaElegida]}>
          {estado === 'elegido' && <Ionicons name="checkmark" size={16} color={colores.blanco} />}
        </View>
      )}
    </>
  );
  const etiqueta = [
    f.materia, textoLlamado(f.llamado), diaCompleto(f.fecha), horaTexto(f), f.aula, f.semestre_opuesto ? 'semestre opuesto' : null,
    f.estado === 'firmada' ? 'firmada' : f.estado === 'cursando' ? 'cursando' : null, enAgenda ? 'en tu agenda' : null, paso ? 'ya pasó' : null, nota,
  ].filter(Boolean).join(', ');
  if (!elegible) return <View accessible accessibilityLabel={etiqueta} style={[est.fila, paso && { opacity: 0.6 }]}>{contenido}</View>;
  return (
    <FilaTocable
      onPress={() => manejo.alternar(f)}
      marcada={estado === 'elegido'}
      accessibilityRole="checkbox"
      accessibilityLabel={etiqueta}
      accessibilityState={{ checked: estado === 'elegido' }}
      estiloContenido={est.fila}
    >
      {contenido}
    </FilaTocable>
  );
}

const ICONO: Record<EstadoDelFinal, NombreIcono> = { elegido: 'checkmark-circle', en_agenda: 'calendar', libre: 'ellipse-outline' };
const LEYENDA: [EstadoDelFinal, string][] = [['libre', 'Final'], ['elegido', 'Elegido'], ['en_agenda', 'En tu agenda']];
const INICIALES = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/**
 * Los meses con finales, uno abajo del otro. Todas las fechas con finales van
 * marcadas en celeste; las que vas a rendir (elegidas o ya en tu agenda), mucho
 * más fuertes. Al tocar un día se abren sus finales debajo de ese mes.
 */
export function CalendarioFinales({ finales, otros, manejo, abierto, onAbrir }: {
  finales: FinalOficial[];
  /** Exámenes de tu agenda que no están en `finales`: se marcan en los mismos meses. */
  otros: ExamenAgendado[]; manejo: ManejoDeFinales; abierto: string | null; onAbrir: (dia: string | null) => void;
}) {
  const meses = useMemo(() => mesesConFinales(finales), [finales]);
  const porDia = useMemo(() => {
    const dias = new Map<string, FinalOficial[]>();
    for (const f of finales) dias.set(f.fecha, [...(dias.get(f.fecha) ?? []), f]);
    return dias;
  }, [finales]);
  // Una marca por final: la misma mesa en dos aulas cuenta una vez, como en "Tus finales".
  const otrosDe = (dia: string) => otros.filter((e) => e.fecha === dia);
  const resumen = (dia: string) => {
    const delDia = porDia.get(dia) ?? [];
    const demas = otrosDe(dia).length;
    return { estados: sinRepetir(delDia).map(manejo.estado), otros: demas, paso: delDia.length > 0 && !demas && delDia.every(manejo.paso) };
  };
  return (
    <>
      {meses.map((mes) => {
        const delDia = abierto?.startsWith(mes.clave) ? porDia.get(abierto) ?? [] : [];
        const otrosDelDia = abierto?.startsWith(mes.clave) ? otrosDe(abierto) : [];
        return (
          <View key={mes.clave}>
            <Seccion>{mes.titulo}</Seccion>
            <Tarjeta estilo={est.grilla}>
              <View style={est.semana} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                {INICIALES.map((x, i) => <Text key={i} style={est.inicial} maxFontSizeMultiplier={1.3}>{x}</Text>)}
              </View>
              {mes.semanas.map((semana, i) => (
                <View key={i} style={est.semana}>
                  {semana.map((dia, j) => (dia == null ? <View key={j} style={est.celda} /> : (
                    <Dia key={j} dia={dia} {...resumen(dia)} abierto={abierto === dia} onPress={() => onAbrir(abierto === dia ? null : dia)} />
                  )))}
                </View>
              ))}
              <View style={est.leyenda} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                {LEYENDA.map(([e, t]) => (
                  <View key={e} style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.xs }}>
                    <Ionicons name={ICONO[e]} size={13} color={colores.marino} />
                    <Text style={s.filaDetalle}>{t}</Text>
                  </View>
                ))}
              </View>
            </Tarjeta>
            {abierto && delDia.length + otrosDelDia.length > 0 ? (
              <View accessibilityLiveRegion="polite">
                <Text style={est.diaAbierto} accessibilityRole="header">{mayuscula(diaCompleto(abierto))}</Text>
                <ListaFinales finales={delDia} otros={otrosDelDia} manejo={manejo} conLlamado />
              </View>
            ) : null}
          </View>
        );
      })}
    </>
  );
}

function Dia({ dia, estados, otros, paso, abierto, onPress }: { dia: string; estados: EstadoDelFinal[]; /** Otros exámenes de tu agenda ese día. */ otros: number; /** Todos sus finales ya pasaron. */ paso: boolean; abierto: boolean; onPress: () => void }) {
  const numero = Number(dia.slice(8));
  if (!estados.length && !otros) {
    return (
      <View style={est.celda}>
        <View style={est.dia}><Text style={est.numero} maxFontSizeMultiplier={1.3}>{numero}</Text></View>
      </View>
    );
  }
  const marcas = marcasDelDia([...estados, ...Array<EstadoDelFinal>(otros).fill('en_agenda')]);
  // Con más de tres finales no entran todas las marcas: van dos y cuántos más hay.
  const visibles = marcas.length > 3 ? marcas.slice(0, 2) : marcas;
  // Dos niveles: hay finales (celeste) y vas a rendir (azul lleno, con el número más grande).
  const vas = marcas[0] !== 'libre';
  const tinta = vas ? colores.blanco : colores.marino;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${etiquetaDelDia(dia, estados, otros)}${paso ? ', ya pasó' : ''}`}
      accessibilityState={{ expanded: abierto }}
      style={({ pressed }) => [est.celda, abierto && { borderColor: colores.marino }, paso && { opacity: 0.55 }, pressed && { opacity: 0.6 }]}
    >
      <View style={[est.dia, { backgroundColor: vas ? fondos.primario : fondos.celeste }]}>
        <Text style={[est.numero, { fontFamily: fuentes.bold, color: tinta }, vas && { fontSize: 18, lineHeight: 21 }]} maxFontSizeMultiplier={1.3}>{numero}</Text>
        <View style={est.marcas}>
          {/* Sin agrandar con la letra del celular: la celda no crece y se saldrían. */}
          {visibles.map((m, i) => <Ionicons key={i} name={ICONO[m]} size={11} color={tinta} allowFontScaling={false} />)}
          {marcas.length > visibles.length && <Text style={[est.mas, { color: tinta }]} maxFontSizeMultiplier={1}>+{marcas.length - visibles.length}</Text>}
        </View>
      </View>
    </Pressable>
  );
}

/** Un examen de "Tus finales": elegido recién o ya en la agenda. `llamado` 0: no es un final publicado, `materia` es su título. */
export interface ExamenDelPlan extends FechaElegible {
  agendado: boolean;
  /** La materia de un examen cargado a mano, o que el CEQ le cambió la fecha. */
  nota?: string | null;
}

/** Lo que vas a rendir: los finales que elegiste y todo lo que ya está en tu agenda, con los días que hay entre uno y el siguiente. */
export function PlanDeFinales({ plan }: { plan: PasoDelPlan<ExamenDelPlan>[] }) {
  if (!plan.length) return null;
  const repetidos = diasRepetidos(plan);
  const soloFinales = plan.every((p) => p.final.llamado > 0);
  return (
    <>
      <Seccion>{soloFinales ? 'Tus finales' : 'Tus exámenes'}</Seccion>
      <Tarjeta>
        {plan.map(({ clave, final: f, dias }) => {
          const partes = [f.llamado ? horaTexto(f) : f.hora ? `${f.hora} h` : null, f.llamado ? textoLlamado(f.llamado) : null, f.nota, f.agendado ? 'En tu agenda' : null].filter(Boolean);
          return (
            <View key={clave}>
              {dias != null && (
                <View style={est.entre}>
                  <View style={est.lineaEntre} />
                  {dias === 0 && <Ionicons name="alert-circle" size={15} color={colores.marino} />}
                  <Text style={[s.filaDetalle, dias === 0 && { fontFamily: fuentes.bold, color: colores.marino }]}>{textoSeparacion(dias)}</Text>
                </View>
              )}
              <View style={est.paso} accessible accessibilityLabel={`${dias == null ? '' : `${textoSeparacion(dias)}: `}${[f.materia, diaCompleto(f.fecha), ...partes, f.agendado ? null : 'Elegido'].filter(Boolean).join(', ')}`}>
                <Ionicons name={ICONO[f.agendado ? 'en_agenda' : 'elegido']} size={20} color={colores.marino} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.filaTitulo}>{f.materia}</Text>
                  <Text style={s.filaDetalle}>{[rango(f.fecha, f.fecha), ...partes].join(' - ')}</Text>
                </View>
              </View>
            </View>
          );
        })}
        {repetidos.length > 0 && (
          <Text style={[s.filaDetalle, { marginTop: espacio.m }]} accessibilityLiveRegion="polite">
            {`Tenés más de un ${soloFinales ? 'final' : 'examen'} el ${repetidos.map((d) => rango(d, d)).join(' y el ')}. Igual los podés agregar.`}
          </Text>
        )}
      </Tarjeta>
    </>
  );
}

const est = crearEstilos(() => ({
  lista: { paddingHorizontal: 0, paddingVertical: 0 },
  separador: { height: 1, marginHorizontal: espacio.l, backgroundColor: colores.linea },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, paddingVertical: espacio.m, paddingHorizontal: espacio.l },
  fecha: { width: 52, alignItems: 'center', paddingVertical: espacio.xs, borderRadius: radio.m, backgroundColor: fondos.tarjeta },
  fechaChica: { fontFamily: fuentes.medium, fontSize: 11, color: colores.textoSuave },
  fechaDia: { fontFamily: fuentes.bold, fontSize: 19, color: colores.marino, lineHeight: 22 },
  insignias: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.xs, marginTop: espacio.xs },
  casilla: { width: 26, height: 26, borderRadius: 8, borderWidth: 1.5, borderColor: colores.textoTenue, alignItems: 'center', justifyContent: 'center', backgroundColor: fondos.superficieBlanca },
  casillaElegida: { borderColor: colores.marino, backgroundColor: fondos.primario },

  grilla: { paddingHorizontal: espacio.s, paddingVertical: espacio.m },
  semana: { flexDirection: 'row' },
  inicial: { flex: 1, textAlign: 'center', fontFamily: fuentes.semibold, fontSize: 12, color: colores.textoSuave, marginBottom: espacio.xs },
  celda: { flex: 1, padding: 1, borderWidth: 2, borderColor: 'transparent', borderRadius: radio.m + 2 },
  dia: { minHeight: 44, borderRadius: radio.m - 1, alignItems: 'center', justifyContent: 'center' },
  numero: { fontFamily: fuentes.regular, fontSize: 15, lineHeight: 19, color: colores.textoSuave },
  marcas: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 13, gap: 1 },
  mas: { fontFamily: fuentes.bold, fontSize: 10, lineHeight: 13 },
  leyenda: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: espacio.l, rowGap: espacio.xs, marginTop: espacio.m },
  diaAbierto: { fontFamily: fuentes.bold, fontSize: 16, letterSpacing: -0.25, color: colores.texto, marginTop: espacio.xs, marginBottom: espacio.s },

  entre: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, minHeight: 26 },
  lineaEntre: { width: 2, height: 18, marginLeft: 9, marginRight: 9, borderRadius: 1, backgroundColor: colores.linea },
  paso: { flexDirection: 'row', alignItems: 'center', gap: espacio.m },
}));
