import AsyncStorage from '@react-native-async-storage/async-storage';
import { registerWidgetTaskHandler, requestWidgetUpdate, type WidgetInfo } from 'react-native-android-widget';
import { armarVista, CLAVE_WIDGET, leerInstantanea } from '../lib/widget-datos';
import { dibujarProximas, NOMBRE_WIDGET } from './ProximasWidget';

/** Arma el dibujo para el tamaño que tiene el widget en la pantalla (y la letra elegida en el sistema). */
async function dibujo(info: WidgetInfo) {
  const snap = leerInstantanea(await AsyncStorage.getItem(CLAVE_WIDGET).catch(() => null));
  return dibujarProximas({ vista: armarVista(snap), ancho: info.width, alto: info.height, letra: info.screenInfo?.fontScale ?? 1 });
}

/** Android pide dibujar el widget (al agregarlo, al estirarlo o cada tanto): se arma con lo guardado. */
export function registrarTareaDelWidget() {
  registerWidgetTaskHandler(async ({ widgetInfo, widgetAction, renderWidget }) => {
    if (widgetAction === 'WIDGET_DELETED') return;
    renderWidget(await dibujo(widgetInfo));
  });
}

/** La app, al guardar algo nuevo o cerrar sesión, redibuja los widgets que haya en la pantalla de inicio. */
export async function redibujarWidgets() {
  await requestWidgetUpdate({ widgetName: NOMBRE_WIDGET, renderWidget: dibujo });
}
