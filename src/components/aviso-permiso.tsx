import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { notificacionesBloqueadas } from '../lib/notificaciones';
import { Boton, Mensaje } from './ui';

/**
 * true si este celular tiene bloqueadas las notificaciones de la app. Se
 * revisa al entrar a la pantalla y al volver de los ajustes del teléfono.
 */
export function usarNotificacionesBloqueadas(): boolean {
  const [bloqueadas, setBloqueadas] = useState(false);
  const revisar = useCallback(() => {
    notificacionesBloqueadas().then(setBloqueadas).catch(() => setBloqueadas(false));
  }, []);
  useFocusEffect(revisar);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (e) => {
      if (e === 'active') revisar();
    });
    return () => sub.remove();
  }, [revisar]);
  return bloqueadas;
}

/** Aviso con acceso a los ajustes: con el permiso bloqueado no llega ningún recordatorio. */
export function AvisoNotificacionesBloqueadas({ texto = 'Este celular tiene las notificaciones de la app apagadas, así que no te va a llegar el aviso. Activalas en los ajustes del teléfono.' }: { texto?: string }) {
  return (
    <>
      <Mensaje tipo="info" texto={texto} />
      {Platform.OS !== 'web' && <Boton texto="Abrir ajustes" variante="fantasma" compacto icono="settings-outline" onPress={() => Linking.openSettings()} />}
    </>
  );
}
