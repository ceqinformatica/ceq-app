import Ionicons from '@expo/vector-icons/Ionicons';
import { Fragment, type ComponentRef, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { claveFinal, diaCompleto, etiquetaDelDia, textoFechaVieja, type ExamenAgendado, type MesDeFinales } from '../lib/elegir-finales';
import { textoLlamado } from '../lib/horario-finales';
import type { FinalOficial } from '../datos/finales-oficiales';
import { colores, crearEstilos, espacio, fondos, fuentes, radio } from '../tema';
import { FilaTocable } from './FilaTocable';
import { BotonIcono, s, Tarjeta } from './ui';

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

/** Cómo está un final para vos y qué pasa al tocarlo. */
export interface ManejoDeFinales {
  /** Lo vas a rendir: está en tu agenda. */
  rinde: (f: FinalOficial) => boolean;
  /** Se puede marcar o desmarcar. */
  sePuede: (f: FinalOficial) => boolean;
  alternar: (f: FinalOficial) => void;
}

/**
 * Todos los finales, mes por mes, siempre a la vista. Se toca uno para marcar
 * que lo vas a rendir, y otra vez para sacarlo.
 */
export function ListaFinales({ meses, finales, otros = [], manejo, dia, onLugar }: {
  meses: MesDeFinales[]; finales: FinalOficial[];
  /** Exámenes de tu agenda que no están en `finales`: también son días en que rendís. */
  otros?: ExamenAgendado[];
  manejo: ManejoDeFinales;
  /** El día que se tocó en el calendario: sus filas quedan resaltadas. */
  dia?: string | null;
  /** Dónde está cada mes ("2026-12") y cada día, para poder ir hasta ahí. */
  onLugar?: (clave: string, lugar: ComponentRef<typeof View> | null) => void;
}) {
  return meses.map((mes) => {
    const filas: { fecha: string; hora: string | null; fila: ReactNode }[] = [
      ...finales.map((f) => ({ fecha: f.fecha, hora: f.hora, fila: <FilaFinal key={claveFinal(f)} f={f} manejo={manejo} resaltada={dia === f.fecha} /> })),
      ...otros.map((e) => ({ fecha: e.fecha, hora: e.hora, fila: <FilaOtro key={e.id} e={e} resaltada={dia === e.fecha} /> })),
    ].filter((x) => x.fecha.startsWith(mes.clave)).sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.hora ?? '').localeCompare(b.hora ?? ''));
    return (
      <View key={mes.clave} ref={(v) => onLugar?.(mes.clave, v)} collapsable={false}>
        <Text style={est.mes} accessibilityRole="header">{mes.titulo}</Text>
        <Tarjeta estilo={est.lista}>
          {filas.map(({ fecha, fila }, i) => (
            <Fragment key={i}>
              {i > 0 && <View style={est.separador} />}
              {/* La primera fila de cada día es el lugar al que lleva el calendario. */}
              {filas[i - 1]?.fecha === fecha ? fila : <View ref={(v) => onLugar?.(fecha, v)} collapsable={false}>{fila}</View>}
            </Fragment>
          ))}
        </Tarjeta>
      </View>
    );
  });
}

function Contenido({ fecha, titulo, detalle, nota, rinde, casilla }: { fecha: string; titulo: string; detalle: string; nota?: string | null; rinde: boolean; casilla: boolean }) {
  return (
    <>
      <View style={[est.fecha, rinde && { backgroundColor: fondos.primario }]}>
        <Text style={[est.fechaChica, rinde && { color: colores.blanco }]} maxFontSizeMultiplier={1.3}>{DIAS[new Date(`${fecha}T12:00:00`).getDay()]}</Text>
        <Text style={[est.fechaDia, rinde && { color: colores.blanco }]} maxFontSizeMultiplier={1.3}>{Number(fecha.slice(8))}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.filaTitulo}>{titulo}</Text>
        <Text style={[s.filaDetalle, rinde && { color: colores.marino }]}>{detalle}</Text>
        {nota ? <Text style={s.filaDetalle}>{nota}</Text> : null}
      </View>
      {casilla ? <View style={[est.casilla, rinde && est.casillaElegida]}>{rinde && <Ionicons name="checkmark" size={16} color={colores.blanco} />}</View> : null}
    </>
  );
}

function FilaFinal({ f, manejo, resaltada }: { f: FinalOficial; manejo: ManejoDeFinales; resaltada: boolean }) {
  const rinde = manejo.rinde(f);
  const sePuede = manejo.sePuede(f);
  const hora = f.hora ? f.hora.slice(0, 5) : 'Sin hora';
  // Solo lo que cambia lo que harías.
  const nota = f.tuya && f.sinLlamados ? 'Ya usaste tus llamados: tenés que volver a cursarla.' : f.cambio ? textoFechaVieja(f.cambio) : f.semestre_opuesto ? 'Semestre opuesto' : null;
  const contenido = <Contenido fecha={f.fecha} titulo={f.materia} detalle={[hora, f.aula, rinde && 'Lo\u00a0rindo'].filter(Boolean).join(' - ')} nota={nota} rinde={rinde} casilla={sePuede} />;
  const etiqueta = [f.materia, textoLlamado(f.llamado), diaCompleto(f.fecha), f.hora ? hora : 'sin hora confirmada', f.aula, nota].filter(Boolean).join(', ');
  if (!sePuede) return <View accessible accessibilityLabel={rinde ? `${etiqueta}, lo vas a rendir` : etiqueta} style={[est.fila, resaltada && est.resaltada]}>{contenido}</View>;
  return (
    <FilaTocable
      onPress={() => manejo.alternar(f)}
      accessibilityRole="checkbox"
      accessibilityLabel={etiqueta}
      accessibilityState={{ checked: rinde }}
      marcada={resaltada}
      estiloContenido={est.fila}
    >
      {contenido}
    </FilaTocable>
  );
}

