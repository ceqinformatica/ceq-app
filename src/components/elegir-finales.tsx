import Ionicons from '@expo/vector-icons/Ionicons';
import { Fragment, useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { rango } from '../lib/calendario';
import { diaCompleto, diasRepetidos, etiquetaDelDia, marcasDelDia, mesesConFinales, sinRepetir, textoSeparacion, type EstadoDelFinal, type PasoDelPlan } from '../lib/elegir-finales';
import { textoLlamado } from '../lib/horario-finales';
import type { FinalOficial } from '../datos/finales-oficiales';
import { colores, crearEstilos, espacio, fondos, fuentes, radio } from '../tema';
import { FilaTocable } from './FilaTocable';
import { Insignia, s, Seccion, Tarjeta, type NombreIcono } from './ui';

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const horaTexto = (f: FinalOficial) => (f.hora ? `${f.hora.slice(0, 5)} h` : 'Hora a confirmar');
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
export function ListaFinales({ finales, manejo, conLlamado }: { finales: FinalOficial[]; manejo: ManejoDeFinales; conLlamado?: boolean }) {
  return (
    <Tarjeta estilo={est.lista}>
      {finales.map((f, i) => (
        <Fragment key={f.id}>
          {i > 0 && <View style={est.separador} />}
          <FilaFinal f={f} manejo={manejo} conLlamado={conLlamado} />
        </Fragment>
      ))}
    </Tarjeta>
  );
}

function FilaFinal({ f, manejo, conLlamado }: { f: FinalOficial; manejo: ManejoDeFinales; conLlamado?: boolean }) {
  const estado = manejo.estado(f);
  const enAgenda = estado === 'en_agenda';
  const paso = manejo.paso(f);
  const elegible = manejo.elegible(f);
  const d = new Date(`${f.fecha}T12:00:00`);
  const detalle = [conLlamado ? textoLlamado(f.llamado) : null, horaTexto(f), f.aula].filter(Boolean).join(' - ');
  const contenido = (
    <>
      <View style={est.fecha}>
        <Text style={est.fechaChica}>{DIAS[d.getDay()]}</Text>
        <Text style={est.fechaDia}>{d.getDate()}</Text>
        <Text style={est.fechaChica}>{MESES[d.getMonth()]}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.filaTitulo}>{f.materia}</Text>
        <Text style={[s.filaDetalle, { marginTop: 2 }]}>{detalle}</Text>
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
    f.estado === 'firmada' ? 'firmada' : f.estado === 'cursando' ? 'cursando' : null, enAgenda ? 'en tu agenda' : null, paso ? 'ya pasó' : null,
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

/** Los meses con finales, uno abajo del otro. Al tocar un día se abren sus finales debajo de ese mes. */
export function CalendarioFinales({ finales, manejo, abierto, onAbrir }: {
  finales: FinalOficial[]; manejo: ManejoDeFinales; abierto: string | null; onAbrir: (dia: string | null) => void;
}) {
  const meses = useMemo(() => mesesConFinales(finales), [finales]);
  const porDia = useMemo(() => {
    const dias = new Map<string, FinalOficial[]>();
    for (const f of finales) dias.set(f.fecha, [...(dias.get(f.fecha) ?? []), f]);
    return dias;
  }, [finales]);
  // Una marca por final: la misma mesa en dos aulas cuenta una vez, como en "Tus finales".
  const resumen = (delDia: FinalOficial[]) => ({ estados: sinRepetir(delDia).map(manejo.estado), paso: delDia.length > 0 && delDia.every(manejo.paso) });
  return (
    <>
      {meses.map((mes) => {
        const delDia = abierto?.startsWith(mes.clave) ? porDia.get(abierto) : undefined;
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
                    <Dia key={j} dia={dia} {...resumen(porDia.get(dia) ?? [])} abierto={abierto === dia} onPress={() => onAbrir(abierto === dia ? null : dia)} />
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
            {abierto && delDia ? (
              <View accessibilityLiveRegion="polite">
                <Text style={est.diaAbierto} accessibilityRole="header">{mayuscula(diaCompleto(abierto))}</Text>
                <ListaFinales finales={delDia} manejo={manejo} conLlamado />
              </View>
            ) : null}
          </View>
        );
      })}
    </>
  );
}

function Dia({ dia, estados, paso, abierto, onPress }: { dia: string; estados: EstadoDelFinal[]; /** Todos sus finales ya pasaron. */ paso: boolean; abierto: boolean; onPress: () => void }) {
  const numero = Number(dia.slice(8));
  if (!estados.length) {
    return (
      <View style={est.celda}>
        <View style={est.dia}><Text style={est.numero} maxFontSizeMultiplier={1.3}>{numero}</Text></View>
      </View>
    );
  }
  const marcas = marcasDelDia(estados);
  // Con más de tres finales no entran todas las marcas: van dos y cuántos más hay.
  const visibles = marcas.length > 3 ? marcas.slice(0, 2) : marcas;
  const elegido = marcas[0] === 'elegido';
  const tinta = elegido ? colores.blanco : colores.marino;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${etiquetaDelDia(dia, estados)}${paso ? ', ya pasó' : ''}`}
      accessibilityState={{ expanded: abierto }}
      style={({ pressed }) => [est.celda, abierto && { borderColor: colores.marino }, paso && { opacity: 0.55 }, pressed && { opacity: 0.6 }]}
    >
      <View style={[est.dia, { backgroundColor: elegido ? fondos.primario : marcas[0] === 'en_agenda' ? fondos.celeste : fondos.tarjeta }]}>
        <Text style={[est.numero, { fontFamily: fuentes.bold, color: tinta }]} maxFontSizeMultiplier={1.3}>{numero}</Text>
        <View style={est.marcas}>
          {/* Sin agrandar con la letra del celular: la celda no crece y se saldrían. */}
          {visibles.map((m, i) => <Ionicons key={i} name={ICONO[m]} size={11} color={tinta} allowFontScaling={false} />)}
          {marcas.length > visibles.length && <Text style={[est.mas, { color: tinta }]} maxFontSizeMultiplier={1}>+{marcas.length - visibles.length}</Text>}
        </View>
      </View>
    </Pressable>
  );
}

/** Los finales que elegiste y los que ya tenés en la agenda, con los días que hay entre uno y el siguiente. */
export function PlanDeFinales({ plan, enAgenda }: { plan: PasoDelPlan<FinalOficial>[]; enAgenda: (f: FinalOficial) => boolean }) {
  if (!plan.length) return null;
  const repetidos = diasRepetidos(plan);
  return (
    <>
      <Seccion>Tus finales</Seccion>
      <Tarjeta>
        {plan.map(({ clave, final: f, dias }) => {
          const agendado = enAgenda(f);
          return (
            <View key={clave}>
              {dias != null && (
                <View style={est.entre}>
                  <View style={est.lineaEntre} />
                  {dias === 0 && <Ionicons name="alert-circle" size={15} color={colores.marino} />}
                  <Text style={[s.filaDetalle, dias === 0 && { fontFamily: fuentes.bold, color: colores.marino }]}>{textoSeparacion(dias)}</Text>
                </View>
              )}
              <View style={est.paso} accessible accessibilityLabel={`${dias == null ? '' : `${textoSeparacion(dias)}: `}${f.materia}, ${textoLlamado(f.llamado)}, ${diaCompleto(f.fecha)}, ${horaTexto(f)}, ${agendado ? 'en tu agenda' : 'elegido'}`}>
                <Ionicons name={ICONO[agendado ? 'en_agenda' : 'elegido']} size={20} color={colores.marino} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.filaTitulo}>{f.materia}</Text>
                  <Text style={s.filaDetalle}>{[rango(f.fecha, f.fecha), horaTexto(f), textoLlamado(f.llamado), agendado ? 'En tu agenda' : null].filter(Boolean).join(' - ')}</Text>
                </View>
              </View>
            </View>
          );
        })}
        {repetidos.length > 0 && (
          <Text style={[s.filaDetalle, { marginTop: espacio.m }]} accessibilityLiveRegion="polite">
            {`Tenés más de un final el ${repetidos.map((d) => rango(d, d)).join(', el ')}. Igual los podés agregar.`}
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
