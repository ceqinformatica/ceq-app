import { useState } from 'react';
import { Text } from 'react-native';
import { Boton, CabeceraMarca, Mensaje, Pantalla } from '../components/ui';
import { ElegirPlan } from '../components/elegir-plan';
import { useSesion } from '../context/SesionProvider';
import { useTema } from '../context/TemaProvider';
import { salir } from '../lib/auth';
import { colores, espacio, fuentes } from '../tema';

/** Primera vez: elegir carrera, plan y año de ingreso. */
export default function Onboarding() {
  useTema();
  const [error, setError] = useState<string | null>(null);
  const { perfilPendiente } = useSesion();
  if (perfilPendiente) return null;
  return (
    <Pantalla cabecera={<CabeceraMarca titulo="Contanos qué estudiás" sub="Con esto armamos tu malla y tu progreso" compacta sinPerfil />}>
      <ElegirPlan modo="inicio" />
      <Mensaje texto={error} />
      <Boton texto="Cerrar sesión" variante="fantasma" onPress={async () => setError(await salir())} />
      <Text style={{ fontFamily: fuentes.regular, fontSize: 11, color: colores.textoTenue, textAlign: 'center', marginTop: espacio.m }}>CEQ - FCQ</Text>
    </Pantalla>
  );
}