/** Un examen de tu agenda que no está en el horario de tu carrera: de la otra o cargado a mano. */
function FilaOtro({ e, resaltada }: { e: ExamenAgendado; resaltada: boolean }) {
  return (
    <View accessible accessibilityLabel={[e.titulo, e.materia, diaCompleto(e.fecha), e.hora, 'ya está en tu agenda'].filter(Boolean).join(', ')} style={[est.fila, resaltada && est.resaltada]}>
      <Contenido fecha={e.fecha} titulo={e.titulo} detalle={[e.hora, 'En tu agenda'].filter(Boolean).join(' - ')} rinde casilla={false} />
    </View>
  );
}

const INICIALES = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/** Un solo calendario, de a un mes. Celeste: ese día hay finales. Azul: ese día vas a rendir. */
export function CalendarioFinales({ meses, mes, onMes, finales, otros, manejo, onDia }: {
  /** Los meses que tienen finales: las flechas saltan de uno a otro. */
  meses: MesDeFinales[]; mes: MesDeFinales; onMes: (clave: string) => void;
  finales: FinalOficial[]; otros: ExamenAgendado[]; manejo: ManejoDeFinales; onDia: (dia: string) => void;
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
            return <Dia key={j} dia={dia} finales={hay.length} aRendir={hay.filter(manejo.rinde).length + otros.filter((e) => e.fecha === dia).length} onPress={() => onDia(dia)} />;
          })}
        </View>
      ))}
    </Tarjeta>
  );
}

function Dia({ dia, finales, aRendir, onPress }: { dia: string; finales: number; aRendir: number; onPress: () => void }) {
  const numero = Number(dia.slice(8));
  if (!finales && !aRendir) {
    return (
      <View style={est.celda}>
        <View style={est.dia}><Text style={est.numero} maxFontSizeMultiplier={1.3}>{numero}</Text></View>
      </View>
    );
  }
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={etiquetaDelDia(dia, finales, aRendir)} style={({ pressed }) => [est.celda, pressed && { opacity: 0.6 }]}>
      <View style={[est.dia, { backgroundColor: aRendir ? fondos.primario : fondos.celeste }]}>
        <Text style={[est.numero, { fontFamily: fuentes.bold, color: aRendir ? colores.blanco : colores.marino }]} maxFontSizeMultiplier={1.3}>{numero}</Text>
      </View>
    </Pressable>
  );
}

const est = crearEstilos(() => ({
  mes: { fontFamily: fuentes.semibold, fontSize: 15, color: colores.textoSuave, marginBottom: espacio.s },
  lista: { paddingHorizontal: 0, paddingVertical: 0 },
  separador: { height: 1, marginLeft: espacio.l + 48 + espacio.m, marginRight: espacio.l, backgroundColor: colores.linea },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, minHeight: 64, paddingVertical: espacio.s, paddingHorizontal: espacio.l },
  resaltada: { backgroundColor: fondos.cielo, borderRadius: radio.l },
  fecha: { width: 48, minHeight: 48, borderRadius: radio.m, alignItems: 'center', justifyContent: 'center', backgroundColor: fondos.celeste },
  fechaChica: { fontFamily: fuentes.medium, fontSize: 11, lineHeight: 14, color: colores.marino },
  fechaDia: { fontFamily: fuentes.bold, fontSize: 18, lineHeight: 22, color: colores.marino },
  casilla: { width: 26, height: 26, borderRadius: 8, borderWidth: 1.5, borderColor: colores.textoTenue, alignItems: 'center', justifyContent: 'center', backgroundColor: fondos.superficieBlanca },
  casillaElegida: { borderColor: fondos.primario, backgroundColor: fondos.primario },

  grilla: { paddingHorizontal: espacio.s, paddingTop: espacio.xs, paddingBottom: espacio.s },
  cabecera: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  tituloMes: { flex: 1, textAlign: 'center', fontFamily: fuentes.bold, fontSize: 17, letterSpacing: -0.3, color: colores.texto },
  semana: { flexDirection: 'row' },
  inicial: { flex: 1, textAlign: 'center', fontFamily: fuentes.semibold, fontSize: 12, color: colores.textoSuave, marginBottom: 2 },
  celda: { flex: 1, padding: 2 },
  dia: { minHeight: 36, borderRadius: radio.m - 1, alignItems: 'center', justifyContent: 'center' },
  numero: { fontFamily: fuentes.regular, fontSize: 16, lineHeight: 20, color: colores.textoSuave },
}));
