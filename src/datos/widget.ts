import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { infoTipoClase } from '../lib/tipo-clase';
import { soloDiasLibres, type EventoCalendario } from '../lib/calendario';
import { CLAVE_WIDGET, CLAVE_WIDGET_LIBRES, type InstantaneaWidget } from '../lib/widget-datos';
import { HORA_SIN_ESPECIFICAR } from './agenda';
import type { Agenda } from './agenda';
import { turnoDeCuenta } from '../lib/cuenta-abierta';
import { MODO_DEMO } from './demo';

/** Sube al cerrar sesión (y con el cambio de cuenta): una carga que empezó antes no puede volver a guardar la cuenta anterior. */
let generacion = 0;

/** Para tomarla ANTES de pedir los datos: si después cambia, la carga es de una sesión que ya se cerró. */
export const generacionWidget = () => generacion + turnoDeCuenta();

const hhmm = (t: string) => t.slice(0, 5);

/** Pasa la agenda a lo mínimo que necesita el widget. */
export function instantaneaDe(agenda: Agenda, ahora = Date.now()): InstantaneaWidget {
  return {
    guardada: ahora,
    clases: agenda.horarioDelPlan.map((h) => ({
      dia: h.dia_semana,
      inicio: hhmm(h.hora_inicio),
      fin: hhmm(h.hora_fin),
      titulo: h.titulo || (h.materia_id && agenda.nombres.get(h.materia_id)) || 'Clase',
      tipo: infoTipoClase(h.tipo_clase)?.texto ?? '',
      aula: h.aula ?? '',
    })),
    fechas: agenda.eventos
      .filter((e) => e.tipo === 'examen' || e.tipo === 'entrega')
      .slice(0, 40)
      .map((e) => {
        const f = new Date(e.fecha);
        return {
          titulo: e.titulo,
          fecha: e.fecha,
          sinHora: f.getHours() === HORA_SIN_ESPECIFICAR.horas && f.getMinutes() === HORA_SIN_ESPECIFICAR.minutos && f.getSeconds() === HORA_SIN_ESPECIFICAR.segundos,
        };
      }),
  };
}

async function redibujar() {
  // El módulo del widget solo existe en Android: se carga recién acá.
  const { redibujarWidgets } = await import('../widget/tarea');
  await redibujarWidgets();
}

/** Deja al día el widget del celular con la agenda que se acaba de cargar. Nunca rompe la pantalla. */
export async function actualizarWidget(agenda: Agenda, gen: number) {
  if (Platform.OS !== 'android' || MODO_DEMO) return;
  if (gen !== generacionWidget()) return;
  try {
    await AsyncStorage.setItem(CLAVE_WIDGET, JSON.stringify(instantaneaDe(agenda)));
    // Se cerró sesión mientras se guardaba: se saca lo que quedó.
    if (gen !== generacionWidget()) {
      await AsyncStorage.removeItem(CLAVE_WIDGET);
      return;
    }
    await redibujar();
  } catch {
    // Sin widget o sin espacio: la app sigue igual.
  }
}

/**
 * Deja guardados los feriados y asuetos del calendario que se acaba de cargar, para que el widget
 * los respete sin internet. Va aparte de las clases porque el calendario se carga por su lado.
 */
export async function guardarDiasLibresWidget(calendario: readonly EventoCalendario[], gen: number) {
  if (Platform.OS !== 'android' || MODO_DEMO) return;
  // Un calendario sin ninguna fecha es una lectura fallida, no un año sin feriados: queda lo de antes.
  if (gen !== generacionWidget() || calendario.length === 0) return;
  try {
    const texto = JSON.stringify(soloDiasLibres(calendario));
    if (texto === (await AsyncStorage.getItem(CLAVE_WIDGET_LIBRES))) return;
    if (gen !== generacionWidget()) return;
    await AsyncStorage.setItem(CLAVE_WIDGET_LIBRES, texto);
    if (gen !== generacionWidget()) {
      await AsyncStorage.removeItem(CLAVE_WIDGET_LIBRES);
      return;
    }
    await redibujar();
  } catch {
    // Sin widget o sin espacio: la app sigue igual.
  }
}

/** Al cerrar sesión: el widget no puede seguir mostrando las clases de la cuenta anterior. */
export async function vaciarWidget() {
  generacion++;
  if (Platform.OS !== 'android') return;
  try {
    await AsyncStorage.multiRemove([CLAVE_WIDGET, CLAVE_WIDGET_LIBRES]);
    await redibujar();
  } catch {
    // Nada que hacer.
  }
}
