import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { canjearCodigo } from '../../lib/auth';
import { traducirErrorEnlace } from '../../lib/errores-acceso';
import { pedidoEnOtroNavegador } from '../../lib/navegador';
import { WEB_ESTUDIANTES } from '../../lib/version-web';
import { colores, fondos } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { useSesion } from '../../context/SesionProvider';
import { Boton, Mensaje, Pantalla, Titulo } from '../../components/ui';

// Google y el correo de confirmación vuelven a ceqapp://auth/callback?code=...
// Si llega un código (por ejemplo al tocar el enlace del correo), se canjea
// acá; el de Google ya lo canjea entrarConGoogle() y no se repite.
// Si el enlace vino con un error (vencido, ya usado) o el canje falla, se dice
// en vez de volver al acceso sin explicación (N-C4); con una sesión abierta
// no hace falta: se sigue al inicio.
export default function Callback() {
  useTema();
  const { sesion } = useSesion();
  const p = useLocalSearchParams<{ code?: string; sb_flow_id?: string; error?: string; error_description?: string }>();
  const code = typeof p.code === 'string' ? p.code : null;
  const errorEnlace = typeof p.error_description === 'string' ? p.error_description : typeof p.error === 'string' ? p.error : null;
  const [error, setError] = useState<string | null>(errorEnlace && !code ? traducirErrorEnlace(errorEnlace) : null);
  const [listo, setListo] = useState(!code);
  const [confirmada, setConfirmada] = useState(false);

  useEffect(() => {
    if (!code) return;
    let vivo = true;
    canjearCodigo(code, typeof p.sb_flow_id === 'string' ? p.sb_flow_id : null).then((e) => {
      if (!vivo) return;
      // Supabase confirma la cuenta antes de volver acá: con otro navegador solo falta iniciar sesión.
      if (WEB_ESTUDIANTES && pedidoEnOtroNavegador(e)) setConfirmada(true);
      else if (e) setError(traducirErrorEnlace(e));
      setListo(true);
    });
    return () => {
      vivo = false;
    };
  }, [code, p.sb_flow_id]);

  if (listo && confirmada && !sesion) {
    return (
      <Pantalla sinFranja>
        <Titulo>Ya podés iniciar sesión</Titulo>
        <Mensaje tipo="exito" texto="Si venís del correo, tu cuenta quedó confirmada. Entrá con tu correo y tu contraseña, acá o en la app de tu pantalla de inicio." />
        <Boton texto="Iniciar sesión" icono="log-in-outline" onPress={() => router.replace('/')} />
      </Pantalla>
    );
  }
  if (listo && (!error || sesion)) return <Redirect href="/" />;
  if (listo) {
    return (
      <Pantalla sinFranja>
        <Titulo>No pudimos abrir el enlace</Titulo>
        <Mensaje texto={error} />
        <Boton texto="Ir a iniciar sesión" icono="log-in-outline" onPress={() => router.replace('/')} />
      </Pantalla>
    );
  }
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: fondos.fondo }}>
      <ActivityIndicator color={colores.marino} size="large" accessibilityLabel="Iniciando sesión" />
    </View>
  );
}
