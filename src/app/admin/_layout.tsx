import { Redirect, Stack, usePathname } from 'expo-router';
import { Platform } from 'react-native';
import { fondos } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { movimientoReducido } from '../../components/movimiento';
import { animacionDePantalla } from '../../lib/transformacion';
import { MODO_DEMO } from '../../datos/demo';

export default function AdminLayout() {
  useTema();
  const ruta = usePathname();
  // La web publicada es solo el editor: el resto del panel (estudiantes, socios...) se usa desde el celular.
  if (Platform.OS === 'web' && !MODO_DEMO && ruta !== '/admin/editor') return <Redirect href="/admin/editor" />;
  return <Stack screenOptions={({ route }) => ({ headerShown: false, contentStyle: { backgroundColor: fondos.fondo }, animation: animacionDePantalla(`admin/${route.name}`, movimientoReducido()) })} />;
}
