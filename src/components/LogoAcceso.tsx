import { Image } from 'react-native';
import { esquemaActual } from '../tema';
import { logoCeq } from './ui';

export function LogoAcceso({ tamano, invertido = false }: { tamano: number; invertido?: boolean }) {
  const claro = invertido || esquemaActual() === 'oscuro';
  return (
    <Image
      source={logoCeq}
      accessibilityLabel="Logo del CEQ"
      accessibilityIgnoresInvertColors
      style={{ width: tamano, height: tamano, tintColor: claro ? '#FFFFFF' : undefined }}
    />
  );
}
