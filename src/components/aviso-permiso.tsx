import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { alCambiarAvisos } from '../lib/avisos-web';
import { notificacionesBloqueadas, type EstadoRegistro } from '../lib/notificaciones';
import { ActivarAvisos } from './ActivarAvisos';
import { WEB_ESTUDIANTES } from '../lib/version-web';
import { Boton, Mensaje } from './ui';

/**
 * true si este celular tiene bloqueadas las notificaciones de la app. Se
 * revisa al entrar a la pantalla y al volver de los ajustes del teléfono.
 */
export function useNotificacionesBloqueadas(): boolean {
  const [bloqueadas, setBloqueadas] = useState(false);
  const revisar = useCallback(() => {
    notificacionesBloqueadas().then(setBloqueadas).catch(() => setBloqueadas(false));
  }, []);
  useFocusEffect(revisar);
  useEffect(() => alCambiarAvisos(revisar), [revisar]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (e) => {
      if (e === 'active') revisar();
    });
    return () => sub.remove();
  }, [revisar]);
  return bloqueadas;
}

/** Después de guardar algo con aviso: true (o 'web', que se dice distinto) si no va a llegar a este celular. */
export const sinAviso = (bloqueadas: boolean, permiso: EstadoRegistro | null): boolean | 'web' => (WEB_ESTUDIANTES
  ? (bloqueadas || permiso === 'error') && 'web'
  : bloqueadas || permiso === 'sin_permiso');

/** Aviso con acceso a los ajustes: con el permiso bloqueado no llega ningún recordatorio. En la web, el botón para activarlas o qué falta. */
export function AvisoNotificacionesBloqueadas({ texto = 'Este celular tiene las notificaciones de la app apagadas, así que no te va a llegar el aviso. Activalas en los ajustes del teléfono.' }: { texto?: string }) {
  if (WEB_ESTUDIANTES) return <ActivarAvisos />;
  return (
    <>
      <Mensaje tipo="info" texto={texto} />
      {Platform.OS !== 'web' && <Boton texto="Abrir ajustes" variante="fantasma" compacto icono="settings-outline" onPress={() => Linking.openSettings()} />}
    </>
  );
}
