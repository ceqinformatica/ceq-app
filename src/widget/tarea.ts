import AsyncStorage from '@react-native-async-storage/async-storage';
import { registerWidgetTaskHandler, requestWidgetUpdate } from 'react-native-android-widget';
import { armarVista, CLAVE_WIDGET, leerInstantanea } from '../lib/widget-datos';
import { dibujarProximas, NOMBRE_WIDGET } from './ProximasWidget';

async function dibujo(ancho: number, alto: number) {
  const snap = leerInstantanea(await AsyncStorage.getItem(CLAVE_WIDGET).catch(() => null));
  return dibujarProximas({ vista: armarVista(snap), ancho, alto });
}

/** Android pide dibujar el widget (al agregarlo, al estirarlo o cada tanto): se arma con lo guardado. */
export function registrarTareaDelWidget() {
  registerWidgetTaskHandler(async ({ widgetInfo, widgetAction, renderWidget }) => {
    if (widgetAction === 'WIDGET_DELETED') return;
    renderWidget(await dibujo(widgetInfo.width, widgetInfo.height));
  });
}

/** La app, al guardar algo nuevo o cerrar sesión, redibuja los widgets que haya en la pantalla de inicio. */
export async function redibujarWidgets() {
  await requestWidgetUpdate({ widgetName: NOMBRE_WIDGET, renderWidget: (info) => dibujo(info.width, info.height) });
}
