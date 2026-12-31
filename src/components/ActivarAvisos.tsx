import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { INSTALACION } from '../lib/app-web';
import { alCambiarAvisos, situacionDeAvisos } from '../lib/avisos-web';
import { textoAvisos } from '../lib/navegador';
import { registrarEsteCelular, type EstadoRegistro } from '../lib/notificaciones';
import { espacio } from '../tema';
import { HojaAgregarAInicio } from './AgregarAInicio';
import { Boton, Mensaje } from './ui';

/**
 * Versión web: el botón para activar las notificaciones en este navegador o, si ahí no se puede, qué hace falta.
 * Con las notificaciones activadas no muestra nada. `soloBoton`: solo cuando un toque alcanza.
 */
export function ActivarAvisos({ soloBoton, onListo }: { soloBoton?: boolean; onListo?: (r: EstadoRegistro) => void }) {
  const [situacion, setSituacion] = useState(situacionDeAvisos);
  const [activando, setActivando] = useState(false);
  const [fallo, setFallo] = useState(false);
  const [comoAgregar, setComoAgregar] = useState(false);
  const revisar = useCallback(() => setSituacion(situacionDeAvisos()), []);
  useEffect(() => alCambiarAvisos(revisar), [revisar]);
  // Al volver de los ajustes del teléfono.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (e) => { if (e === 'active') revisar(); });
    return () => sub.remove();
  }, [revisar]);

  const activar = () => {
    // Primero el permiso, sin nada antes: Safari solo muestra el cartel pegado al toque.
    const pedido = registrarEsteCelular({ pedirPermiso: true });
    setActivando(true);
    setFallo(false);
    pedido.catch(() => 'error' as const).then((r) => {
      setActivando(false);
      setFallo(r === 'error' && !onListo);
      revisar();
      onListo?.(r);
    });
  };

  if (fallo) return <Mensaje tipo="info" texto="No pudimos activar las notificaciones en este celular. Probá de nuevo desde Perfil." />;
  if (situacion === 'sin_activar' || activando) {
    return <Boton texto="Activar notificaciones en este celular" variante="secundario" compacto icono="notifications-outline" cargando={activando} onPress={activar} estilo={{ marginBottom: espacio.m }} />;
  }
  if (situacion === 'activos' || soloBoton) return null;
  return (
    <>
      <Mensaje tipo="info" texto={textoAvisos(situacion, INSTALACION.iphone)} />
      {situacion === 'falta_inicio' && (
        <>
          <Boton texto="Cómo agregarla" variante="fantasma" compacto icono="phone-portrait-outline" onPress={() => setComoAgregar(true)} />
          <HojaAgregarAInicio visible={comoAgregar} onCerrar={() => setComoAgregar(false)} />
        </>
      )}
    </>
  );
}
