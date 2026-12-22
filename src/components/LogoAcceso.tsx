import { Image, View } from 'react-native';
import { esquemaActual } from '../tema';
import { logoCeq } from './ui';

/** Logo del CEQ para acceso y bloqueo; en el tema oscuro va sobre un círculo blanco para que se vea. */
export function LogoAcceso({ tamano, blanco }: { tamano: number; blanco?: boolean }) {
  // Sobre un fondo de color (cabecera del acceso): el logo es de un solo color, se tiñe de blanco y no necesita círculo.
  if (blanco) return <Image source={logoCeq} tintColor="#FFFFFF" style={{ width: tamano, height: tamano }} accessibilityLabel="Logo del CEQ" />;
  const logo = <Image source={logoCeq} style={{ width: tamano, height: tamano }} accessibilityLabel="Logo del CEQ" />;
  if (esquemaActual() !== 'oscuro') return logo;
  const lado = Math.round(tamano * 1.3);
  return <View style={{ width: lado, height: lado, borderRadius: lado / 2, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>{logo}</View>;
}
