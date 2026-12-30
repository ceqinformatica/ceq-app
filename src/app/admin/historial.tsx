import { router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { BarraSuperior, Boton, Cargando, EstadoVacio, Fila, Hoja, Mensaje, Pantalla, s, Seccion, Tarjeta } from '../../components/ui';
import { cargarHistorial, deshacerCambio } from '../../datos/reglamento';
import { usarDatos } from '../../datos/usarDatos';
import { textoError } from '../../lib/errores';
import { esUltimoDeSuClave, nombreDelCambio, resumenDelCambio, sePuedeDeshacer, type CambioAdmin } from '../../lib/historial';
import { espacio } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { useCuenta } from '../../components/useCuenta';

const volver = () => (router.canGoBack() ? router.back() : router.replace('/admin'));
const cuando = (iso: string) => new Date(iso).toLocaleString('es-PY', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Asuncion' });

/** Quién cambió qué en los textos y el reglamento, y la vuelta atrás con un toque. */
export default function HistorialAdmin() {
  const miCuenta = useCuenta();
  useTema();
  const { datos, cargando, error: errorCarga, recargar } = usarDatos(() => cargarHistorial(), []);
  const [elegido, setElegido] = useState<(CambioAdmin & { autor: string | null }) | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abrir = (c: CambioAdmin & { autor: string | null }) => { setError(null); setConfirmar(false); setElegido(c); };
  const deshacer = async () => {
    if (!elegido) return;
    if (!confirmar) return setConfirmar(true);
    setGuardando(true);
    setError(null);
    try {
      await deshacerCambio(miCuenta, elegido);
      setElegido(null);
      recargar();
    } catch (e) {
      setError(textoError(e, 'No se pudo deshacer.'));
    } finally {
      setGuardando(false);
    }
  };

  if (cargando && !datos) return <Pantalla><BarraSuperior titulo="Historial de cambios" onVolver={volver} /><Cargando /></Pantalla>;
  const lista = datos ?? [];

  return (
    <Pantalla>
      <BarraSuperior titulo="Historial de cambios" onVolver={volver} />
      <Text style={[s.filaDetalle, { marginBottom: espacio.m }]}>
        Los últimos cambios en los textos de la app y en el reglamento: quién los hizo y cuándo. Si algo salió mal, tocalo y volvé a lo que había antes. Se muestran los últimos 100 y se guarda hasta un año.
      </Text>
      <Mensaje texto={errorCarga} />
      {lista.length === 0 && errorCarga ? null : lista.length === 0 ? (
        <Tarjeta><EstadoVacio icono="time-outline" titulo="Todavía no hay cambios" texto="Cuando alguien cambie un texto o el reglamento, aparece acá." /></Tarjeta>
      ) : (
        <>
          <Seccion>Más recientes primero</Seccion>
          <Tarjeta estilo={{ paddingVertical: espacio.xs }}>
            {lista.map((c, i) => (
              <Fila key={c.id} titulo={nombreDelCambio(c)} detalle={`${cuando(c.creado_en)} - ${c.autor ?? 'Sin identificar'}`} onPress={() => abrir(c)} ultima={i === lista.length - 1} />
            ))}
          </Tarjeta>
        </>
      )}
      <Hoja visible={elegido != null} titulo={elegido ? nombreDelCambio(elegido) : ''} onCerrar={() => setElegido(null)}>
        {elegido && (
          <>
            <Text style={s.filaDetalle}>{`${cuando(elegido.creado_en)} - ${elegido.autor ?? 'Sin identificar'}`}</Text>
            <Text style={[s.filaTitulo, { marginTop: espacio.s }]}>{resumenDelCambio(elegido)}</Text>
            {!esUltimoDeSuClave(elegido, lista) ? (
              <Mensaje tipo="info" texto="Hubo cambios más nuevos en esto: solo se puede volver atrás el último. Para corregir lo de ahora, editalo en su pantalla." />
            ) : sePuedeDeshacer(elegido) ? (
              <>
                {confirmar && <Mensaje texto="¿Seguro? Se vuelve a lo que había antes de este cambio y lo ven todos los estudiantes. Tocá de nuevo para confirmar." />}
                <Boton texto={confirmar ? 'Sí, volver atrás' : 'Volver a lo de antes'} variante="secundario" icono="arrow-undo-outline" onPress={deshacer} cargando={guardando} />
              </>
            ) : (
              <Mensaje tipo="info" texto="Este cambio fue la primera carga: no hay un valor anterior al que volver." />
            )}
            <Mensaje texto={error} />
          </>
        )}
      </Hoja>
    </Pantalla>
  );
}
