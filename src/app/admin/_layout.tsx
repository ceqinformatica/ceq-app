import { Stack } from 'expo-router';
import { fondos } from '../../tema';
import { useTema } from '../../context/TemaProvider';
import { animacionDePantallas, useReducido } from '../../components/movimiento';

export default function AdminLayout() {
  useTema();
  const reducido = useReducido();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: fondos.fondo }, animation: animacionDePantallas(reducido) }} />;
}
