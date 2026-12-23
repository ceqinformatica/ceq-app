import { useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ResultadoFirma, Semaforo } from '../lib/firma';
import type { EstadoMateria } from '../lib/progreso';
import { colores, coloresEstado, coloresSemaforo, crearEstilos, espacio, fondos, fuentes, radio } from '../tema';
import { Segmentado, Insignia, type NombreIcono } from './ui';
import { PressableAnimado, useAparecer, vibrar } from './movimiento';

export type EstadoVisual = EstadoMateria | 'bloqueada';

const ORDINALES = ['Primer', 'Segundo', 'Tercer', 'Cuarto', 'Quinto', 'Sexto', 'Séptimo', 'Octavo', 'Noveno', 'Décimo', 'Undécimo', 'Duodécimo'];

/** La malla de la FCQ se ordena por niveles: "Primer nivel", "Segundo nivel"… */
export const nombreNivel = (n: number) => `${ORDINALES[n - 1] ?? `${n}.º`} nivel`;

/** Formatea un porcentaje con coma decimal: 72,5 %. */
export const pct = (n: number | null | undefined) => (n == null ? '—' : `${Number.isInteger(n) ? n : n.toFixed(1).replace('.', ',')} %`);
export const nota = (n: number | null | undefined) => (n == null ? '—' : Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ','));

/** Ficha de una materia en la malla. */
export function FichaMateria({ nombre, codigo, estado, notaFinal, faltan, onPress, seleccionada, retraso = 0, separador }: {
  nombre: string; codigo?: string | null; estado: EstadoVisual; notaFinal?: number | null; faltan?: number; onPress: () => void;
  /** En modo "Marcar varias": undefined = modo normal; true/false = casilla marcada o no. */
  seleccionada?: boolean;
  /** ms antes de aparecer (las fichas entran escalonadas). */
  retraso?: number;
  /** Línea fina a la izquierda: separa las columnas cuando hay varias por fila (tablet). */
  separador?: boolean;
}) {
  const c = coloresEstado[estado];
  const modoSeleccion = seleccionada !== undefined;
  const { opacity, translateY } = useAparecer(retraso, 10);
  // Sin achicar la ficha: al estar pegada a otras dentro de una tarjeta, achicarla deja huecos blancos. Se tiñe el fondo.
  const [presionada, setPresionada] = useState(false);
  return (
    <PressableAnimado
      onPress={() => { vibrar(); onPress(); }}
      onPressIn={() => setPresionada(true)}
      onPressOut={() => setPresionada(false)}
      accessibilityRole={modoSeleccion ? 'checkbox' : 'button'}
      accessibilityState={modoSeleccion ? { checked: seleccionada } : undefined}
      accessibilityLabel={`${nombre}, ${c.nombre}${notaFinal != null ? `, nota ${notaFinal}` : ''}`}
      style={[
        est.ficha,
        estado === 'bloqueada' && { backgroundColor: fondos.grisFondo },
        presionada && !seleccionada && { backgroundColor: fondos.franja },
        separador && !seleccionada && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colores.lineaSuave },
        seleccionada && { borderColor: colores.marino, borderWidth: 2, backgroundColor: fondos.cielo },
        { opacity, transform: [{ translateY }] },
      ]}
    >
      <View style={{width:37,height:37,alignItems:'center',justifyContent:'center',borderRadius:13,backgroundColor:seleccionada?fondos.primario:fondos.tarjeta}}>
        <Ionicons name={modoSeleccion ? seleccionada?'checkmark':'square-outline':c.icono as NombreIcono} size={20} color={seleccionada?colores.blanco:colores.marino}/>
      </View>
      <View style={{flex:1,gap:3,alignSelf:'center'}}>
        <Text style={est.fichaNombre}>{nombre}</Text>
        <Text style={[est.fichaEstado,{color:colores.textoSuave}]}>{[codigo,estado==='bloqueada' && faltan?'Faltan '+faltan:c.nombre].filter(Boolean).join(' · ')}</Text>
      </View>
      {notaFinal!=null && <Text style={{fontFamily:fuentes.bold,fontSize:19,color:colores.marino}}>{nota(notaFinal)}</Text>}
      {!modoSeleccion && <Ionicons name="chevron-forward" size={16} color={colores.textoTenue}/>}
    </PressableAnimado>
  );
}

export function InsigniaSemaforo({ semaforo, firma }: { semaforo: Semaforo; firma?: boolean }) {
  if (firma) return <Insignia texto="Llegás a la firma" color={colores.verde} fondo={fondos.verdeFondo} icono="checkmark-circle" />;
  const c = coloresSemaforo[semaforo];
  const icono: Record<Semaforo, NombreIcono> = { verde: 'trending-up', amarillo: 'warning', rojo: 'close-circle', sin_datos: 'remove-circle-outline' };
  return <Insignia texto={c.nombre} color={c.texto} fondo={c.fondo} icono={icono[semaforo]} />;
}

/**
 * Semáforo para mostrar: el peor de los componentes que ya tienen datos.
 * (Un componente sin cargar no debería tapar que el resto va bien.)
 */
export function semaforoVisible(r: ResultadoFirma): Semaforo {
  if (r.firma) return 'verde';
  const partes = [r.teoria.semaforo, r.laboratorio?.semaforo, r.asistencia.semaforo, r.asistenciaLab?.semaforo].filter(
    (x): x is Semaforo => x != null && x !== 'sin_datos',
  );
  if (!partes.length) return 'sin_datos';
  if (partes.includes('rojo')) return 'rojo';
  if (partes.includes('amarillo') || r.faltaNotaLab) return 'amarillo';
  return 'verde';
}

