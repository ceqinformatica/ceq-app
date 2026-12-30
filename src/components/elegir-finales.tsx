import Ionicons from '@expo/vector-icons/Ionicons';
import { Fragment, useMemo, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { claveFinal, diaCompleto, etiquetaDelDia, mesesConFinales, textoFechaVieja, type EstadoDelFinal, type ExamenAgendado } from '../lib/elegir-finales';
import { textoLlamado } from '../lib/horario-finales';
import type { FinalOficial } from '../datos/finales-oficiales';
import { colores, crearEstilos, espacio, fondos, fuentes, radio } from '../tema';
import { FilaTocable } from './FilaTocable';
import { s, Seccion, Tarjeta } from './ui';

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Cómo está un final para vos y, si se puede elegir, qué pasa al tocarlo. */
export interface ManejoDeFinales {
  estado: (f: FinalOficial) => EstadoDelFinal;
  /** De tus materias, con llamados y que todavía no está en tu agenda. */
  elegible: (f: FinalOficial) => boolean;
  alternar: (f: FinalOficial) => void;
}

/** Una tarjeta con una línea fina entre fila y fila. */
function Filas({ children }: { children: ReactNode[] }) {
  return (
    <Tarjeta estilo={est.lista}>
      {children.map((fila, i) => <Fragment key={i}>{i > 0 && <View style={est.separador} />}{fila}</Fragment>)}
    </Tarjeta>
  );
}

/** La lista completa, con la fecha de cada final. */
export function ListaFinales({ finales, manejo }: { finales: FinalOficial[]; manejo: ManejoDeFinales }) {
  return <Filas>{finales.map((f) => <FilaFinal key={f.id} f={f} manejo={manejo} conFecha />)}</Filas>;
}

function FilaFinal({ f, manejo, conFecha }: { f: FinalOficial; manejo: ManejoDeFinales; /** En la lista: el día y el aula. En el calendario ya se sabe el día. */ conFecha?: boolean }) {
  const estado = manejo.estado(f);
  const elegible = manejo.elegible(f);
  const marcada = estado !== 'libre';
  const d = new Date(`${f.fecha}T12:00:00`);
  const hora = f.hora ? f.hora.slice(0, 5) : 'Sin hora';
  // Solo lo que cambia lo que harías: el resto de las filas es materia y hora.
  const nota = f.tuya && f.sinLlamados ? 'Ya usaste tus llamados: tenés que volver a cursarla.' : f.cambio ? textoFechaVieja(f.cambio) : estado === 'en_agenda' ? 'Ya está en tu agenda' : f.semestre_opuesto ? 'Semestre opuesto' : null;
  const contenido = (
    <>
      {conFecha && (
        <View style={est.fecha}>
          <Text style={est.fechaChica}>{DIAS[d.getDay()]}</Text>
          <Text style={est.fechaDia}>{d.getDate()}</Text>
          <Text style={est.fechaChica}>{MESES[d.getMonth()]}</Text>
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.filaTitulo}>{f.materia}</Text>
        {conFecha ? <Text style={s.filaDetalle}>{[hora, f.aula].filter(Boolean).join(' - ')}</Text> : null}
        {nota ? <Text style={s.filaDetalle}>{nota}</Text> : null}
      </View>
      {conFecha ? null : <Text style={est.hora} maxFontSizeMultiplier={1.3}>{hora}</Text>}
      {elegible || marcada ? (
        <View style={[est.casilla, marcada && est.casillaElegida, estado === 'en_agenda' && { opacity: 0.5 }]}>
          {marcada && <Ionicons name="checkmark" size={16} color={colores.blanco} />}
        </View>
      ) : <View style={{ width: 26 }} />}
    </>
  );
  const etiqueta = [f.materia, textoLlamado(f.llamado), diaCompleto(f.fecha), f.hora ? hora : 'sin hora confirmada', f.aula, nota].filter(Boolean).join(', ');
  if (!elegible) return <View accessible accessibilityLabel={etiqueta} style={est.fila}>{contenido}</View>;
  return (
    <FilaTocable
      onPress={() => manejo.alternar(f)}
      accessibilityRole="checkbox"
      accessibilityLabel={etiqueta}
      accessibilityState={{ checked: marcada }}
      estiloContenido={est.fila}
    >
      {contenido}
    </FilaTocable>
  );
}

/** Un examen de tu agenda que no está en el horario de tu carrera: de la otra o cargado a mano. */
function FilaOtro({ e }: { e: ExamenAgendado }) {
  return (
    <View accessible accessibilityLabel={[e.titulo, e.materia, diaCompleto(e.fecha), e.hora, 'ya está en tu agenda'].filter(Boolean).join(', ')} style={est.fila}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.filaTitulo}>{e.titulo}</Text>
        <Text style={s.filaDetalle}>Ya está en tu agenda</Text>
      </View>
      {e.hora ? <Text style={est.hora} maxFontSizeMultiplier={1.3}>{e.hora}</Text> : null}
      <View style={[est.casilla, est.casillaElegida, { opacity: 0.5 }]}><Ionicons name="checkmark" size={16} color={colores.blanco} /></View>
    </View>
  );
}

const INICIALES = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/**
 * Los meses con finales, uno abajo del otro. Celeste: ese día hay finales. Azul:
 * ese día vas a rendir. Al tocar un día, sus finales salen abajo del mes.
 */
export function CalendarioFinales({ finales, otros, manejo, abierto, onAbrir }: {
  finales: FinalOficial[];
  /** Exámenes de tu agenda que no están en `finales`: también son días en que rendís. */
  otros: ExamenAgendado[];
  manejo: ManejoDeFinales; abierto: string | null; onAbrir: (dia: string | null) => void;
}) {
  const meses = useMemo(() => mesesConFinales(finales), [finales]);
  const de = (dia: string) => ({ finales: finales.filter((f) => f.fecha === dia), otros: otros.filter((e) => e.fecha === dia) });
  return (
    <>
      {meses.map((mes) => {
        const elegido = abierto?.startsWith(mes.clave) ? de(abierto) : null;
        const filas = elegido ? [
          ...elegido.finales.map((f) => <FilaFinal key={claveFinal(f)} f={f} manejo={manejo} />),
          ...elegido.otros.map((e) => <FilaOtro key={e.id} e={e} />),
        ] : [];
        return (
          <View key={mes.clave}>
            <Seccion>{mes.titulo}</Seccion>
            <Tarjeta estilo={est.grilla}>
              <View style={est.semana} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                {INICIALES.map((x, i) => <Text key={i} style={est.inicial} maxFontSizeMultiplier={1.3}>{x}</Text>)}
              </View>
              {mes.semanas.map((semana, i) => (
                <View key={i} style={est.semana}>
                  {semana.map((dia, j) => {
                    if (dia == null) return <View key={j} style={est.celda} />;
                    const h = de(dia);
                    return (
                      <Dia
                        key={j}
                        dia={dia}
                        finales={h.finales.length}
                        aRendir={h.finales.filter((f) => manejo.estado(f) !== 'libre').length + h.otros.length}
                        abierto={abierto === dia}
                        onPress={() => onAbrir(abierto === dia ? null : dia)}
                      />
                    );
                  })}
                </View>
              ))}
            </Tarjeta>
            {abierto && filas.length > 0 ? (
              <View accessibilityLiveRegion="polite">
                <Text style={est.diaAbierto} accessibilityRole="header">{mayuscula(diaCompleto(abierto))}</Text>
                <Filas>{filas}</Filas>
              </View>
            ) : null}
          </View>
        );
      })}
    </>
  );
}

function Dia({ dia, finales, aRendir, abierto, onPress }: { dia: string; finales: number; aRendir: number; abierto: boolean; onPress: () => void }) {
  const numero = Number(dia.slice(8));
  if (!finales && !aRendir) {
    return (
      <View style={est.celda}>
        <View style={est.dia}><Text style={est.numero} maxFontSizeMultiplier={1.3}>{numero}</Text></View>
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={etiquetaDelDia(dia, finales, aRendir)}
      accessibilityState={{ expanded: abierto }}
      style={({ pressed }) => [est.celda, abierto && { borderColor: colores.marino }, pressed && { opacity: 0.6 }]}
    >
      <View style={[est.dia, { backgroundColor: aRendir ? fondos.primario : fondos.celeste }]}>
        <Text style={[est.numero, { fontFamily: fuentes.bold, color: aRendir ? colores.blanco : colores.marino }]} maxFontSizeMultiplier={1.3}>{numero}</Text>
      </View>
    </Pressable>
  );
}

const est = crearEstilos(() => ({
  lista: { paddingHorizontal: 0, paddingVertical: 0 },
  separador: { height: 1, marginHorizontal: espacio.l, backgroundColor: colores.linea },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, minHeight: 56, paddingVertical: espacio.m, paddingHorizontal: espacio.l },
  fecha: { width: 44, alignItems: 'center' },
  fechaChica: { fontFamily: fuentes.medium, fontSize: 11, color: colores.textoSuave },
  fechaDia: { fontFamily: fuentes.bold, fontSize: 19, color: colores.marino, lineHeight: 22 },
  hora: { fontFamily: fuentes.medium, fontSize: 15, color: colores.textoSuave },
  casilla: { width: 26, height: 26, borderRadius: 8, borderWidth: 1.5, borderColor: colores.textoTenue, alignItems: 'center', justifyContent: 'center', backgroundColor: fondos.superficieBlanca },
  casillaElegida: { borderColor: fondos.primario, backgroundColor: fondos.primario },

  grilla: { paddingHorizontal: espacio.s, paddingVertical: espacio.m },
  semana: { flexDirection: 'row' },
  inicial: { flex: 1, textAlign: 'center', fontFamily: fuentes.semibold, fontSize: 12, color: colores.textoSuave, marginBottom: espacio.xs },
  celda: { flex: 1, padding: 1, borderWidth: 2, borderColor: 'transparent', borderRadius: radio.m + 2 },
  dia: { minHeight: 40, borderRadius: radio.m - 1, alignItems: 'center', justifyContent: 'center' },
  numero: { fontFamily: fuentes.regular, fontSize: 16, lineHeight: 20, color: colores.textoSuave },
  diaAbierto: { fontFamily: fuentes.bold, fontSize: 16, letterSpacing: -0.25, color: colores.texto, marginTop: espacio.xs, marginBottom: espacio.s },
}));
