import Svg, { Path } from 'react-native-svg';
import { colores } from '../tema';
import { useTema } from '../context/TemaProvider';

/** Cristales en espejo, en referencia a la quiralidad de los tartratos. */
export function Cristal({ tamano = 34, inverso = false }: { tamano?: number; inverso?: boolean }) {
  useTema();
  return <Svg width={tamano} height={tamano} viewBox="0 0 100 100" accessible={false}>
    <Path fill={inverso ? colores.blanco : colores.marinoOscuro} d="M6 32 29 13 46 26 34 44 6 47ZM94 32 71 13 54 26 66 44 94 47Z"/>
    <Path fill={inverso ? colores.celeste : colores.celesteMarca} d="M6 52 32 49 45 85 6 66ZM94 52 68 49 55 85 94 66Z"/>
    <Path fill={colores.celesteVivo} d="M37 47 48 31 48 78ZM63 47 52 31 52 78Z"/>
  </Svg>;
}