/** Frase corta que resume el resultado de firma. */
export function resumenFirma(r: ResultadoFirma): string {
  if (r.firma) return 'Hoy cumplís todo lo que pide la firma. Cuando termine, registrala en la materia.';
  if (r.teoria.imposible || r.laboratorio?.imposible) return 'Con lo que falta ya no llegás al mínimo.';
  if (r.asistencia.faltasDisponibles != null && r.asistencia.faltasDisponibles < 0) return 'Superaste el límite de faltas.';
  const partes: string[] = [];
  if (r.teoria.necesario != null && !r.teoria.asegurado) partes.push(`${pct(r.teoria.necesario)} en lo que falta de teoría`);
  if (r.laboratorio?.necesario != null && !r.laboratorio.asegurado) partes.push(`${pct(r.laboratorio.necesario)} en laboratorio`);
  if (partes.length) return `Necesitás ${partes.join(' y ')}.`;
  if (r.faltaNotaLab) return 'Falta cargar tu nota de laboratorio para llegar a la firma.';
  if (r.teoria.noAplica ? r.laboratorio?.actual == null : r.teoria.actual == null) return 'Cargá tus notas para ver cómo vas.';
  return 'Seguí así.';
}

/** Selector de estado de una materia (4 opciones con su color). */
/** Al elegir el estado de una materia, "Firma" en vez de "Firmada" (pedido de Josie). */
export const nombreEstadoMateria = (e: EstadoMateria | 'bloqueada', nombre: string) => (e === 'firmada' ? 'Firma' : nombre);

/**
 * Lo que se ve de una materia: Pendiente, Cursando, Parciales (la firma) y,
 * en vez de "Aprobada", la pestaña "Finales" (ahí se cargan los finales; con uno aprobado la materia
 * queda aprobada sola). Los seminarios no tienen firma ni final.
 */
export type VistaMateria = EstadoMateria | 'finales';

const FINALES_VISTA = { get fondo() { return coloresEstado.aprobada.fondo; }, get texto() { return coloresEstado.aprobada.texto; }, nombre: 'Finales', icono: 'school' };

export function SelectorEstado({ valor, onCambio, bloqueada, sinFirma, opciones: opcionesPropias, nombreFirma = 'Parciales' }: {
  valor: VistaMateria;
  /** Muestra solo estas opciones (por ejemplo, Parciales y Finales por un lado y Pendiente/Cursando por otro). */
  opciones?: VistaMateria[];
  /** Cómo se llama la opción de firma (en la ventana de estado: "Firma"). */
  nombreFirma?: string;
  onCambio: (e: VistaMateria) => void;
  bloqueada?: boolean;
  /** Seminarios: no tienen firma ni final, solo cursando o aprobado. */
  sinFirma?: boolean;
}) {
  const opciones: VistaMateria[] = opcionesPropias ?? (sinFirma && valor !== 'firmada' ? ['pendiente', 'cursando', 'aprobada'] : ['pendiente', 'cursando', 'firmada', 'finales']);
  if (opciones.length === 2 && opciones[0] === 'firmada' && opciones[1] === 'finales') {
    return <Segmentado<VistaMateria> opciones={[{ valor: 'firmada', texto: nombreFirma }, { valor: 'finales', texto: 'Finales' }]} valor={valor} onCambio={onCambio} deshabilitadas={bloqueada ? opciones : []} />;
  }

  return (
    <View style={est.selector}>
      {opciones.map((o) => {
        const c = o === 'finales' ? FINALES_VISTA : coloresEstado[o];
        // La firma se consigue con los parciales: la pestaña se llama "Parciales".
        const nombre = o === 'finales' ? 'Finales' : o === 'firmada' ? nombreFirma : nombreEstadoMateria(o, c.nombre);
        const activo = o === valor;
        const deshabilitado = bloqueada && o !== 'pendiente' && !activo;
        return (
          <Pressable
            key={o}
            onPress={() => onCambio(o)}
            disabled={deshabilitado}
            accessibilityRole="radio"
            accessibilityState={{ checked: activo, disabled: deshabilitado }}
            accessibilityLabel={nombre}
            style={[est.selectorOpcion, activo && { backgroundColor: c.fondo, borderColor: c.texto }, deshabilitado && { opacity: 0.4 }]}
          >
            <Ionicons name={c.icono as NombreIcono} size={20} color={activo ? c.texto : colores.textoTenue} />
            <Text style={[est.selectorTexto, activo && { color: c.texto, fontFamily: fuentes.semibold }]}>{nombre}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const est = crearEstilos(() => ({
  ficha: { flex:1,flexDirection:'row',alignItems:'center',padding:14,gap:12 },
  fichaArriba: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  codigo: { flex: 1, fontFamily: fuentes.semibold, fontSize: 11.5, letterSpacing: 0.5, color: colores.textoSuave },
  fichaNombre: { fontFamily: fuentes.semibold, fontSize: 16, lineHeight: 21, color: colores.texto },
  fichaPie: { marginTop: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: espacio.s, borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: colores.lineaSuave },
  fichaEstado: { fontFamily: fuentes.medium, fontSize: 12.5 },
  notaTexto: { fontFamily: fuentes.bold, fontSize: 12.5, color: colores.marino },
  selector: { flexDirection: 'row', gap: espacio.s, marginBottom: espacio.s },
  selectorOpcion: {
    flex: 1, alignItems: 'center', gap: 4, paddingVertical: espacio.m, borderRadius: radio.m, borderWidth: 1.5,
    borderColor: colores.lineaSuave, backgroundColor: fondos.superficieBlanca,
  },
  selectorTexto: { fontFamily: fuentes.medium, fontSize: 11.5, color: colores.textoSuave, textAlign: 'center' },
}));
